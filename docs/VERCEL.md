# Vercel deployment

The frontend project uses the `frontend` root and a production
`NEXA_API_ORIGIN` pointing to the FastAPI deployment. The Next.js rewrite
forwards `/api/*` to that origin.

Use `backend-vercel` as the root of the FastAPI project. Connect a dedicated
PostgreSQL database and set `DATABASE_URL`, `JWT_SECRET`, `NEXA_ADMIN_EMAIL`,
and `NEXA_ADMIN_PASSWORD` in Vercel. The admin is created on first startup.
This deployment uses bundled demo policies. Docker Compose runs the full
local stack with Redis and Chroma.
