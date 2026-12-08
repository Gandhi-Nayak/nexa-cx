from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from prometheus_client import Counter, generate_latest, CONTENT_TYPE_LATEST
from starlette.responses import Response
from sqlalchemy import select, update
from sqlalchemy.orm import Session
from .config import settings
from .db import init_db, get_db
from .models import User, Customer, Conversation, Message, AIInsight, AuditEvent
from .schemas import PasswordChange, LoginRequest, TokenResponse, MessageIn, ConversationDetail, ConversationOut, CustomerOut, MessageOut, InsightOut
from .security import hash_password, verify_password, create_token, current_user
from .services import process_message
from .workspace import router as workspace_router


MESSAGES_TOTAL = Counter("nexa_messages_total", "Processed inbound customer messages")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="NEXA CX API", version="1.0.0", lifespan=lifespan)

app.include_router(workspace_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok", "service": "nexa-api", "environment": settings.environment}


@app.get("/metrics")
def metrics():
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)


@app.post("/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email))
    if not user or not user.active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return TokenResponse(access_token=create_token(user))


@app.get("/auth/me")
def me(user: User = Depends(current_user)):
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role, "tenant_id": user.tenant_id}


@app.post("/auth/password")
def change_password(payload: PasswordChange, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    if verify_password(payload.new_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Choose a different password")
    updated = db.execute(
        update(User)
        .where(User.id == user.id, User.password_hash == user.password_hash)
        .values(password_hash=hash_password(payload.new_password))
        .execution_options(synchronize_session=False)
    )
    if updated.rowcount != 1:
        raise HTTPException(status_code=409, detail="Password changed in another session. Sign in again.")
    db.add(AuditEvent(
        tenant_id=user.tenant_id,
        actor=user.name,
        action="account.password_changed",
        resource=f"user:{user.id}",
        details={},
    ))
    db.commit()
    return {"status": "updated"}


@app.post("/messages")
async def ingest_message(payload: MessageIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    conversation, customer, insight = await process_message(db, user.tenant_id, payload.model_dump())
    MESSAGES_TOTAL.inc()
    return {
        "conversation_id": conversation.id,
        "customer_id": customer.id,
        "ai": InsightOut.model_validate(insight).model_dump(),
    }


@app.get("/customers", response_model=list[CustomerOut])
def customers(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Customer).where(Customer.tenant_id == user.tenant_id).order_by(Customer.created_at.desc())).all()
    return rows


@app.get("/conversations", response_model=list[ConversationOut])
def conversations(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Conversation).where(Conversation.tenant_id == user.tenant_id).order_by(Conversation.updated_at.desc())).all()
    return rows


@app.get("/conversations/{conversation_id}", response_model=ConversationDetail)
def conversation_detail(conversation_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    conversation = db.scalar(select(Conversation).where(
        Conversation.id == conversation_id,
        Conversation.tenant_id == user.tenant_id,
    ))
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")

    customer = db.get(Customer, conversation.customer_id)
    messages = db.scalars(select(Message).where(
        Message.conversation_id == conversation_id,
        Message.tenant_id == user.tenant_id,
    ).order_by(Message.created_at.asc())).all()
    insight = db.scalar(select(AIInsight).where(
        AIInsight.conversation_id == conversation_id,
        AIInsight.tenant_id == user.tenant_id,
    ).order_by(AIInsight.created_at.desc()))

    return {
        "conversation": conversation,
        "customer": customer,
        "messages": messages,
        "insight": insight,
    }
