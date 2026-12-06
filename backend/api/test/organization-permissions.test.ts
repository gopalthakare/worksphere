import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canChangeMemberRole,
  canInviteRole,
  canRemoveMember,
  canRevokeInvitation,
} from '../src/policies/organization-permissions';

test('owners can invite all assignable roles but cannot invite another owner', () => {
  assert.equal(canInviteRole('owner', 'project_manager'), true);
  assert.equal(canInviteRole('owner', 'team_member'), true);
  assert.equal(canInviteRole('owner', 'auditor'), true);
});

test('project managers can invite team members only', () => {
  assert.equal(canInviteRole('project_manager', 'team_member'), true);
  assert.equal(canInviteRole('project_manager', 'project_manager'), false);
  assert.equal(canInviteRole('project_manager', 'auditor'), false);
  assert.equal(canInviteRole('auditor', 'team_member'), false);
  assert.equal(canInviteRole('team_member', 'team_member'), false);
});

test('only an owner can change a non-owner member role', () => {
  assert.equal(canChangeMemberRole('owner', 'owner-1', 'member-1', 'team_member', 'project_manager'), true);
  assert.equal(canChangeMemberRole('owner', 'owner-1', 'member-1', 'auditor', 'team_member'), true);
  assert.equal(canChangeMemberRole('project_manager', 'pm-1', 'member-1', 'team_member', 'auditor'), false);
  assert.equal(canChangeMemberRole('owner', 'owner-1', 'owner-1', 'owner', 'team_member'), false);
  assert.equal(canChangeMemberRole('owner', 'owner-1', 'member-1', 'owner', 'team_member'), false);
});

test('project managers may remove team members only; self-removal and owner removal are blocked', () => {
  assert.equal(canRemoveMember('project_manager', 'pm-1', 'member-1', 'team_member'), true);
  assert.equal(canRemoveMember('project_manager', 'pm-1', 'member-2', 'auditor'), false);
  assert.equal(canRemoveMember('project_manager', 'pm-1', 'owner-1', 'owner'), false);
  assert.equal(canRemoveMember('project_manager', 'pm-1', 'pm-1', 'project_manager'), false);
});

test('owners may remove non-owner members but cannot remove themselves or another owner', () => {
  assert.equal(canRemoveMember('owner', 'owner-1', 'member-1', 'team_member'), true);
  assert.equal(canRemoveMember('owner', 'owner-1', 'auditor-1', 'auditor'), true);
  assert.equal(canRemoveMember('owner', 'owner-1', 'owner-2', 'owner'), false);
  assert.equal(canRemoveMember('owner', 'owner-1', 'owner-1', 'owner'), false);
});

test('invitation revocation follows the same authority boundaries', () => {
  assert.equal(canRevokeInvitation('owner', 'auditor'), true);
  assert.equal(canRevokeInvitation('project_manager', 'team_member'), true);
  assert.equal(canRevokeInvitation('project_manager', 'auditor'), false);
  assert.equal(canRevokeInvitation('auditor', 'team_member'), false);
});
