# Task 04 TypeScript fixes

This update addresses the three TypeScript compiler issues reported while merging Task 04 into the Task 03 working project.

## Fixes

1. `backend/api/src/auth/password.ts`
   - Replaced `promisify(scrypt)` with a small typed Promise wrapper around Node's callback API.
   - This preserves the scrypt cost parameters and `maxmem` option while matching the Node type definitions.
2. `backend/api/src/policies/organization-permissions.ts`
   - Removed the impossible `nextRole !== 'owner'` comparison. `AssignableOrgRole` already excludes `owner` at the type level, and the route schema also disallows owner assignment.
3. `backend/api/src/routes/team.routes.ts`
   - Normalized the route parameter to a string once (`targetUserId`) and reused it in SQL parameters, permission checks and response serialization.

## Preserved changes

- `Router({ mergeParams: true })` remains in `team.routes.ts`.
- Centralized error handling remains clean; no temporary diagnostic logging was added.
- Task 03 frontend, API, database migrations and Task 04 membership/RBAC work are retained.
- No package dependencies or lockfile changes are required.

## Verification status

The user's reported run already showed 20/20 API tests passing. These edits address the three TypeScript diagnostics from that run. The updated ZIP was checked for archive integrity and source consistency here, but a fresh full TypeScript/build/test run still needs to be performed in the user's Windows environment.
