import type { PoolClient } from 'pg';
import { z } from 'zod';
import { pool } from '../db/pool';

export const workflowTriggerSchema = z.enum(['task.created', 'task.completed', 'task.overdue', 'project.due_soon']);
export const workflowActionSchema = z.enum(['notify_owner', 'notify_assignee', 'flag_project']);
export type WorkflowTrigger = z.infer<typeof workflowTriggerSchema>;
export type WorkflowAction = z.infer<typeof workflowActionSchema>;

type WorkflowPayload = {
  taskId?: string;
  taskKey?: string;
  taskTitle?: string;
  projectId?: string;
  projectName?: string;
  assigneeId?: string | null;
  dueDate?: string | null;
  version?: number;
};

type QueueRow = {
  id: string;
  org_id: string;
  rule_id: string;
  trigger_event: WorkflowTrigger;
  payload: WorkflowPayload;
  actions: { type?: string };
  attempts: number;
  max_attempts: number;
};

export function workflowTriggerForTask(activityType: string, status: string): WorkflowTrigger | null {
  if (activityType === 'task.created') return 'task.created';
  if (activityType === 'task.moved' && status === 'done') return 'task.completed';
  return null;
}

export function workflowFailureState(attempts: number, maxAttempts: number): 'retry' | 'failed' {
  return attempts >= maxAttempts ? 'failed' : 'retry';
}

export async function enqueueWorkflowEvent(
  client: PoolClient,
  orgId: string,
  triggerEvent: WorkflowTrigger,
  payload: WorkflowPayload,
): Promise<void> {
  const rules = await client.query<{ id: string }>(
    'SELECT id FROM workflow_rules WHERE org_id=$1 AND trigger_event=$2 AND is_enabled=TRUE',
    [orgId, triggerEvent],
  );
  const entityId = payload.taskId ?? payload.projectId ?? 'workspace';
  const revision = payload.version ?? payload.dueDate ?? 'once';
  const eventKey = `${triggerEvent}:${entityId}:${revision}`;
  for (const rule of rules.rows) {
    await client.query(
      `INSERT INTO workflow_executions (org_id, rule_id, trigger_event, event_key, payload)
       VALUES ($1,$2,$3,$4,$5::jsonb) ON CONFLICT (org_id, rule_id, event_key) DO NOTHING`,
      [orgId, rule.id, triggerEvent, eventKey, JSON.stringify(payload)],
    );
  }
}

async function enqueueScheduledEvents(): Promise<void> {
  await pool.query(
    `INSERT INTO workflow_executions (org_id, rule_id, trigger_event, event_key, payload)
     SELECT t.org_id, wr.id, 'task.overdue',
       'task.overdue:' || t.id::text || ':' || t.due_date::text,
       jsonb_build_object('taskId', t.id, 'taskKey', t.task_key, 'taskTitle', t.title,
         'projectId', t.project_id, 'assigneeId', t.assignee_id, 'dueDate', t.due_date)
     FROM workflow_rules wr
     JOIN tasks t ON t.org_id=wr.org_id
     WHERE wr.is_enabled=TRUE AND wr.trigger_event='task.overdue'
       AND t.due_date < CURRENT_DATE AND t.status <> 'done'
     ON CONFLICT (org_id, rule_id, event_key) DO NOTHING`,
  );
  await pool.query(
    `INSERT INTO workflow_executions (org_id, rule_id, trigger_event, event_key, payload)
     SELECT p.org_id, wr.id, 'project.due_soon',
       'project.due_soon:' || p.id::text || ':' || p.due_date::text,
       jsonb_build_object('projectId', p.id, 'projectName', p.name, 'dueDate', p.due_date)
     FROM workflow_rules wr
     JOIN projects p ON p.org_id=wr.org_id
     WHERE wr.is_enabled=TRUE AND wr.trigger_event='project.due_soon'
       AND p.due_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 3
       AND p.status NOT IN ('completed', 'archived')
     ON CONFLICT (org_id, rule_id, event_key) DO NOTHING`,
  );
}

async function executeAction(row: QueueRow): Promise<void> {
  const action = workflowActionSchema.parse(row.actions?.type);
  const payload = row.payload ?? {};
  if (row.trigger_event === 'task.overdue' && payload.taskId) {
    const current = await pool.query<{ status: string; is_overdue: boolean }>(
      'SELECT status, (due_date < CURRENT_DATE) AS is_overdue FROM tasks WHERE id=$1 AND org_id=$2', [payload.taskId, row.org_id],
    );
    const task = current.rows[0];
    if (!task || task.status === 'done' || !task.is_overdue) return;
  }
  if (row.trigger_event === 'project.due_soon' && payload.projectId) {
    const current = await pool.query<{ status: string; due_soon: boolean }>(
      'SELECT status, (due_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 3) AS due_soon FROM projects WHERE id=$1 AND org_id=$2', [payload.projectId, row.org_id],
    );
    const project = current.rows[0];
    if (!project || ['completed', 'archived'].includes(project.status) || !project.due_soon) return;
  }
  let recipientId: string | null = null;
  let title = 'Workflow update';
  let body = '';
  let targetPath = '/dashboard';

  let project: { owner_id: string; name: string } | undefined;
  if (payload.projectId) {
    const result = await pool.query<{ owner_id: string; name: string }>(
      'SELECT owner_id, name FROM projects WHERE id=$1 AND org_id=$2',
      [payload.projectId, row.org_id],
    );
    project = result.rows[0];
  }

  if (action === 'notify_assignee') {
    recipientId = payload.assigneeId ?? null;
    title = 'Task reminder';
    body = `${payload.taskKey ?? 'A task'}${payload.taskTitle ? ` · ${payload.taskTitle}` : ''} needs your attention.`;
    targetPath = payload.taskId ? `/tasks?task=${payload.taskId}` : '/tasks';
  } else if (action === 'notify_owner') {
    recipientId = project?.owner_id ?? null;
    title = row.trigger_event === 'project.due_soon' ? 'Project deadline approaching' : 'Workflow update';
    body = payload.projectName
      ? `${payload.projectName} is approaching its due date.`
      : `${payload.taskKey ?? 'A task'}${payload.taskTitle ? ` · ${payload.taskTitle}` : ''} triggered a workflow rule.`;
    targetPath = payload.projectId ? `/projects/${payload.projectId}` : payload.taskId ? `/tasks?task=${payload.taskId}` : '/projects';
  } else {
    recipientId = project?.owner_id ?? null;
    title = 'Project flagged for review';
    body = `${payload.projectName ?? project?.name ?? 'A project'} was flagged by a workflow rule and needs review.`;
    targetPath = payload.projectId ? `/projects/${payload.projectId}` : '/projects';
  }

  if (!recipientId) return;
  await pool.query(
    `INSERT INTO notifications (org_id, user_id, title, body, target_path, dedupe_key)
     SELECT $1, m.user_id, $3, $4, $5, $6
     FROM memberships m WHERE m.org_id=$1 AND m.user_id=$2
     ON CONFLICT (org_id, user_id, dedupe_key) DO NOTHING`,
    [row.org_id, recipientId, title, body, targetPath, `workflow-execution:${row.id}:${recipientId}`],
  );
}

async function processOne(): Promise<boolean> {
  const client = await pool.connect();
  let row: QueueRow | undefined;
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE workflow_executions
       SET status='failed', completed_at=NOW(), last_error=COALESCE(last_error, 'Worker stopped before completing the maximum number of attempts.')
       WHERE status='running' AND started_at < NOW() - INTERVAL '5 minutes' AND attempts >= max_attempts`,
    );
    const result = await client.query<QueueRow>(
      `SELECT e.*, wr.actions
       FROM workflow_executions e
       JOIN workflow_rules wr ON wr.id=e.rule_id AND wr.org_id=e.org_id
       WHERE wr.is_enabled=TRUE AND (
         (e.status IN ('queued','retry') AND e.run_after <= NOW()) OR
         (e.status='running' AND e.started_at < NOW() - INTERVAL '5 minutes' AND e.attempts < e.max_attempts)
       )
       ORDER BY e.created_at
       LIMIT 1
       FOR UPDATE OF e SKIP LOCKED`,
    );
    row = result.rows[0];
    if (!row) {
      await client.query('COMMIT');
      return false;
    }
    await client.query(
      `UPDATE workflow_executions SET status='running', attempts=attempts+1, started_at=NOW(), last_error=NULL WHERE id=$1`,
      [row.id],
    );
    row.attempts += 1;
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (!row) return false;
  try {
    await executeAction(row);
    await pool.query(
      `UPDATE workflow_executions SET status='succeeded', completed_at=NOW(), last_error=NULL WHERE id=$1`,
      [row.id],
    );
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 1000) : 'Workflow action failed.';
    const failureState = workflowFailureState(row.attempts, row.max_attempts);
    await pool.query(
      `UPDATE workflow_executions
       SET status=$2, run_after=NOW() + INTERVAL '15 seconds', last_error=$3,
           completed_at=CASE WHEN $2='failed' THEN NOW() ELSE NULL END
       WHERE id=$1`,
      [row.id, failureState, message],
    );
  }
  return true;
}

export async function processWorkflowQueueBatch(limit = 20): Promise<number> {
  let processed = 0;
  while (processed < limit && await processOne()) processed += 1;
  return processed;
}

export function startWorkflowWorker(): () => void {
  let running = false;
  let lastScheduleScan = 0;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    void (async () => {
      if (Date.now() - lastScheduleScan >= 60_000) {
        lastScheduleScan = Date.now();
        await enqueueScheduledEvents();
      }
      await processWorkflowQueueBatch();
    })().catch((error: unknown) => {
      console.error(JSON.stringify({ level: 'error', event: 'workflow_worker_failed', message: error instanceof Error ? error.message : 'Unknown worker error' }));
    }).finally(() => { running = false; });
  }, 2_000);
  timer.unref();
  return () => clearInterval(timer);
}
