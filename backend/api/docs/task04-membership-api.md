# Task 04 membership API contract

All routes are prefixed with `/api/v1`.

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/organizations/:orgId/members` | Workspace member | List active members |
| GET | `/organizations/:orgId/members/invitations` | Owner / project manager | List invitations |
| POST | `/organizations/:orgId/members/invitations` | Owner / project manager | Create invitation; manager may invite team members only |
| DELETE | `/organizations/:orgId/members/invitations/:invitationId` | Owner / project manager | Revoke a pending invitation within role scope |
| PATCH | `/organizations/:orgId/members/:userId/role` | Owner | Change non-owner role |
| DELETE | `/organizations/:orgId/members/:userId` | Owner / project manager | Remove non-owner member within role scope |
| GET | `/invitations/preview?token=...` | Public, token-protected | Preview invited organization, email and role |
| POST | `/invitations/accept` | Public, token-protected | Accept invitation; creates account or verifies existing account password |
| POST | `/auth/select-workspace` | Authenticated user | Select an organization the user belongs to |

## Create invitation

Request:

```json
{
  "email": "teammate@example.com",
  "role": "team_member"
}
```

Response includes `invitation`, a one-time `acceptUrl`, and `delivery: "manual"`. The raw token is not stored in PostgreSQL.

## Accept invitation

Request:

```json
{
  "token": "the-single-use-token-from-the-invitation-link",
  "name": "Teammate Name",
  "password": "a-secure-password-123"
}
```

The email address is taken from the invitation record, not from the client request. For an existing account, the password must match the existing account hash.
