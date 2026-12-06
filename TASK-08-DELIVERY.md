# Task 08 delivery summary

Included in this repository:

- Resend transactional email for member invitations and forgot-password recovery.
- Single-use invitation tokens (seven-day expiry) and password-reset tokens (30-minute expiry), stored as hashes.
- Supabase Storage integration for project files and task attachments, with PostgreSQL metadata, workspace authorization and short-lived signed download URLs.
- Signed inbound webhook endpoint with raw-body HMAC-SHA256 verification and database-backed event-id deduplication.
- Migration 005, environment examples, API docs, frontend Files workflow, and webhook signature unit tests.

Not included by design: Google Calendar OAuth/sync and payment/subscription processing. Assessment 08 permits a calendar **or** webhook integration; the signed webhook receiver is the selected option. WorkSphere currently has no paid plans.

## Setup

Follow `ASSESSMENT-08-INTEGRATIONS.md`. Apply database migrations 001–005, configure provider credentials in the root `.env`, and run the documented checks. Do not commit `.env` or expose the Supabase service-role key in browser variables.

## Verification status

Changed TypeScript/TSX files passed a syntax transpilation check in the packaging environment, and the webhook HMAC behavior passed a Node.js smoke check. Full npm install, TypeScript typecheck, API test suite and Next.js production build were not run because the dependency installation attempt timed out in the packaging environment. Run the commands in `ASSESSMENT-08-VERIFICATION.md` locally and retain the actual output for submission.


## Follow-up fix (route access and email diagnostics)

- The dashboard route guard now contains entries for every route in the sidebar. The Files page is available to all workspace roles; management and audit routes follow the navigation role matrix.
- Resend failures now write a bounded provider status/message to the Express server log. Credentials and raw provider responses are not returned to the browser.
- After updating, restart the Express API and frontend. Check the API terminal for `email_provider_rejected` or `email_provider_request_failed` if a test email still fails.
