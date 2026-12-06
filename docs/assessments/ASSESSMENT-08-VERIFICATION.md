# Assessment 08 verification record

Automated checks added in this delivery:

- `backend/api/test/webhook-signature.test.ts`: valid signature, tampered body, missing/malformed signature, wrong signature and secret mismatch.
- Existing API tests remain in the `npm run api:test` script.

Run from the repository root after installing dependencies and applying migrations 001–005:

```bash
npm ci
npm run api:typecheck
npm run api:test
npm run typecheck
npm run build
```

Then perform the provider-backed demo checklist in `ASSESSMENT-08-INTEGRATIONS.md`. The packaging environment did not have the repository's npm dependencies installed, and the dependency installation attempt timed out; therefore no passing Jest/Node/TypeScript/build result is claimed in this verification record. Capture the actual local test output and add it to the submission after running the commands.
