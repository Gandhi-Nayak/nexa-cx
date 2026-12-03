# NEXA CX — AI Customer Experience Operating System

NEXA CX is a full-stack reference implementation for unified, multi-channel customer support.

## Implemented architecture

- Frontend: Next.js + TypeScript + Tailwind CSS
- Backend: Python + FastAPI
- Database: PostgreSQL
- Cache / message queue: Redis Streams
- Vector database: Chroma
- AI: provider-agnostic LLM adapter + deterministic fallback models
- Integrations: WhatsApp, email, web chat, voice/STT, generic CRM and ticketing adapters
- Infrastructure: Docker Compose + Nginx API gateway
- Observability: Prometheus metrics + health endpoints
- Security: JWT authentication, RBAC, tenant isolation fields, audit events, PII masking, policy gates
- Async processing: Redis Streams worker
- RAG: Chroma-backed knowledge retrieval

## Main workflow

Channel -> identity resolution -> conversation storage -> AI analysis -> RAG -> next-best-action -> policy/safety gate -> response/action -> analytics.

## Quick start

1. Copy `.env.example` to `.env`.
2. Start the stack:

```bash
docker compose up --build
```

3. Open:
   - Frontend: http://localhost:3000
   - API gateway: http://localhost:3000/api
   - API docs: http://localhost:3000/docs
   - Prometheus: http://localhost:9090

4. Seed demo data:

```bash
docker compose exec api python -m app.seed
```

5. The demo login is:
   - email: `admin@example.com`
   - password: `Admin123!`

The frontend can also work without an external LLM. If `LLM_BASE_URL` is empty, NEXA uses deterministic local heuristics for intent, sentiment and urgency, plus a template response generator. This makes the project runnable for a college/demo environment.

## Production notes

This repository is a reference implementation, not a production certification. Before production deployment, add managed secrets, TLS, database migrations, real channel credentials, durable object storage, provider-specific webhook verification, stronger identity verification, model evaluation, rate limiting at the edge, backups, disaster recovery, and compliance controls appropriate to the business.
