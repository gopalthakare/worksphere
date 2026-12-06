# Assessment 08 – Third-party integrations

This delivery implements three integrations: Resend transactional email, Supabase Storage object storage, and a signed inbound webhook receiver. Google Calendar and payment/subscription integrations are intentionally not included: the assessment accepts a calendar **or** webhook integration, and WorkSphere does not currently offer paid plans.

## 1. Apply the database migration

After migrations 001–004, apply:

```bash
psql "$DATABASE_URL" -f backend/database/migrations/005_assessment08_integrations.sql
```

The migration adds password-reset tokens, file metadata and an idempotent webhook inbox. File bytes are not stored in PostgreSQL.

## 2. Configure Resend email

1. Create a Resend account and verify a sending domain.
2. Create an API key with permission to send email.
3. Set `RESEND_API_KEY` and `EMAIL_FROM` in the root `.env` (or the API process environment).
4. Use a sender address on the verified domain.

The Express API sends member invitations and password-reset links. Invitation tokens are random, single-use, stored only as SHA-256 hashes and expire after seven days. Password-reset tokens are random, single-use, stored as hashes, expire after 30 minutes, and invalidate existing refresh sessions after a successful reset. The forgot-password response is deliberately generic to avoid account enumeration. If invitation email delivery is unavailable, the API returns a fallback invitation URL; reset requests never expose reset tokens in the API response.

## 3. Configure Supabase Storage

1. Create a Supabase project.
2. Create a **private** Storage bucket named `worksphere-files` (or set `SUPABASE_STORAGE_BUCKET` to your bucket name).
3. Set `SUPABASE_URL` and the server-only `SUPABASE_SERVICE_ROLE_KEY` in the root `.env`.
4. Never expose the service-role key to the browser or commit it to Git.

The Express API streams uploads to Supabase Storage and writes metadata/ownership to PostgreSQL. A member must belong to the workspace and select a project or task. Downloads use five-minute signed URLs generated after workspace authorization. Uploads are limited to 25 MiB by default and a documented extension allowlist. Auditors have read-only access; a file can be deleted by its uploader or a workspace owner/project manager. The Files page supports project files and task attachments through the same storage bucket.

API routes (Bearer access token required):

- `GET /api/v1/organizations/:orgId/files`
- `POST /api/v1/organizations/:orgId/files/upload` – raw file body; headers `Content-Type`, `x-file-name` (URL-encoded), and either `x-project-id` or `x-task-id` (both may be supplied)
- `GET /api/v1/organizations/:orgId/files/:fileId/download`
- `DELETE /api/v1/organizations/:orgId/files/:fileId`

## 4. Configure signed inbound webhooks

Set `INBOUND_WEBHOOK_SECRET` to a random secret of at least 32 characters. Send `POST /api/v1/webhooks/events` with `Content-Type: application/json`, `x-worksphere-signature` containing the lowercase hexadecimal HMAC-SHA256 of the **exact raw request body**, and optional `x-webhook-provider` (defaults to `external`). The JSON body must contain string fields `id` and `type`.

Example signature generation (Node.js):

```js
import { createHmac } from 'node:crypto';
const body = Buffer.from(JSON.stringify({ id: 'evt_123', type: 'project.updated', data: { projectId: '...' } }));
const signature = createHmac('sha256', process.env.INBOUND_WEBHOOK_SECRET).update(body).digest('hex');
```

The API verifies signatures with constant-time comparison. The database unique constraint on `(provider, event_id)` makes retries idempotent: the first request is recorded and a repeated event returns `duplicate: true` without inserting another row. Invalid signatures and malformed events are rejected. This receiver currently records verified events in the durable inbox; it does not yet trigger domain-specific business actions or a background worker.

## 5. Run and verify

```bash
npm install
npm run api:typecheck
npm run api:test
npm run typecheck
npm run build
```

Start PostgreSQL, then start the API and frontend in separate terminals:

```bash
npm run api:dev
npm run dev
```

Set `NEXT_PUBLIC_USE_MOCK=false` and `NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1`. Configure all integration secrets in `.env`; restart the API after changing them.

## 6. Test/demo checklist

- Invite a new email from Team. Confirm the email arrives; with Resend intentionally unconfigured, verify the fallback link is available.
- Request a password reset. Confirm the generic response, email link, 30-minute expiry and single-use behavior. Verify old refresh sessions are revoked after reset.
- Upload a project file and a task attachment from Files. Confirm both appear in the list, download works, and authorized deletion removes both metadata and the object.
- Try an unsupported extension, empty body, oversized file, cross-workspace project/task ID, auditor upload and unauthorized delete.
- Send a webhook with a valid signature twice. Verify first response `duplicate: false`, second response `duplicate: true`, and only one row exists in `webhook_events`. Change one byte or the secret and verify a 401.

## Security and operational notes

- Secrets are read only by the Express API; do not add `NEXT_PUBLIC_` to provider secrets.
- Tokens are hashed at rest; password-reset responses do not reveal account existence.
- Webhook signatures cover raw bytes, not re-serialized JSON.
- The webhook inbox is idempotent, but domain event processing is intentionally not claimed as implemented in this delivery.
- Storage and email depend on external provider credentials/network availability. Failures return safe messages; stack traces and credentials are not sent to clients.
- The service-role storage credential bypasses bucket RLS, so all authorization is enforced by Express and must be retained on the server.
