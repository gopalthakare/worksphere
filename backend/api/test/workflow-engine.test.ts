import assert from 'node:assert/strict';
import test from 'node:test';
import type { PoolClient } from 'pg';
import { enqueueWorkflowEvent, workflowActionSchema, workflowFailureState, workflowTriggerForTask, workflowTriggerSchema } from '../src/services/workflow-engine';

test('task creation maps to the task.created workflow trigger', () => {
  assert.equal(workflowTriggerForTask('task.created', 'todo'), 'task.created');
});

test('moving a task to done maps to task.completed', () => {
  assert.equal(workflowTriggerForTask('task.moved', 'done'), 'task.completed');
});

test('ordinary task updates do not enqueue workflow triggers', () => {
  assert.equal(workflowTriggerForTask('task.updated', 'in_progress'), null);
  assert.equal(workflowTriggerForTask('task.moved', 'in_progress'), null);
});

test('workflow trigger and action contracts reject unsupported values', () => {
  assert.equal(workflowTriggerSchema.safeParse('task.overdue').success, true);
  assert.equal(workflowTriggerSchema.safeParse('task.deleted').success, false);
  assert.equal(workflowActionSchema.safeParse('notify_owner').success, true);
  assert.equal(workflowActionSchema.safeParse('delete_project').success, false);
});


test('workflow event enqueue is tenant-scoped and deduplicated by entity revision', async () => {
  const calls: { sql: string; values?: unknown[] }[] = [];
  const fakeClient = {
    query: async (sql: string, values?: unknown[]) => {
      calls.push({ sql, values });
      return sql.startsWith('SELECT id FROM workflow_rules') ? { rows: [{ id: 'rule-1' }] } : { rows: [] };
    },
  } as unknown as PoolClient;

  await enqueueWorkflowEvent(fakeClient, 'org-1', 'task.completed', {
    taskId: 'task-1', taskKey: 'WS-1', taskTitle: 'Release notes', projectId: 'project-1', version: 4,
  });

  assert.equal(calls.length, 2);
  assert.match(calls[0]!.sql, /org_id=\$1 AND trigger_event=\$2/);
  assert.equal(calls[1]!.values?.[0], 'org-1');
  assert.equal(calls[1]!.values?.[1], 'rule-1');
  assert.equal(calls[1]!.values?.[3], 'task.completed:task-1:4');
});

test('workflow failures retry until the configured attempt limit', () => {
  assert.equal(workflowFailureState(1, 3), 'retry');
  assert.equal(workflowFailureState(2, 3), 'retry');
  assert.equal(workflowFailureState(3, 3), 'failed');
});
