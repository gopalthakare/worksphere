# Task 02 delivery — Express API foundation

## Carried forward
- Claude's Next.js frontend is preserved.
- Task 01 PostgreSQL migration and database documentation are preserved.
- The Task 01 database is already reported as successfully migrated and verified by the user (17 tables).

## Implemented in this task
- Express 5 + TypeScript backend under `backend/api`.
- PostgreSQL connection pool and `SELECT 1` readiness probe.
- Environment variable validation using Zod.
- Helmet security headers and configured CORS allowlist.
- Request ID propagation and structured HTTP request logs.
- Centralized, consistent API errors and 404 handling.
- Zod request-body validation middleware.
- PostgreSQL error mapping for common uniqueness, foreign-key and check-constraint failures.
- Reusable PostgreSQL transaction helper with commit/rollback.
- Graceful shutdown of the HTTP server and database pool.
- Seven HTTP smoke tests covering liveness, readiness success/failure, 404s, request IDs and CORS.
- Windows-friendly PowerShell environment setup instructions.

## API endpoints
- `GET /api/v1/health` — liveness; does not require PostgreSQL.
- `GET /api/v1/ready` — readiness; checks PostgreSQL using `SELECT 1`.

## Important limits
- No login/register/JWT endpoints yet.
- No organization/project/task CRUD APIs yet.
- No tenant-scoped repositories or frontend API integration yet.
- No FastAPI, Redis, queue workers or WebSockets yet.
- The package registry was unreachable from the build environment, so the dependency lockfile could not be regenerated here. Run `npm install` once after extracting this ZIP; do not use `npm ci` until npm has refreshed `package-lock.json`.
- Typecheck, API tests and build must be run on the user's machine after npm installation. They were not claimed as passed in this environment.

## User verification steps

1. Extract this ZIP.
2. From the project root, run `npm install`.
3. Copy `backend/api/.env.example` to `.env` and set the correct PostgreSQL username/password.
4. Run `npm run api:typecheck`.
5. Run `npm run api:test`.
6. Run `npm run api:build`.
7. Start the API with `npm run api:dev`.
8. Check `http://127.0.0.1:4000/api/v1/health` and `http://127.0.0.1:4000/api/v1/ready`.

The ready endpoint should report PostgreSQL as `connected`. If it returns 503, check the `.env` connection string and that the PostgreSQL Windows service is running.
