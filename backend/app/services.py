from datetime import datetime, timezone
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from .models import Customer, Conversation, Message, AIInsight, Ticket, AuditEvent, KnowledgeArticle
from .ai import classify_intent, classify_sentiment, urgency_score, redact_pii, next_best_action, generate_response
from .rag import search_knowledge
from .policies import match_articles
from .queue import publish


def get_or_create_customer(db: Session, tenant_id: int, external_id: str, name: str, email: str | None, phone: str | None):
    customer = db.scalar(
        select(Customer).where(Customer.tenant_id == tenant_id, Customer.external_id == external_id)
    )
    if not customer:
        customer = Customer(
            tenant_id=tenant_id, external_id=external_id, name=name,
            email=email, phone=phone, lifetime_value=0
        )
        db.add(customer)
        db.flush()
    else:
        customer.name = name or customer.name
        customer.email = email or customer.email
        customer.phone = phone or customer.phone
    return customer


async def process_message(db: Session, tenant_id: int, data: dict):
    customer = get_or_create_customer(
        db, tenant_id, data["customer_external_id"], data.get("customer_name", "Unknown"),
        data.get("customer_email"), data.get("customer_phone")
    )

    conversation = db.scalar(
        select(Conversation)
        .where(
            Conversation.tenant_id == tenant_id,
            Conversation.customer_id == customer.id,
            Conversation.channel == data["channel"],
            Conversation.status == "open",
        )
        .order_by(Conversation.updated_at.desc())
    )
    if not conversation:
        conversation = Conversation(
            tenant_id=tenant_id,
            customer_id=customer.id,
            channel=data["channel"],
            subject=data.get("subject"),
        )
        db.add(conversation)
        db.flush()

    conversation.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)

    message = Message(
        tenant_id=tenant_id,
        conversation_id=conversation.id,
        sender_type="customer",
        text=data["text"],
        redacted_text=redact_pii(data["text"]),
    )
    db.add(message)
    db.flush()

    repeat_contacts = db.scalar(
        select(func.count(Message.id))
        .where(Message.tenant_id == tenant_id, Message.conversation_id == conversation.id, Message.sender_type == "customer")
    ) or 1

    intent = classify_intent(data["text"])
    sentiment, emotion = classify_sentiment(data["text"])
    urgency = urgency_score(data["text"], sentiment, customer.lifetime_value, max(0, repeat_contacts - 1))
    confidence = 0.96 if intent != "general_support" else 0.72

    articles = db.scalars(select(KnowledgeArticle).where(KnowledgeArticle.tenant_id == tenant_id))
    sources = match_articles(data["text"], articles)
    if len(sources) < 3:
        sources += search_knowledge(data["text"], 3 - len(sources))
    source_summary = [{"id": s["id"], "metadata": s["metadata"]} for s in sources]
    action = next_best_action(intent, urgency, sentiment, confidence)
    customer.churn_risk = min(100, round((urgency * 0.5) + (20 if sentiment == "negative" else 0), 2))

    insight = AIInsight(
        tenant_id=tenant_id,
        conversation_id=conversation.id,
        intent=intent,
        sentiment=sentiment,
        emotion=emotion,
        urgency_score=urgency,
        churn_risk=customer.churn_risk,
        confidence=confidence,
        next_best_action=action,
        sources=source_summary,
    )
    db.add(insight)

    response_text = await generate_response(
        customer.name, data["text"], intent, sentiment, sources
    )

    db.add(Message(
        tenant_id=tenant_id,
        conversation_id=conversation.id,
        sender_type="ai",
        text=response_text,
        redacted_text=redact_pii(response_text),
    ))

    if urgency >= 81 or confidence < 0.75:
        ticket = Ticket(
            tenant_id=tenant_id,
            customer_id=customer.id,
            conversation_id=conversation.id,
            priority="critical" if urgency >= 81 else "high",
            reason=f"AI escalation: intent={intent}, urgency={urgency}, confidence={confidence}",
        )
        db.add(ticket)

    db.add(AuditEvent(
        tenant_id=tenant_id,
        actor="nexa-ai",
        action="process_message",
        resource=f"conversation:{conversation.id}",
        details={"intent": intent, "urgency": urgency, "confidence": confidence},
    ))
    db.commit()

    publish("message.processed", {
        "conversation_id": conversation.id,
        "customer_id": customer.id,
        "intent": intent,
        "urgency": urgency,
    })

    return conversation, customer, insight
