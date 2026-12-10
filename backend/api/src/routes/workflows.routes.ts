import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool';
import { authenticate, requireOrgMembership, requireOrgRole } from '../middleware/authenticate';
import { ApiError } from '../middleware/api-error';
import { validateBody } from '../middleware/validate-body';
import { workflowActionSchema, workflowTriggerSchema } from '../services/workflow-engine';

export const workflowsRouter = Router({ mergeParams: true });
workflowsRouter.use(authenticate, requireOrgMembership);
const createSchema = z.object({ name: z.string().trim().min(1).max(120), triggerEvent: workflowTriggerSchema, action: workflowActionSchema }).refine((value) => !(value.triggerEvent === 'project.due_soon' && value.action === 'notify_assignee'), { message: 'Project deadline rules cannot notify a task assignee.', path: ['action'] });
const patchSchema = z.object({ name: z.string().trim().min(1).max(120).optional(), enabled: z.boolean().optional() }).refine((value) => value.name !== undefined || value.enabled !== undefined);

function workflowNameConflict(error: unknown): never {
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
    throw new ApiError(409, 'WORKFLOW_NAME_EXISTS', 'An automation with this name already exists in this workspace.');
  }
  throw error;
}

const ruleSelect = `SELECT wr.id, wr.name, wr.trigger_event, wr.actions, wr.is_enabled, wr.created_at, wr.updated_at,
  latest.id AS latest_run_id, latest.status AS latest_run_status, latest.attempts AS latest_run_attempts,
  latest.last_error AS latest_run_error, latest.created_at AS latest_run_created_at, latest.completed_at AS latest_run_completed_at
  FROM workflow_rules wr
  LEFT JOIN LATERAL (
    SELECT id, status, attempts, last_error, created_at, completed_at
    FROM workflow_executions WHERE rule_id=wr.id AND org_id=wr.org_id
    ORDER BY created_at DESC LIMIT 1
  ) latest ON TRUE`;

function toRule(row: Record<string, unknown>) {
  return {
    id: row.id,
    name: row.name,
    triggerEvent: row.trigger_event,
    action: (row.actions as { type?: string } | null)?.type ?? 'notify_owner',
    enabled: Boolean(row.is_enabled),
    createdAt: new Date(row.created_at as string).toISOString(),
    updatedAt: new Date(row.updated_at as string).toISOString(),
    latestRun: row.latest_run_id ? {
      id: row.latest_run_id,
      status: row.latest_run_status,
      attempts: Number(row.latest_run_attempts ?? 0),
      error: row.latest_run_error ?? null,
      createdAt: new Date(row.latest_run_created_at as string).toISOString(),
      completedAt: row.latest_run_completed_at ? new Date(row.latest_run_completed_at as string).toISOString() : null,
    } : null,
  };
}

workflowsRouter.get('/', requireOrgRole('owner', 'project_manager'), async (req, res) => {
  const rows = await pool.query(`${ruleSelect} WHERE wr.org_id=$1 ORDER BY wr.created_at DESC`, [res.locals.orgId]);
  res.json(rows.rows.map(toRule));
});

workflowsRouter.post('/', requireOrgRole('owner', 'project_manager'), validateBody(createSchema), async (req, res) => {
  const input = req.body as z.infer<typeof createSchema>;
  const auth = res.locals.auth as { userId: string };
  const result = await pool.query(
    `INSERT INTO workflow_rules (org_id, name, trigger_event, conditions, actions, is_enabled, created_by)
     VALUES ($1,$2,$3,'{}'::jsonb,$4::jsonb,TRUE,$5)
     RETURNING id, name, trigger_event, actions, is_enabled, created_at, updated_at`,
    [res.locals.orgId, input.name, input.triggerEvent, JSON.stringify({ type: input.action }), auth.userId],
  ).catch(workflowNameConflict);
  res.status(201).json(toRule(result.rows[0]));
});

workflowsRouter.get('/:ruleId/runs', requireOrgRole('owner', 'project_manager'), async (req, res) => {
  const rule = await pool.query('SELECT id FROM workflow_rules WHERE id=$1 AND org_id=$2', [req.params.ruleId, res.locals.orgId]);
  if (!rule.rowCount) throw new ApiError(404, 'WORKFLOW_NOT_FOUND', 'Workflow rule not found.');
  const rows = await pool.query(
    `SELECT id, trigger_event, status, attempts, max_attempts, last_error, created_at, started_at, completed_at
     FROM workflow_executions WHERE rule_id=$1 AND org_id=$2 ORDER BY created_at DESC LIMIT 30`,
    [req.params.ruleId, res.locals.orgId],
  );
  res.json(rows.rows.map((row) => ({ id: row.id, triggerEvent: row.trigger_event, status: row.status, attempts: row.attempts, maxAttempts: row.max_attempts, error: row.last_error, createdAt: new Date(row.created_at).toISOString(), startedAt: row.started_at ? new Date(row.started_at).toISOString() : null, completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null })));
});

workflowsRouter.patch('/:ruleId', requireOrgRole('owner', 'project_manager'), validateBody(patchSchema), async (req, res) => {
  const input = req.body as z.infer<typeof patchSchema>;
  const result = await pool.query(
    `UPDATE workflow_rules SET name=COALESCE($3,name), is_enabled=COALESCE($4,is_enabled)
     WHERE id=$1 AND org_id=$2 RETURNING id`,
    [req.params.ruleId, res.locals.orgId, input.name ?? null, input.enabled ?? null],
  ).catch(workflowNameConflict);
  if (!result.rowCount) throw new ApiError(404, 'WORKFLOW_NOT_FOUND', 'Workflow rule not found.');
  if (input.enabled === false) {
    await pool.query("UPDATE workflow_executions SET status='cancelled', completed_at=NOW() WHERE rule_id=$1 AND org_id=$2 AND status IN ('queued','retry')", [req.params.ruleId, res.locals.orgId]);
  }
  const row = await pool.query(`${ruleSelect} WHERE wr.id=$1 AND wr.org_id=$2`, [req.params.ruleId, res.locals.orgId]);
  res.json(toRule(row.rows[0]!));
});

workflowsRouter.delete('/:ruleId', requireOrgRole('owner', 'project_manager'), async (req, res) => {
  const result = await pool.query('DELETE FROM workflow_rules WHERE id=$1 AND org_id=$2 RETURNING id', [req.params.ruleId, res.locals.orgId]);
  if (!result.rowCount) throw new ApiError(404, 'WORKFLOW_NOT_FOUND', 'Workflow rule not found.');
  res.status(204).send();
});
