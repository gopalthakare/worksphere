# Task 03 checkpoint — frontend and API integration

## Confirmed by the user
The user manually tested the running app and reported:
- Registration and authentication work.
- The dashboard loads with the newly registered owner account.
- Projects can be created and displayed.
- Tasks can be created and displayed.
- Kanban status movement works.
- Project/task data persists after refresh.
- Comments work.
- Refresh-token session handling works.

These are user-reported manual results, not automated test results from this package build.

## Included fixes
- `backend/api/src/routes/team.routes.ts` uses `Router({ mergeParams: true })`.
  This is required because the router is mounted beneath `/organizations/:orgId/members`; without `mergeParams`, `req.params.orgId` is not inherited by the child router.
- `backend/api/src/middleware/error-handler.ts` contains the normal centralized error handler and PostgreSQL error mapping. Temporary ad-hoc diagnostic logging for `INVALID_DATA` is not included. Structured logging for unexpected 5xx errors remains.

## Registration and login behavior
The current registration flow intentionally:
1. Creates the user and organization in one database transaction.
2. Creates the owner membership.
3. Issues an access token and HttpOnly refresh cookie.
4. Signs the new user into the frontend session.
5. Redirects directly to `/dashboard`.

This is standard auto-login-after-registration behavior; it is not an error.

After logging out, the user should sign in with the same email and password. Correct credentials should succeed. Incorrect credentials must return HTTP 401 with `INVALID_CREDENTIALS`; rejecting incorrect credentials is expected security behavior.

## Important testing sequence
1. Register with a new email address.
2. Confirm dashboard opens without a second login.
3. Sign out.
4. Sign in with the same email/password — expected success.
5. Sign out again.
6. Try an incorrect password — expected rejection and no dashboard access.
7. Check that the Team page loads without an `INVALID_DATA` / missing-org-id error.

## Scope not claimed complete
This checkpoint does not claim that every WorkSphere assessment is complete. Invitations, full member administration, file storage, workflow execution, FastAPI analytics, Redis/BullMQ, WebSockets, full integration testing and deployment remain future work.
