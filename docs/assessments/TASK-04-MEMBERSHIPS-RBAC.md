# Task 04 — Organization memberships, invitations and RBAC

## Delivered in this milestone

### Backend API
- List organization memberships for authenticated workspace members.
- Create invitations with single-use cryptographically random tokens; only SHA-256 token hashes are stored.
- List invitation records and expiry states for workspace owners and project managers.
- Revoke pending invitations according to the actor's role.
- Accept an invitation and create an account if one does not already exist; existing invited users must prove account ownership with their password.
- Change non-owner member roles (workspace owner only).
- Remove non-owner members; project managers may remove team members only.
- Revoke refresh sessions for a member removed from a workspace.
- Block removal while the member owns an active project; clear their task assignments and increment task versions before removal.
- Add activity and audit records for invite, accept, revoke, role change and member removal actions.
- Switch a signed-in user to another organization they belong to, rotating the refresh cookie for the selected workspace.

### Authorization matrix

| Action | Owner | Project manager | Team member | Auditor |
|---|---:|---:|---:|---:|
| View member directory | Yes | Yes | Yes | Yes |
| Create invitation for project manager/team member/auditor | Yes | No | No | No |
| Create invitation for team member | Yes | Yes | No | No |
| List/revoke invitations | Yes | Team-member invitations only | No | No |
| Change another member's role | Yes | No | No | No |
| Remove non-owner member | Yes | Team members only | No | No |
| Remove an owner or self | No | No | No | No |

Ownership transfer is intentionally not implemented in this milestone. Owner roles cannot be assigned or changed through ordinary member administration.

### Frontend
- Team page now contains an invite form, role selection, single-use invitation link with copy action, invitation list, role management and member removal controls.
- Project managers are restricted in the UI to inviting/removing team members; API authorization remains authoritative.
- Invitation acceptance supports first-time account creation and existing-account verification.
- Workspace switcher calls the API in connected mode and updates the refresh session, so a page reload keeps the selected organization.

## Important integration notes

- Invitation links are returned to the caller and must be shared manually. SMTP/email delivery is not configured.
- Tokens are single-use and expire after seven days.
- An invited email that already has a WorkSphere account must use that account's existing password on the acceptance page.
- Role changes take effect on subsequent API requests because membership role is loaded from PostgreSQL for each organization-scoped request.
- Removing a membership cascades its project membership rows, clears task assignments (with version increments), and revokes refresh tokens for that user/workspace. Removal is blocked if the user still owns a non-archived project. The user account itself is retained.
- The UI's mock role switcher remains demo-only. Real authorization comes from the database membership, not the client-side role selector.

## Database migration

Apply `backend/database/migrations/003_membership_invitations_rbac.sql` after migrations 001 and 002. It adds membership update metadata, invitation accept/revoke metadata, a partial unique index to prevent duplicate pending invitations per organization/email, and an updated-at trigger. It does not add tables, so the database should still contain 18 tables. Use `backend/database/docs/verify_task04.sql` in pgAdmin to verify the new columns, index and trigger.

## Local verification checklist

1. Apply migration 003 using pgAdmin Query Tool.
2. Run `npm install` only if dependencies changed; this milestone does not add runtime dependencies.
3. Run `npm run api:typecheck`.
4. Run `npm run api:test`.
5. Run `npm run typecheck` and `npm run build` for the Next.js frontend.
6. Start the API and frontend in separate terminals.
7. Log in as the workspace owner and open Team.
8. Invite a new email as Team Member; copy the generated URL and open it in a private browser session.
9. Accept the invite with a new name and password; confirm the new member appears in Team.
10. Log in as the invited member and verify that they cannot create invitations or change roles.
11. As owner, promote a non-owner to Project Manager; sign in as that user and verify they can invite Team Members but cannot invite Auditors or change roles.
12. As owner, demote/remove that manager and verify the API denies further manager-only actions.
13. Invite an existing account email and verify acceptance requires its current password.
14. Revoke a pending invitation and verify its link can no longer be accepted.
15. Switch between two workspaces, refresh the browser, and verify the selected workspace remains active.

## Verification statement

This delivery is source-code complete for the described scope, but it has not been executed against the user's Windows PostgreSQL instance in this environment. The checklist above is required before marking Task 04 runtime-verified. No email delivery, ownership transfer or full platform-admin control plane is claimed as complete.
