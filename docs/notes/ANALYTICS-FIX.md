# Analytics frontend/service contract fix

## What was wrong
The Analytics page called `analyticsService.workload`, `cycleTime`, `delivery`, and `projectHealth`, but the frontend service only implemented `summary`. The page also imported response types that were not exported. This caused the runtime error `analyticsService.workload is not a function`.

## Changes
- Added typed frontend service methods for workload, cycle time, delivery, and per-project health.
- Added the corresponding Express endpoint paths to the central endpoint map.
- Extended the Express summary response with median cycle time, total tasks, and completed tasks expected by the Analytics UI.
- Kept all browser requests going through authenticated Express routes; FastAPI credentials remain server-side.

## Apply
Replace the corresponding files in your current project with the files in this archive, or extract this archive over a backup copy of your project:
- `src/services/analytics.service.ts`
- `src/services/api/endpoints.ts`
- `backend/api/src/routes/analytics.routes.ts`

Then run from the project root:

```powershell
npm run api:typecheck
npm run typecheck
npm run api:dev
```

Restart the Next.js dev server as well (`npm run dev`) and refresh `/analytics`.

If the page then reports an API/analytics-service error instead of a JavaScript `is not a function` error, inspect the Express terminal. That would be a separate FastAPI configuration/data issue rather than the missing frontend methods.
