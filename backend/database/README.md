# WorkSphere database foundation — Task 01

This folder contains the first backend milestone for the WorkSphere project.

## What is included

- PostgreSQL 16 schema, independent of hosted authentication platforms.
- 17 core tables covering users, profiles, platform roles, organizations, memberships, projects, project members, milestones, tasks, subtasks, comments, attachments, activity, workflows, invitations, notifications and audit logs.
- Tenant-aware composite foreign keys for project/task relationships.
- Role and status constraints, unique constraints, indexes and updated-at triggers.
- Docker Compose configuration for local PostgreSQL.

## Why plain PostgreSQL migrations first?

The assessment requires PostgreSQL and a justified ORM/query layer. For this first milestone, versioned SQL migrations make constraints, indexes, transactions and tenant-aware foreign keys explicit and reviewable. The Express API can use the `pg` driver with parameterized queries and explicit transactions. We will document and test that choice in the backend milestone.

## Start the database

From the project root:

```bash
docker compose up -d postgres
```

The SQL migration is mounted into PostgreSQL's initialization directory. It runs automatically when the named volume is first created.

Check readiness:

```bash
docker compose ps
docker compose logs postgres
```

Connect with `psql` if installed:

```bash
psql "postgresql://worksphere:worksphere_dev_password@localhost:5432/worksphere"
```

List tables:

```sql
\dt
```

## Reset a local development database

This permanently deletes the local database volume:

```bash
docker compose down -v
docker compose up -d postgres
```

Do not use this reset command if you have data you want to keep.

## Important security notes

- Credentials in `docker-compose.yml` are local-development-only.
- Do not expose PostgreSQL publicly.
- The schema does not yet implement authentication or authorization. Those belong to the Express API milestone.
- Every API query must scope tenant-owned records by the authenticated user's authorized `org_id`; never trust a client-supplied organization ID by itself.
- The schema's composite foreign keys prevent cross-organization references for project/task-linked records, but they do not replace API authorization.
- Password hashes must be created by the future auth service using a password-hashing algorithm such as Argon2id. Never store plaintext passwords.
- Do not use test fixtures or seeded accounts for real authentication.

## Next milestone

The Express API foundation is implemented in `../../api`. See `../../api/README.md` for configuration and verification instructions. Authentication and tenant-aware business repositories are subsequent milestones.


## Apply the API integration migration

If `001_init.sql` has already been applied to your local database, apply the next migration once:

```powershell
psql "postgresql://postgres:YOUR_PASSWORD@localhost:5432/worksphere" -v ON_ERROR_STOP=1 -f backend/database/migrations/002_api_auth_and_ui_fields.sql
```

Or open `002_api_auth_and_ui_fields.sql` in pgAdmin Query Tool while connected to `worksphere` and execute it. This adds project priority/owner fields, task keys/labels, the `backlog` task status and refresh-token storage needed by the Express API.


## Analytics migration

For the Task 05/06 Python analytics integration, apply `migrations/004_task_completion_timestamps.sql` after migrations 001, 002 and 003. It adds `tasks.completed_at` and indexes it. Verify with `docs/verify_task05_06.sql`.

## Workflow execution queue

The existing `workflow_rules` table is used by the workflow API. Apply `migrations/006_workflow_execution_queue.sql` once to add durable execution records, retry state and execution history:

```powershell
psql "postgresql://postgres:YOUR_PASSWORD@localhost:5432/worksphere" -v ON_ERROR_STOP=1 -f backend/database/migrations/006_workflow_execution_queue.sql
```
