from datetime import datetime
from pydantic import BaseModel, EmailStr, Field, field_validator


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=1024)
    new_password: str = Field(min_length=12, max_length=72)

    @field_validator("new_password")
    @classmethod
    def check_bcrypt_limit(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must be at most 72 bytes")
        return value


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class MessageIn(BaseModel):
    customer_external_id: str
    customer_name: str = "Unknown Customer"
    customer_email: EmailStr | None = None
    customer_phone: str | None = None
    channel: str = Field(pattern="^(whatsapp|email|webchat|voice|social)$")
    text: str
    subject: str | None = None


class CustomerOut(BaseModel):
    id: int
    external_id: str
    name: str
    email: str | None
    phone: str | None
    lifetime_value: float
    churn_risk: float

    model_config = {"from_attributes": True}


class MessageOut(BaseModel):
    id: int
    sender_type: str
    text: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ConversationOut(BaseModel):
    id: int
    channel: str
    status: str
    subject: str | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class InsightOut(BaseModel):
    model_config = {"from_attributes": True}
    intent: str
    sentiment: str
    emotion: str
    urgency_score: float
    churn_risk: float
    confidence: float
    next_best_action: dict
    sources: list


class ConversationDetail(BaseModel):
    conversation: ConversationOut
    customer: CustomerOut
    messages: list[MessageOut]
    insight: InsightOut | None = None
