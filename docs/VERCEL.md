# Vercel deployment

The frontend project uses the `frontend` root and a production
`NEXA_API_ORIGIN` pointing to the FastAPI deployment. The Next.js rewrite
forwards `/api/*` to that origin.

Use `backend-vercel` as the root of the FastAPI project. Connect a dedicated
PostgreSQL database and set `DATABASE_URL`, `JWT_SECRET`, `NEXA_ADMIN_EMAIL`,
and `NEXA_ADMIN_PASSWORD` in Vercel. The admin is created on first startup.
This deployment uses bundled demo policies. Docker Compose runs the full
local stack with Redis and Chroma.

## Workspace features

The inbox supports manual intake for web chat, WhatsApp, email, voice
transcripts, and social messages. It also supports filtering by channel,
closing or reopening conversations, and saving internal notes. Draft replies
remain in the inbox.

The workspace includes a searchable customer directory, ticket assignment and
status controls, a knowledge base, analytics, and an administrator audit log.
Administrators can add and edit tenant policy articles. Relevant articles
appear among the policy sources returned with message analysis.

Live provider delivery and voice transcription require external integrations.
