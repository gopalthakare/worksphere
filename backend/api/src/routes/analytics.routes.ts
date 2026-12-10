import { Router, type Response } from 'express';
import { env } from '../config/env';
import { pool } from '../db/pool';
import { authenticate, requireOrgMembership, type DbOrgRole } from '../middleware/authenticate';
import { ApiError } from '../middleware/api-error';
import { assertProjectAccess, projectVisibilitySql } from '../middleware/access';

export const analyticsRouter = Router({ mergeParams: true });
analyticsRouter.use(authenticate, requireOrgMembership);

const MAX_ANALYTICS_TASKS = 10_000;
type AnalyticsKind = 'summary' | 'project-health' | 'workload' | 'cycle-time' | 'delivery';

function analyticsTaskQuery(orgId: string, memberRole: DbOrgRole, userId: string, projectId?: string) {
  const values: unknown[] = [orgId];
  const where = ['t.org_id = $1'];
  const visibility = projectVisibilitySql(memberRole, '$2');

  if (visibility) {
    values.push(userId);
    where.push(visibility);
  }

  if (projectId) {
    values.push(projectId);
    where.push(`t.project_id = $${values.length}`);
  }

  return {
    sql: `SELECT t.id::text AS task_id, t.org_id::text AS org_id, t.project_id::text AS project_id,
                 t.title, t.status, t.priority, t.assignee_id::text AS assignee_id,
                 t.due_date::text AS due_date, t.created_at, t.completed_at
            FROM tasks t JOIN projects p ON p.id = t.project_id AND p.org_id = t.org_id
           WHERE ${where.join(' AND ')}
           ORDER BY t.created_at DESC LIMIT ${MAX_ANALYTICS_TASKS + 1}`,
    values,
  };
}

async function callAnalyticsService(kind: AnalyticsKind, payload: Record<string, unknown>): Promise<unknown> {
  const serviceUrl = env.ANALYTICS_SERVICE_URL;
  const serviceToken = env.ANALYTICS_SERVICE_TOKEN;

  if (!serviceUrl || !serviceToken) {
    throw new ApiError(503, 'ANALYTICS_NOT_CONFIGURED', 'The analytics service credentials are not configured.');
  }

  let response: globalThis.Response;

  try {
    // ANALYTICS_SERVICE_URL must include the FastAPI /api/v1 prefix.
    response = await fetch(`${serviceUrl.replace(/\/+$/, '')}/analytics/${kind}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-service-token': serviceToken,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ApiError(503, 'ANALYTICS_UNAVAILABLE', 'The analytics service is temporarily unavailable.');
  }

  if (!response.ok) {
    // Do not forward internal service details or credentials to browser clients.
    throw new ApiError(
      response.status === 422 ? 422 : 503,
      response.status === 422 ? 'ANALYTICS_INPUT_REJECTED' : 'ANALYTICS_UNAVAILABLE',
      response.status === 422
        ? 'The analytics service rejected the task data.'
        : 'The analytics service could not complete this request.',
    );
  }

  return response.json();
}

async function loadAnalyticsTasks(orgId: string, role: DbOrgRole, userId: string, projectId?: string) {
  const query = analyticsTaskQuery(orgId, role, userId, projectId);
  const result = await pool.query(query.sql, query.values);

  if (result.rows.length > MAX_ANALYTICS_TASKS) {
    throw new ApiError(
      413,
      'ANALYTICS_DATASET_TOO_LARGE',
      `This analytics request exceeds ${MAX_ANALYTICS_TASKS} tasks. Use the streaming export report workflow for larger datasets.`,
    );
  }

  return result.rows;
}

function requestContext(res: Response) {
  return {
    orgId: String(res.locals.orgId),
    userId: (res.locals.auth as { userId: string }).userId,
    role: res.locals.orgRole as DbOrgRole,
  };
}

analyticsRouter.get('/summary', async (_req, res) => {
  const context = requestContext(res);
  const tasks = await loadAnalyticsTasks(context.orgId, context.role, context.userId);

  const metrics = await callAnalyticsService('summary', {
    org_id: context.orgId,
    tasks,
  }) as {
    completion_rate: number;
    overdue_tasks: number;
    average_cycle_time_days: number | null;
    median_cycle_time_days: number | null;
    total_tasks: number;
    completed_tasks: number;
  };

  res.json({
    completionRate: metrics.completion_rate,
    overdue: metrics.overdue_tasks,
    cycleTimeDays: metrics.average_cycle_time_days,
    medianCycleTimeDays: metrics.median_cycle_time_days,
    totalTasks: metrics.total_tasks,
    completedTasks: metrics.completed_tasks,
  });
});

analyticsRouter.get('/projects/:projectId/health', async (req, res) => {
  const context = requestContext(res);
  const projectId = String(req.params.projectId);

  await assertProjectAccess(context.orgId, context.userId, context.role, projectId);
  const tasks = await loadAnalyticsTasks(context.orgId, context.role, context.userId, projectId);

  res.json(await callAnalyticsService('project-health', {
    org_id: context.orgId,
    project_id: projectId,
    tasks,
  }));
});

for (const kind of ['workload', 'cycle-time', 'delivery'] as const) {
  analyticsRouter.get(`/${kind}`, async (_req, res) => {
    const context = requestContext(res);
    const tasks = await loadAnalyticsTasks(context.orgId, context.role, context.userId);

    res.json(await callAnalyticsService(kind, {
      org_id: context.orgId,
      tasks,
    }));
  });
}
