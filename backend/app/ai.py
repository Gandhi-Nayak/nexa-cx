import re
from typing import Any
import httpx
from .config import settings


INTENTS = {
    "refund": ["refund", "money back", "reimbursement"],
    "payment_status": ["payment pending", "payment failed", "charged", "transaction"],
    "delivery_delay": ["late", "delayed", "delivery", "where is my order", "not arrived"],
    "order_tracking": ["track", "tracking", "where is my order"],
    "return": ["return", "send back"],
    "account": ["login", "password", "account", "sign in"],
    "technical": ["error", "bug", "not working", "crash", "outage"],
    "product_information": ["price", "available", "availability", "feature", "product"],
}


def classify_intent(text: str) -> str:
    t = text.lower()
    scores = {k: sum(1 for word in words if word in t) for k, words in INTENTS.items()}
    best = max(scores, key=scores.get)
    return best if scores[best] else "general_support"


def classify_sentiment(text: str) -> tuple[str, str]:
    t = text.lower()
    angry = ["unacceptable", "ridiculous", "angry", "terrible", "worst", "complaint"]
    frustrated = ["again", "still", "already", "not fixed", "waiting", "frustrated"]
    positive = ["thank", "great", "happy", "excellent"]
    if any(x in t for x in angry):
        return "negative", "anger"
    if any(x in t for x in frustrated):
        return "negative", "frustration"
    if any(x in t for x in positive):
        return "positive", "satisfaction"
    return "neutral", "neutral"


def urgency_score(text: str, sentiment: str, lifetime_value: float, repeat_contacts: int = 0) -> float:
    t = text.lower()
    urgency_words = ["urgent", "immediately", "today", "critical", "asap", "emergency"]
    score = 20.0
    score += 25 if any(x in t for x in urgency_words) else 0
    score += 20 if sentiment == "negative" else 0
    score += min(15, lifetime_value / 10000)
    score += min(20, repeat_contacts * 5)
    return round(min(100, score), 2)


def redact_pii(text: str) -> str:
    text = re.sub(r'\b[\w\.-]+@[\w\.-]+\.\w+\b', '[EMAIL]', text)
    text = re.sub(r'\b(?:\+?\d[\d\s\-]{8,}\d)\b', '[PHONE]', text)
    text = re.sub(r'\b(?:\d[ -]*?){13,16}\b', '[CARD]', text)
    return text


def next_best_action(intent: str, urgency: float, sentiment: str, confidence: float) -> dict[str, Any]:
    action_map = {
        "refund": ["Verify refund transaction", "Check payment gateway", "Route to payments if SLA is breached"],
        "payment_status": ["Verify transaction", "Check gateway status", "Notify customer with verified status"],
        "delivery_delay": ["Check shipment status", "Verify SLA", "Offer replacement/expedite if policy permits"],
        "order_tracking": ["Retrieve tracking status", "Send tracking information"],
        "return": ["Verify return eligibility", "Generate return instructions"],
        "technical": ["Retrieve troubleshooting article", "Attempt guided troubleshooting", "Escalate if unresolved"],
        "account": ["Verify identity", "Provide account recovery flow"],
        "product_information": ["Retrieve product information", "Answer using grounded knowledge"],
        "general_support": ["Retrieve relevant knowledge", "Ask one clarifying question if necessary"],
    }
    return {
        "actions": action_map.get(intent, action_map["general_support"]),
        "mode": "human_review" if urgency >= 81 or confidence < 0.75 else "policy_checked",
        "reason": "High urgency or low confidence requires additional control." if urgency >= 81 or confidence < 0.75 else "Eligible for normal policy checks.",
    }


async def llm_generate(prompt: str) -> str | None:
    if not settings.llm_base_url or not settings.llm_model:
        return None
    headers = {"Content-Type": "application/json"}
    if settings.llm_api_key:
        headers["Authorization"] = f"Bearer {settings.llm_api_key}"
    payload = {
        "model": settings.llm_model,
        "messages": [
            {"role": "system", "content": "You are NEXA CX, an enterprise support copilot. Never invent policies or facts. Use only supplied context."},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.2,
    }
    async with httpx.AsyncClient(timeout=30) as client:
        r = await client.post(f"{settings.llm_base_url.rstrip('/')}/chat/completions", headers=headers, json=payload)
        r.raise_for_status()
        return r.json()["choices"][0]["message"]["content"]


async def generate_response(customer_name: str, text: str, intent: str, sentiment: str, sources: list[dict]) -> str:
    prompt = f"""
Customer: {customer_name}
Message: {text}
Intent: {intent}
Sentiment: {sentiment}
Grounded sources: {sources}

Draft a concise, empathetic support response. Do not promise refunds, compensation, timelines, or actions unless the supplied sources explicitly support them.
"""
    llm = await llm_generate(prompt)
    if llm:
        return llm

    if intent == "order_tracking":
        return f"Hi {customer_name}, I can help with your order tracking. I’ll verify the latest shipment status and share the available tracking information."
    if intent == "delivery_delay":
        return f"Hi {customer_name}, I’m sorry about the delivery delay. I’ll check the shipment status and the applicable delivery SLA so we can determine the next step."
    if intent == "refund":
        return f"Hi {customer_name}, I understand you’re waiting for your refund. I’ll verify the refund transaction and check its current status before confirming the next step."
    if intent == "payment_status":
        return f"Hi {customer_name}, I’ll verify the payment transaction and its current gateway status so I can give you an accurate update."
    return f"Hi {customer_name}, I understand your request. I’ll review the relevant information and help with the next step."
