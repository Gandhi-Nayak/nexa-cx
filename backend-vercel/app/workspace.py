from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .db import get_db
from .models import AIInsight, AuditEvent, Conversation, Customer, KnowledgeArticle, Message, Ticket, User
from .policies import POLICIES
from .security import current_user, require_roles

router = APIRouter()
admin = require_roles("admin")


class TicketUpdate(BaseModel):
    status: Literal["open", "in_progress", "resolved"]
    owner: str | None = Field(default=None, max_length=120)


class ConversationUpdate(BaseModel):
    status: Literal["open", "closed"]


class ArticleInput(BaseModel):
    title: str = Field(min_length=1, max_length=120, pattern=r"\S")
    text: str = Field(min_length=1, max_length=12000, pattern=r"\S")


class NoteInput(BaseModel):
    text: str = Field(min_length=1, max_length=4000, pattern=r"\S")


def record(db, user, action, resource, details):
    db.add(AuditEvent(tenant_id=user.tenant_id, actor=user.name, action=action, resource=resource, details=details))


def conversation_for(db, user, conversation_id):
    row = db.scalar(select(Conversation).where(Conversation.id == conversation_id, Conversation.tenant_id == user.tenant_id))
    if row is None:
        raise HTTPException(404, "Conversation not found")
    return row


@router.patch("/conversations/{conversation_id}")
def update_conversation(conversation_id: int, payload: ConversationUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = conversation_for(db, user, conversation_id)
    row.status = payload.status
    record(db, user, "conversation.updated", f"conversation:{row.id}", payload.model_dump())
    db.commit()
    return {"status": payload.status}


@router.post("/conversations/{conversation_id}/notes", status_code=201)
def create_note(conversation_id: int, payload: NoteInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    from .ai import redact_pii

    row = conversation_for(db, user, conversation_id)
    row.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.add(Message(tenant_id=user.tenant_id, conversation_id=row.id, sender_type="agent_note", text=payload.text, redacted_text=redact_pii(payload.text)))
    record(db, user, "note.created", f"conversation:{row.id}", {})
    db.commit()
    return {"status": "saved"}


@router.get("/tickets")
def tickets(user: User = Depends(current_user), db: Session = Depends(get_db)):
    query = select(Ticket.id, Ticket.conversation_id, Customer.name.label("customer"), Ticket.priority, Ticket.status, Ticket.owner, Ticket.reason, Ticket.created_at)
    rows = db.execute(query.join(Customer, (Customer.id == Ticket.customer_id) & (Customer.tenant_id == Ticket.tenant_id)).where(Ticket.tenant_id == user.tenant_id).order_by(Ticket.id.desc()).limit(200))
    return [dict(row) for row in rows.mappings()]


@router.patch("/tickets/{ticket_id}")
def update_ticket(ticket_id: int, payload: TicketUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.scalar(select(Ticket).where(Ticket.id == ticket_id, Ticket.tenant_id == user.tenant_id))
    if row is None:
        raise HTTPException(404, "Ticket not found")
    row.status = payload.status
    if "owner" in payload.model_fields_set:
        row.owner = (payload.owner or "").strip() or None
    record(db, user, "ticket.updated", f"ticket:{row.id}", {"status": row.status, "owner": row.owner})
    db.commit()
    return {"status": payload.status}


@router.get("/audit")
def audit(user: User = Depends(admin), db: Session = Depends(get_db)):
    rows = db.execute(select(AuditEvent.id, AuditEvent.actor, AuditEvent.action, AuditEvent.resource, AuditEvent.details, AuditEvent.created_at).where(AuditEvent.tenant_id == user.tenant_id).order_by(AuditEvent.id.desc()).limit(200))
    return [dict(row) for row in rows.mappings()]


@router.get("/analytics")
def analytics(user: User = Depends(current_user), db: Session = Depends(get_db)):
    def count(model, *conditions):
        return db.scalar(select(func.count()).select_from(model).where(model.tenant_id == user.tenant_id, *conditions))

    def distribution(model, column):
        return dict(db.execute(select(column, func.count()).where(model.tenant_id == user.tenant_id).group_by(column)).tuples().all())

    return {
        "customers": count(Customer),
        "conversations": count(Conversation),
        "messages": count(Message, Message.sender_type == "customer"),
        "open_tickets": count(Ticket, Ticket.status != "resolved"),
        "channels": distribution(Conversation, Conversation.channel),
        "intents": distribution(AIInsight, AIInsight.intent),
        "sentiments": distribution(AIInsight, AIInsight.sentiment),
    }


@router.get("/knowledge")
def knowledge(user: User = Depends(current_user), db: Session = Depends(get_db)):
    bundled = [{"id": key, "title": key.replace("-", " ").title(), "text": text, "editable": False} for key, text in POLICIES.items()]
    rows = db.scalars(select(KnowledgeArticle).where(KnowledgeArticle.tenant_id == user.tenant_id).order_by(KnowledgeArticle.id.desc()))
    return bundled + [{"id": f"article-{row.id}", "title": row.title, "text": row.text, "editable": True} for row in rows]


@router.post("/knowledge", status_code=201)
def create_article(payload: ArticleInput, user: User = Depends(admin), db: Session = Depends(get_db)):
    article = KnowledgeArticle(tenant_id=user.tenant_id, title=payload.title.strip(), text=payload.text.strip())
    db.add(article)
    db.flush()
    article_id = article.id
    record(db, user, "knowledge.created", f"article:{article_id}", {})
    db.commit()
    return {"id": f"article-{article_id}"}


@router.put("/knowledge/{article_id}")
def update_article(article_id: int, payload: ArticleInput, user: User = Depends(admin), db: Session = Depends(get_db)):
    article = db.scalar(select(KnowledgeArticle).where(KnowledgeArticle.id == article_id, KnowledgeArticle.tenant_id == user.tenant_id))
    if article is None:
        raise HTTPException(404, "Article not found")
    article.title = payload.title.strip()
    article.text = payload.text.strip()
    record(db, user, "knowledge.updated", f"article:{article_id}", {})
    db.commit()
    return {"id": f"article-{article_id}"}
