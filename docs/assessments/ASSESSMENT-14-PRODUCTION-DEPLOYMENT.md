# Assessment 14 — Production Deployment

## Scope and implementation

This assessment documents the WorkSphere production-like deployment and its operational evidence. The implementation uses the existing Docker Compose stack for reproducible local deployment and Railway for the hosted application.

### Deployment topology

- **Web:** Next.js application, exposed locally on port `3000`.
- **API:** Express service, exposed locally on port `4000`.
- **Analytics:** FastAPI service, exposed locally on port `8000`.
- **Data:** PostgreSQL and Redis services on the Compose data network.
- **Isolation:** PostgreSQL and Redis are not intended to be publicly exposed; Compose binds their host ports to loopback. The `data` network is internal.
- **Health:** Compose health checks cover web, API, analytics, PostgreSQL, and Redis. API readiness is available at `/api/v1/ready`; analytics readiness is `/api/v1/ready` on its service.
- **Hosted edge:** Railway provides the public HTTPS domain/edge routing for the deployed web and API services. The platform-managed edge is the reverse-proxy/TLS termination layer; no separate proxy container is added.

## Configuration and secrets

1. Copy `.env.example` to `.env` and supply local values.
2. Keep `.env` out of source control. The repository's `.gitignore` ignores `.env`.
3. Set `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, and `ANALYTICS_SERVICE_TOKEN` to non-empty, unique values.
4. The Compose API configuration requires `JWT_ACCESS_SECRET`; it no longer silently falls back to a predictable development secret.
5. Configure hosted secrets in Railway service variables, not in committed files or client-side `NEXT_PUBLIC_` variables.
6. Never paste secrets into issue trackers, screenshots, assessment evidence, or source control.

## Local production-like run

From the repository root:

```powershell
docker compose config --quiet
docker compose build
docker compose up -d
docker compose ps
```

All five services were previously observed in a healthy state. Structured API request logs include request IDs, HTTP status codes, and durations. Health-check requests returned HTTP 200 in the captured local logs.

## Backup and restore

The repository includes `scripts/assessment-14-backup-restore.ps1`. Run it from PowerShell at the project root:

```powershell
.\scripts\assessment-14-backup-restore.ps1
```

The script:
- checks PostgreSQL readiness;
- creates a timestamped custom-format `pg_dump`;
- copies the dump into `backups/`;
- adds `backups/*.dump` to `.gitignore` if needed;
- recreates only the isolated `worksphere_restore_test` database;
- restores the dump into that test database;
- verifies that at least one public table exists; and
- performs read-only HTTPS GET checks against the configured frontend and API readiness URLs.

The script does not restore over the source database. It requires Docker Desktop's Linux engine to be running.

### Restore evidence already obtained

A local PostgreSQL backup was created at `backups/worksphere-assessment14.dump`. It was restored into the separate database `worksphere_restore_test`. A verification query returned **21 public tables**. This demonstrates a successful local backup/restore rehearsal.

**Important limitation:** this local restore rehearsal is not evidence of a production Railway database backup. The Railway Postgres service did not expose a manual backup-creation control in the user's current interface. A production backup must be obtained through an available Railway backup/export mechanism or a securely authenticated `pg_dump` executed from an environment with private database connectivity. Do not claim production backup coverage until that has been completed and independently restored.

## Hosted deployment evidence

Known hosted endpoints:

- Frontend: https://worksphere-production-95382e68.up.railway.app
- API: https://api-production-8be45b78.up.railway.app
- API readiness: https://api-production-8be45b78.up.railway.app/api/v1/ready

Run the included PowerShell script to capture current HTTP status output. Record screenshots showing:
- the frontend loaded over `https://`;
- API readiness returning HTTP 200;
- Railway Postgres private networking/settings (do not show credentials);
- Railway service variables configured (show names only, hide values);
- successful deployment logs and service health.

Do not state that a custom domain is configured unless the Railway Domains screen actually shows one. The Railway-generated HTTPS domain is sufficient evidence of hosted HTTPS if it is currently active.

## Test and operational evidence

Previously observed local evidence:
- Docker images for web, API, and analytics built successfully.
- Compose reported web, API, analytics, PostgreSQL, and Redis as healthy.
- API readiness requests returned HTTP 200.
- Analytics readiness requests returned HTTP 200.
- Structured API logs included request IDs, status codes, and request durations.
- The local PostgreSQL restore test returned 21 public tables.

Attach the current CI run/test output from GitHub Actions and screenshots from the hosted environment to the assessment submission. Do not invent test results or screenshots.

## Known limitations

- The local PostgreSQL backup/restore rehearsal is verified; a production Railway database backup/restore is not yet verified.
- Monitoring evidence is limited to platform service health, readiness checks, and structured application logs; no third-party monitoring service is configured.
- The Railway-generated HTTPS domains are documented; a custom domain should only be claimed if configured and verified in Railway.

## Evidence checklist

- [x] Reproducible Docker Compose configuration validated.
- [x] Production images built.
- [x] Five local Compose services observed healthy.
- [x] API and analytics readiness checks returned HTTP 200 in logs.
- [x] `.env` ignored by Git.
- [x] JWT fallback removed; secret is required by Compose.
- [x] Local PostgreSQL backup created.
- [x] Backup restored to separate test database.
- [x] Restored schema verified: 21 public tables.
- [ ] Current hosted frontend HTTPS screenshot.
- [ ] Current API readiness HTTP 200 screenshot.
- [ ] Railway private database networking screenshot.
- [ ] Railway secret variable names screenshot (values hidden).
- [ ] Current GitHub Actions CI run screenshot.
- [ ] Production Railway database backup and separate restore evidence, if supported by available access.

