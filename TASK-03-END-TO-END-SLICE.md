# Task 03 — First end-to-end backend slice

## Included in this delivery

- Real email/password registration and login against PostgreSQL.
- Password hashing with Node.js scrypt; passwords are never stored in plaintext.
- Short-lived signed JWT access tokens.
- Opaque refresh tokens stored as SHA-256 hashes in PostgreSQL, rotated on refresh and delivered only in an HttpOnly cookie; refresh rotation preserves the original remember-me duration.
- Logout revokes the refresh token.
- Organization listing and server-side membership checks.
- Project list/create/read/update/archive/delete APIs with tenant scoping and role checks.
- Task list/create/read/update/move/delete APIs with tenant scoping, project-level visibility checks and task-version conflict detection.
- Task comments, activity events, audit records and assignment notifications.
- Team directory, activity, notification and global search APIs used by existing UI components.
- Next.js auth/session integration and API mode controls. Demo account buttons, demo role switching, and simulated remote task edits are hidden in real API mode.
- PostgreSQL migration 002 for API-required fields and refresh-token persistence.

## Deliberate limitations

- Password recovery endpoints return a clear `501` until an email provider is configured.
- Invitation acceptance and member invitation workflows are not implemented in this milestone.
- File uploads, workflows, analytics/FastAPI, Redis/BullMQ, WebSockets and deployment remain future tasks.
- Team invitations and member role changes are still not wired to the UI.
- The platform-administrator experience remains demo-only pending a separate platform-admin API.
- Real-time update delivery is not implemented; the task panel currently polls task detail.

Migration 002 creates an `auth_refresh_tokens` table (the database will have 18 tables after it), adds the project owner/priority fields and task key/labels fields, and adds the `backlog` task status.

## Apply the additional migration

The original `001_init.sql` is not rerun. Apply only migration 002 to the database that already contains the first migration:

```powershell
psql "postgresql://postgres:YOUR_PASSWORD@localhost:5432/worksphere" -v ON_ERROR_STOP=1 -f backend/database/migrations/002_api_auth_and_ui_fields.sql
```

You can alternatively execute the file in pgAdmin's Query Tool.

## Configure the root `.env`

Keep the working `DATABASE_URL` from Task 02. Add/update these values:

```env
API_HOST=127.0.0.1
API_PORT=4000
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
JWT_ACCESS_SECRET=paste-a-unique-random-secret-of-at-least-32-characters-here
JWT_ACCESS_TTL_SECONDS=900
REFRESH_TOKEN_DAYS=30
NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
NEXT_PUBLIC_USE_MOCK=false
```

Replace the JWT example with a unique random value of 32+ characters; do not commit `.env`. Keep your already-working `DATABASE_URL` unchanged.

## Install and run

From the project root, run `npm install` first. This reconciles the project manifest with the lockfile so the backend packages are installed; do not use `npm ci` before that synchronization.

Terminal 1:

```powershell
npm run api:dev
```

Terminal 2:

```powershell
npm run dev
```

Open `http://localhost:3000/register`, create a real workspace, then create a project and task. Sign out and sign back in to verify persisted credentials and refresh-cookie restoration.

## Verify

Run the checks below after both services start. The API suite contains 14 test cases, including request/validation/security-helper tests; route behavior that requires live PostgreSQL must also be checked in the UI.

```powershell
npm run api:typecheck
npm run api:test
npm run api:build
npm run typecheck
npm test -- --runInBand
npm run build
```

The database-backed flows require a running PostgreSQL database with migrations 001 and 002. Do not use demo login accounts after `NEXT_PUBLIC_USE_MOCK=false`; register a fresh user through the UI.
