import assert from 'node:assert/strict';
import test from 'node:test';
import { projectVisibilitySql, taskVisibilitySql } from '../src/middleware/access';

test('owners and auditors can read all projects and tasks in their organization', () => {
  assert.equal(projectVisibilitySql('owner', '$2'), null);
  assert.equal(projectVisibilitySql('auditor', '$2'), null);
  assert.equal(taskVisibilitySql('owner', '$2'), null);
  assert.equal(taskVisibilitySql('auditor', '$2'), null);
});

test('project managers are limited to projects they own or are assigned to', () => {
  const sql = projectVisibilitySql('project_manager', '$2');
  assert.ok(sql);
  assert.match(sql, /p\.owner_id = \$2/);
  assert.match(sql, /project_members/);
});

test('team members are limited to explicit project membership', () => {
  const sql = projectVisibilitySql('team_member', '$2');
  assert.ok(sql);
  assert.doesNotMatch(sql, /owner_id/);
  assert.match(sql, /project_members/);
  assert.equal(taskVisibilitySql('team_member', '$2'), sql);
});
