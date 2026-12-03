# NEXA CX — Complete Working Explanation

## 1. Purpose

NEXA CX is designed to solve the fragmentation problem in customer support. Instead of keeping separate context for WhatsApp, email, web chat and voice, the system maps every interaction to a common tenant and customer identity.

The system then applies AI to understand the interaction and decides whether to answer, recommend an action, execute a low-risk workflow, or escalate to a human.

## 2. Runtime components

### Frontend

The Next.js application provides:
- Login
- Conversation list
- Unified message timeline
- Customer context
- AI insights
- Next-best-action panel
- Safety indicators

### API

FastAPI exposes:
- `/auth/login`
- `/auth/me`
- `/messages`
- `/customers`
- `/conversations`
- `/conversations/{id}`
- `/health`
- `/metrics`

### PostgreSQL

PostgreSQL stores:
- tenants
- users
- customers
- conversations
- messages
- AI insights
- tickets
- audit events

Every operational table contains a tenant ID where required so queries can be scoped to the authenticated organization.

### Redis

Redis has two roles:
1. Cache/message infrastructure.
2. Redis Streams event queue.

When a message is processed, the backend publishes a `message.processed` event. The worker consumes the stream and acknowledges the event.

### Chroma

Chroma stores the knowledge collection used by the RAG layer.

Demo policy documents are inserted by the seed command.

### LLM adapter

The AI module supports an OpenAI-compatible `/chat/completions` endpoint through environment variables. If no LLM is configured, local deterministic heuristics continue to provide intent, sentiment, urgency and response generation so the demo remains runnable.

### Nginx

Nginx acts as the API gateway:
- `/api/*` -> FastAPI
- `/docs` -> FastAPI documentation
- `/metrics` -> Prometheus endpoint
- `/` -> Next.js frontend

### Prometheus

Prometheus scrapes `/metrics` from the FastAPI service.

## 3. End-to-end message flow

1. A customer sends a message through a supported channel.
2. A channel adapter normalizes it into the `MessageIn` schema.
3. The authenticated tenant is identified.
4. The system finds or creates the customer using `customer_external_id`.
5. An open conversation is found for that customer/channel or a new conversation is created.
6. The original message is stored.
7. PII is masked in the redacted representation.
8. The intent classifier identifies the probable intent.
9. Sentiment and emotion are estimated.
10. Urgency is calculated from message signals, sentiment, customer value and repeat-contact count.
11. The RAG layer searches Chroma for relevant knowledge.
12. The next-best-action engine creates a recommended action list.
13. A confidence score is calculated.
14. If an external LLM is configured, it receives the controlled prompt plus relevant context. Otherwise, the deterministic fallback response generator is used.
15. The AI response is stored.
16. If urgency is critical or confidence is below the configured threshold, a ticket is created.
17. An audit event is written.
18. A Redis Stream event is published.
19. The worker consumes and acknowledges the event.
20. The frontend refreshes the conversation and displays the resulting AI insight.

## 4. Why the architecture is hybrid

An enterprise CX platform should not send every task directly to an LLM.

Classification, permissions, ticket creation and financial actions benefit from deterministic controls.

The LLM is used where language understanding and generation are valuable.

This reduces:
- hallucination risk
- cost
- latency
- uncontrolled business actions

## 5. Multi-channel design

The backend does not hard-code business logic into WhatsApp or email code.

Adapters convert external provider events into a common internal event model.

This means the same pipeline can process:

```text
WhatsApp
Email
Web Chat
Voice
Social
   ↓
Common message event
   ↓
NEXA AI pipeline
```

## 6. RAG

The knowledge flow is:

```text
Customer query
     ↓
Embedding/retrieval layer
     ↓
Relevant policy documents
     ↓
Controlled LLM prompt
     ↓
Grounded answer
```

The demo contains:
- refund policy
- delivery policy
- payment policy
- technical policy

## 7. Safety model

The platform implements multiple controls:

### PII masking

Email addresses, phone-like strings and payment-card-like strings are redacted before the redacted text is retained for analytics.

### Confidence gate

General support messages receive lower confidence in the demo. Recognized intents receive higher confidence.

### Urgency gate

Critical urgency creates a ticket for human review.

### Policy gate

The next-best-action result indicates whether normal policy checks or human review should occur.

### Audit trail

The system records the AI processing event and key decision metadata.

## 8. Authentication

The demo uses JWT tokens.

The token includes:
- user ID
- tenant ID
- role
- expiry

The backend retrieves the authenticated user and scopes data using the user's tenant.

## 9. Frontend working

The frontend first displays login.

After authentication:
- conversation list is loaded
- selecting a conversation calls the detail endpoint
- the center pane displays messages
- the right pane displays AI insights
- the next-best-action card shows recommended actions
- the safety card shows the active controls

The Send & Analyze button creates a new web-chat message and invokes the AI pipeline.

## 10. Demo sequence

Use this message to demonstrate delivery intelligence:

`This is the third time I've contacted you. My order is still late and I need it today.`

Expected behavior:
- delivery delay intent
- negative sentiment
- high urgency
- elevated churn risk
- delivery-related next-best actions
- possible escalation depending on calculated score

Use this message to demonstrate refund intelligence:

`My refund still hasn't arrived. I've already contacted support twice.`

Expected behavior:
- refund intent
- negative/frustrated sentiment
- elevated urgency
- payment/refund next-best actions
- potential human escalation

## 11. Production hardening

Before production:
- replace demo password
- use a strong managed JWT secret
- add Alembic migrations
- use a managed PostgreSQL instance
- use managed Redis
- use authenticated/private vector storage
- implement provider webhook signature verification
- add real speech-to-text
- add real WhatsApp/email/social connectors
- add CRM/ticketing credentials
- add rate limiting
- add structured logging
- add distributed tracing
- add model evaluation and regression tests
- add human review workflows
- add backup/restore
- add disaster recovery
- add compliance controls
- add secret management
- add TLS
- add CI/CD
