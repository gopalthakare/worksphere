# Assessment 13 — API Documentation

## 1. Scope and design

This assessment publishes interactive OpenAPI/Swagger documentation for both WorkSphere backend services. The application behavior remains in the existing Express and FastAPI route handlers; the specifications describe those implemented contracts rather than creating a second implementation of the business rules.

| Service | Specification | Interactive documentation | Version |
|---|---|---|---|
| Express API | `/api/openapi.json` | `/api/docs` | `1.0.0`, URL prefix `/api/v1` |
| FastAPI analytics | `/openapi.json` | `/docs` (ReDoc at `/redoc`) | `1.0.0`, URL prefix `/api/v1` |

The Express contract is maintained in `backend/api/src/docs/openapi.ts` and is mounted by `backend/api/src/app.ts`. FastAPI generates its schema from endpoint metadata and Pydantic models in `backend/python/src/worksphere_analytics/`.

## 2. Run the documentation locally

### Express API

From the repository root, install the existing project dependencies and start the API:

```powershell
npm install
npm run api:dev
```

The API uses the project-root `.env` configuration. Configure a valid `DATABASE_URL` and a `JWT_ACCESS_SECRET` of at least 32 characters before using authenticated endpoints. The documentation endpoints themselves are public and can be opened without a database-backed login:

- Swagger UI: `http://127.0.0.1:4000/api/docs`
- OpenAPI JSON: `http://127.0.0.1:4000/api/openapi.json`

### FastAPI analytics service

From the repository root:

```powershell
cd backend\python
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
uvicorn worksphere_analytics.main:app --reload --host 127.0.0.1 --port 8000
```

Configure `ANALYTICS_SERVICE_TOKEN` in the repository-root `.env` (or `WORKSPHERE_SERVICE_TOKEN` for the analytics service) with at least 32 characters. The Express API and FastAPI service must use the same token. Open:

- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`
- OpenAPI JSON: `http://127.0.0.1:8000/openapi.json`

## 3. Authentication contracts

### Express

- Registration and login return a short-lived JWT in the JSON `accessToken` field and set the `worksphere_refresh` refresh token as an HttpOnly cookie.
- Authenticated routes use `Authorization: Bearer <access-token>`.
- Refresh and logout use the HttpOnly `worksphere_refresh` cookie. Refresh rotates the cookie; logout clears it.
- Workspace-scoped routes re-check organization membership. Role-specific operations are documented on the relevant endpoints.
- The public inbound webhook endpoint uses the `x-worksphere-signature` header. It is a lowercase hexadecimal HMAC-SHA256 digest over the exact raw request bytes.

The Swagger security schemes are `BearerAuth`, `RefreshCookie` and `WebhookSignature`.

### FastAPI

Analytics and report operations require `X-Service-Token`. This is a backend-to-backend credential, not an end-user token. It must remain in server-side environment configuration and must never be sent to browser JavaScript. The OpenAPI schema represents this header as an API-key security scheme so Swagger UI can authorize service requests.

The health and readiness endpoints are public. Readiness checks that report storage is writable and service authentication is configured.

## 4. Request and response examples

Swagger UI contains example request and response bodies for registration, login, project/task creation, workflow creation, webhook receipt, analytics calculation and report generation. FastAPI's `AnalyticsRequest` Pydantic schema includes a representative task snapshot example.

Example Express validation failure:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request body did not pass validation.",
    "requestId": "req_01JABC123",
    "details": [
      {
        "path": "email",
        "message": "Invalid email address",
        "code": "invalid_format"
      }
    ]
  }
}
```

Express uses HTTP 400 for Zod body validation failures and malformed JSON. Requests above the 1 MiB JSON parser limit return a safe HTTP 413 (`PAYLOAD_TOO_LARGE`) response. Semantic/domain constraints can return HTTP 422. Errors use a stable code/message/requestId envelope; unexpected errors are logged server-side and return a generic message without stack traces or credentials. Task updates and board moves require the current task version in the `If-Match` header. Missing or invalid versions return HTTP 428 (`VERSION_REQUIRED`); stale versions return HTTP 409 (`TASK_VERSION_CONFLICT`) and include the latest task in `current`.

FastAPI uses Pydantic request validation and returns HTTP 422 with FastAPI's `detail` validation entries. Missing or invalid service credentials return HTTP 401; unavailable configuration/storage returns HTTP 503; an upload above the configured limit returns HTTP 413.

## 5. Pagination

Express project and task listing routes use page-based pagination and return:

```json
{
  "items": [],
  "total": 0,
  "page": 1,
  "pageSize": 9
}
```

- Projects: `page` defaults to 1; `pageSize` defaults to 9 and is clamped to 1–100.
- Tasks: `page` defaults to 1; `pageSize` defaults to 500 and is clamped to 1–1000.
- Both endpoints document supported filters, sort fields and sort direction. Task update and move operations also document the required `If-Match` version header and the HTTP 428/409 concurrency responses.

The FastAPI analytics endpoints operate on a bounded task snapshot and do not expose page-based pagination. The report workflow is intended for larger CSV/JSONL exports.

## 6. Webhooks

`POST /api/v1/webhooks/events` requires `Content-Type: application/json` and `x-worksphere-signature`. The signature is computed over the exact bytes sent; parsing and re-serializing JSON before signing changes the digest. The request body is limited to 256 KiB.

Example Node.js signature calculation:

```javascript
import { createHmac } from 'node:crypto';

const body = Buffer.from(JSON.stringify({
  id: 'evt_12345',
  type: 'project.updated',
  data: { projectId: '00000000-0000-4000-8000-000000000020' },
}));

const signature = createHmac('sha256', process.env.INBOUND_WEBHOOK_SECRET)
  .update(body)
  .digest('hex');
```

Send `body` unchanged with the calculated signature. The provider header is optional and defaults to `external`. Repeated `(provider, eventId)` deliveries are acknowledged with `duplicate: true` rather than inserted again.

## 7. Rate limits and request-size limits

Neither Express nor FastAPI currently enforces an application-level request-per-minute or per-user rate quota. The OpenAPI documents make this explicit through `x-rate-limit-policy`; they do not invent a quota or claim that `429`, `Retry-After` or `X-RateLimit-*` headers are currently emitted. Apply gateway/edge rate limiting before opening either service to untrusted public traffic.

Request-size controls are separate from rate limiting:

| Service / request | Current limit |
|---|---:|
| Express JSON body | 1 MiB |
| Express inbound webhook body | 256 KiB |
| Express file upload | 25 MiB default; configurable up to 50 MiB with `MAX_UPLOAD_BYTES` |
| FastAPI report upload | 50 MiB default; configurable with `WORKSPHERE_MAX_UPLOAD_BYTES` |
| Express synchronous analytics snapshot | 10,000 tasks |

## 8. API versioning

Both services currently expose application endpoints under `/api/v1` and declare API version `1.0.0`. The OpenAPI documents explain that breaking contract changes should be introduced under a new URI prefix rather than silently changing the existing version. The `/openapi.json` documents remain discoverable outside the versioned business-route prefix.

## 9. Automated verification

Run Node API tests and compile checks from the repository root:

```powershell
npm run api:typecheck
npm run api:build
npm run api:test
```

Run FastAPI tests from the Python service directory with its virtual environment activated:

```powershell
pytest -q
```

The Node API test suite verifies that the OpenAPI JSON route is public, the Express spec contains the auth/project/webhook paths and security schemes, rate-limit and API-version metadata are explicit, task writes document the required `If-Match` header and HTTP 428 response, oversized JSON receives a safe HTTP 413, and Swagger UI returns HTML. FastAPI tests verify generated OpenAPI availability, the `X-Service-Token` security scheme, analytics request examples, version/rate-limit metadata and the interactive docs route. Existing API tests continue to exercise successful analytics, invalid input, unauthorized access, tenant-scope validation, report upload/download and upload-size failures.

## 10. Important design decisions and limitations

- Express OpenAPI is maintained as a separate typed source module to keep route registration and documentation concerns separate.
- FastAPI's OpenAPI is generated from route and Pydantic metadata so request schemas stay tied to runtime validation.
- Service credentials and webhook secrets are described by header name only; no real credential values belong in this document or source control.
- Rate quotas are intentionally described as not enforced in the current services. This documentation does not claim an unimplemented limiter.
- API examples use placeholder IDs and tokens; they are not production credentials or real tenant data.
## 11. Submission evidence

Save assessment evidence under `docs/assessments/evidence/assessment-13/` before committing. Recommended captures are:

1. `01-express-swagger-ui.png` — Express Swagger UI showing the documented endpoint groups.
2. `02-fastapi-swagger-ui.png` — FastAPI Swagger UI showing `X-Service-Token` authorization on analytics/report operations.
3. `03-node-api-tests.png` — successful `api:typecheck`, `api:build` and `api:test` output.
4. `04-fastapi-tests.png` — successful `pytest -q` output.

The interactive Swagger pages are the API exploration artifact for this assessment; a separate Postman collection is not required by the supplied checklist. Do not include real access tokens, refresh cookies, webhook secrets, service tokens or production data in screenshots.
