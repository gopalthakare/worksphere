# Assessment 09 — Docker & Containerization

## Included in this delivery

This Docker setup packages the runnable services present in this source archive:

- **web** — Next.js 15 frontend, built as a production image.
- **api** — Express + TypeScript API, compiled and run on Node.js.
- **analytics** — FastAPI analytics/report service on Python 3.11.
- **postgres** — PostgreSQL 16 with migrations mounted for first-time database initialization.
- **redis** — Redis 7 with append-only persistence, ready for the queue/worker implementation.

The Node Dockerfile is multi-stage. The API and web runtime images install production dependencies only. The Python service runs as a dedicated non-root user. PostgreSQL, Redis and generated reports use named volumes. Health checks gate service startup, and Docker networks separate browser-facing services, application services and the private data tier. Only localhost ports are published.

## Source-version gap to resolve

This archive does **not** contain a Redis/BullMQ queue producer, worker entry point, or WebSocket/SSE server. The existing source notes also identify Redis/BullMQ and WebSockets as not yet delivered, and the webhook receiver currently records verified events without dispatching them to a worker. Therefore this delivery includes Redis infrastructure but does not invent an idle worker container or claim worker orchestration is complete. Add the actual Assessment 07 worker code to this source before adding a `worker` service to Compose.

## One-time environment setup (Windows PowerShell)

From the repository root, preserve any existing `.env` and add the following values to it. Do not replace an existing file containing your integration credentials.

```env
POSTGRES_DB=worksphere
POSTGRES_USER=worksphere
POSTGRES_PASSWORD=REPLACE_WITH_A_LONG_RANDOM_URL_SAFE_PASSWORD
ANALYTICS_SERVICE_TOKEN=REPLACE_WITH_THE_SAME_RANDOM_SECRET_USED_BY_FASTAPI
JWT_ACCESS_SECRET=REPLACE_WITH_A_RANDOM_SECRET_AT_LEAST_32_CHARACTERS
NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
WORKSPHERE_DOCKER_APP_BASE_URL=http://127.0.0.1:3000
```

Use URL-safe hexadecimal characters for `POSTGRES_PASSWORD` (for example, generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). Keep `.env` out of Git. The values shown above are placeholders, not production credentials.

If this is a fresh checkout with no `.env`, copy the example first:

```powershell
Copy-Item .env.example .env
```

Then replace the placeholder values before starting the stack.

## Build and run

```powershell
docker compose config
docker compose build
docker compose up -d
docker compose ps
```

On the first startup, PostgreSQL executes migrations `001` through `005` from `backend/database/migrations` in filename order. This automatic initialization happens only when the PostgreSQL data volume is empty. If you already have a database, do not expect Docker to rerun migrations against it.

## Verify service health

```powershell
Invoke-RestMethod http://localhost:4000/api/v1/health
Invoke-RestMethod http://localhost:4000/api/v1/ready
Invoke-RestMethod http://localhost:8000/api/v1/health
Invoke-RestMethod http://localhost:8000/api/v1/ready
Invoke-WebRequest http://localhost:3000 -UseBasicParsing

docker compose ps
```

Expected: web, api, analytics, postgres and redis are `Up` and healthy. API readiness checks PostgreSQL. Analytics readiness checks its report volume and service-token configuration.

## Useful operations

```powershell
# Follow logs for the whole stack
docker compose logs -f --tail 100

# Follow one service
docker compose logs -f api

# Open a shell in the API container
docker compose exec api sh

# Inspect PostgreSQL from inside its container
docker compose exec postgres psql -U worksphere -d worksphere

# Stop containers but keep database, Redis and report data
docker compose down

# Start again using the same persistent data
docker compose up -d
```

**Do not run `docker compose down -v` unless you intentionally want to delete the PostgreSQL database, Redis data and report artifacts.**

## Network and security notes

- The web and API ports are bound to `127.0.0.1`, not exposed to the local network.
- PostgreSQL and Redis are isolated on the internal `data` network. Their ports are published only to localhost for local development.
- API-to-analytics traffic uses the private Docker service name `analytics:8000`; the browser-facing API URL remains `http://localhost:4000/api/v1` because browser code runs on the host. The Docker API `APP_BASE_URL` defaults to `http://127.0.0.1:3000` to satisfy the API production-environment guard while still opening locally.
- API and analytics share the same service token. Do not put the token in a `NEXT_PUBLIC_*` variable.
- Node and Python application containers run as non-root users. PostgreSQL and Redis use their official image defaults.
- Resend and Supabase credentials are passed only to the server-side API container.

## Assessment 09 verification evidence to capture

After running the stack locally, retain:

1. Screenshot of Docker Desktop showing the five running services.
2. `docker compose ps` output with health states.
3. `docker compose logs --tail 100` showing clean startup and database readiness.
4. Browser screenshot of `http://localhost:3000`.
5. Successful API liveness/readiness and Analytics liveness/readiness responses.
6. `docker volume ls` showing named volumes for PostgreSQL, Redis and reports.

## Remaining item before marking Assessment 09 fully complete

The worker service cannot be safely added from this archive because no worker source or queue contract is present. Include the actual Assessment 07 queue/worker implementation in the project snapshot, then add its process as a separate Compose service using the same built API image (or a dedicated worker image), with Redis/PostgreSQL health dependencies and a worker health check.
