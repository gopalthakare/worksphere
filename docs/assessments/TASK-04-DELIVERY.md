# WorkSphere Task 04 delivery

## Scope
Organization membership management, invitation lifecycle, workspace switching, and server-side role-based access control.

## Included
- PostgreSQL migration `003_membership_invitations_rbac.sql`.
- Membership metadata and invitation acceptance/revocation metadata.
- Duplicate pending-invitation protection per organization and email.
- Owner/project-manager invitation rules.
- Owner-only role changes for non-owner members.
- Role-scoped member removal, with active-project ownership protection.
- Single-use invitation tokens stored as SHA-256 hashes.
- Invitation preview and acceptance endpoints.
- Existing-account password verification during invitation acceptance.
- Workspace switching with membership verification and refresh-token rotation.
- Team UI for invitations, copying links, role changes, revocation and removal.
- Activity/audit records for membership changes.
- API contract and SQL verification scripts.

## Authorization rules
- Owners may invite project managers, team members and auditors.
- Project managers may invite team members only.
- Only owners can change another non-owner member's role.
- Owners may remove non-owner members; project managers may remove team members only.
- Users cannot remove themselves through this endpoint, and owner memberships cannot be removed.
- Removing a member is blocked while they own a non-archived project. Reassign project ownership first.

## Invitation behavior
- Invitation lifetime: 7 days.
- Tokens are cryptographically random; only SHA-256 hashes are stored.
- The API returns a one-time invitation URL for manual sharing. Email/SMTP delivery is not configured.
- A new invited email can create an account during acceptance.
- An email already associated with a WorkSphere account must use its existing password.

## Database update
Apply migration 003 after migrations 001 and 002. It adds columns, an index and a trigger; it does not add a table. The expected table count remains 18.

In pgAdmin, select the `worksphere` database, open Query Tool, open `backend/database/migrations/003_membership_invitations_rbac.sql`, and execute the full file. Then run `backend/database/docs/verify_task04.sql`.

## Local checks
From the project root:

```powershell
npm ci
npm run api:typecheck
npm run api:test
npm run api:build
npm run typecheck
npm run build
```

Run the API and frontend in separate terminals:

```powershell
npm run api:dev
npm run dev
```

Then test as an owner: create an invitation, copy the link, accept it in a private browser session, verify the new member, change their role, and test the role boundaries using the invited account. Also test invitation revocation and workspace switching.

## Verification honesty
- Static source check performed in this delivery environment: 130 TypeScript/TSX files parsed with 0 syntax errors and 0 missing relative imports.
- Direct smoke checks of the organization permission policy: 9 scenario groups passed.
- The complete npm TypeScript checks, node test runner and production builds could not be run here because dependencies are not installed and the npm registry was unavailable in the environment.
- Migration 003 has not been run against the user's local PostgreSQL in this environment. Apply it locally and run the verification SQL before marking Task 04 runtime-verified.

## Not included
SMTP/email delivery, ownership transfer, and a complete platform-administrator control plane are not implemented in this milestone.
