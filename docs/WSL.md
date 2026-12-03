# NEXA CX on WSL

Open the extracted project in Ubuntu on WSL. Check that the Docker server and
Compose are available with `docker version` and `docker compose version`.

For a local build, copy `.env.example` to `.env`. Set a fresh PostgreSQL
password in both `POSTGRES_PASSWORD` and `DATABASE_URL`, and generate a fresh
`JWT_SECRET`. Then start the local Compose stack.

    docker compose up -d --build
    curl --fail http://localhost:3000/api/health
    docker compose exec api python -m app.seed

The local dashboard is at http://localhost:3000. The README documents the demo
account. Replace its password before making the API reachable outside the PC.

The private Docker Hub image `gandhinayak/nexa-cx-backend:1.0.0` can run both
FastAPI and the Redis worker. Authenticate as gandhinayak with `docker login`
if you choose to pull that image instead of building from source.

The Vercel dashboard is at https://nexa-cx-kappa.vercel.app. It will need a
redeployment configured to reach your WSL backend through an HTTPS endpoint.
