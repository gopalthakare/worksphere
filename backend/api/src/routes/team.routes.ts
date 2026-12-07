import { Router, type Response } from 'express';
import { z } from 'zod';
import { createHash, randomBytes } from 'node:crypto';
import { pool } from '../db/pool';
import { withTransaction } from '../db/transaction';
import { authenticate, requireOrgMembership, requireOrgRole, type DbOrgRole } from '../middleware/authenticate';
import { ApiError } from '../middleware/api-error';
import { validateBody } from '../middleware/validate-body';
import { hueFor, titleFor, roleToUi } from './serializers';
import { env } from '../config/env';
import { invitationEmail, sendEmail } from '../integrations/email';
import { canChangeMemberRole, canInviteRole, canRemoveMember, canRevokeInvitation, type AssignableOrgRole } from '../policies/organization-permissions';

export const teamRouter = Router({ mergeParams: true });
teamRouter.use(authenticate, requireOrgMembership);

const inviteSchema = z.object({
  email: z.string().trim().email().max(320),
  role: z.enum(['project_manager', 'team_member', 'auditor']).default('team_member'),
});
const updateRoleSchema = z.object({ role: z.enum(['project_manager', 'team_member', 'auditor']) });

function actor(res: Response): { userId: string; email: string } {
  return res.locals.auth as { userId: string; email: string };
}
function orgId(res: Response): string { return String(res.locals.orgId); }
function role(res: Response): DbOrgRole { return res.locals.orgRole as DbOrgRole; }
function roleToTitle(roleValue: DbOrgRole): string { return titleFor(roleValue); }

teamRouter.get('/', async (_req, res) => {
  const org = orgId(res);
  const result = await pool.query(
    `SELECT u.id, u.email, p.display_name, m.role,
      (SELECT count(*) FROM tasks t WHERE t.org_id = m.org_id AND t.assignee_id = u.id AND t.status <> 'done')::int AS open_tasks,
      (SELECT count(*) FROM project_members pm WHERE pm.org_id = m.org_id AND pm.user_id = u.id)::int AS projects
     FROM memberships m JOIN users u ON u.id = m.user_id JOIN profiles p ON p.user_id = u.id
     WHERE m.org_id = $1 AND u.is_active = TRUE ORDER BY p.display_name`, [org],
  );
  res.json(result.rows.map((row) => ({
    id: row.id, email: row.email, name: row.display_name, role: roleToUi(row.role),
    title: roleToTitle(row.role), hue: hueFor(row.id), openTasks: row.open_tasks, projects: row.projects,
  })));
});

teamRouter.get('/invitations', requireOrgRole('owner', 'project_manager'), async (_req, res) => {
  const org = orgId(res);
  await pool.query("UPDATE invitations SET status='expired' WHERE org_id=$1 AND status='pending' AND expires_at <= NOW()", [org]);
  const result = await pool.query(
    `SELECT i.id, i.email, i.role, i.status, i.expires_at, i.created_at, p.display_name AS invited_by_name
       FROM invitations i LEFT JOIN profiles p ON p.user_id=i.invited_by
      WHERE i.org_id=$1 ORDER BY i.created_at DESC LIMIT 100`, [org],
  );
  res.json(result.rows.map((row) => ({
    id: row.id, email: row.email, role: row.role, status: row.status,
    expiresAt: new Date(row.expires_at).toISOString(), createdAt: new Date(row.created_at).toISOString(),
    invitedByName: row.invited_by_name ?? 'Workspace administrator',
  })));
});

teamRouter.post('/invitations', requireOrgRole('owner', 'project_manager'), validateBody(inviteSchema), async (req, res) => {
  const org = orgId(res); const auth = actor(res); const actorRole = role(res);
  const input = req.body as z.infer<typeof inviteSchema>;
  const email = input.email.toLowerCase();
  if (!canInviteRole(actorRole, input.role)) {
    throw new ApiError(403, 'INVITE_ROLE_FORBIDDEN', 'Project managers can invite team members only.');
  }

  const created = await withTransaction(async (client) => {
    await client.query("UPDATE invitations SET status='expired' WHERE org_id=$1 AND lower(email)=lower($2) AND status='pending' AND expires_at <= NOW()", [org, email]);
    const alreadyMember = await client.query(
      'SELECT 1 FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.org_id=$1 AND lower(u.email)=lower($2)', [org, email],
    );
    if (alreadyMember.rowCount) throw new ApiError(409, 'ALREADY_ORG_MEMBER', 'This person is already a member of the workspace.');

    const existing = await client.query('SELECT id FROM invitations WHERE org_id=$1 AND lower(email)=lower($2) AND status=\'pending\' AND expires_at>NOW()', [org, email]);
    if (existing.rowCount) throw new ApiError(409, 'INVITATION_ALREADY_PENDING', 'There is already a pending invitation for this email.');

    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 86_400_000);
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO invitations (org_id, email, role, token_hash, invited_by, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [org, email, input.role, tokenHash, auth.userId, expiresAt],
    );
    const invitationId = inserted.rows[0]!.id;
    const details = JSON.stringify({ message: `invited ${email} as ${input.role.replace('_', ' ')}`, email, role: input.role });
    await client.query(`INSERT INTO activity_events (org_id, actor_id, event_type, details) VALUES ($1,$2,'member.invited',$3::jsonb)`, [org, auth.userId, details]);
    await client.query(`INSERT INTO audit_logs (org_id,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'member.invited','invitation',$3,$4::jsonb)`, [org, auth.userId, invitationId, JSON.stringify({ email, role: input.role, expiresAt })]);
    return { id: invitationId, rawToken, expiresAt };
  });

  const base = env.APP_BASE_URL.replace(/\/$/, '');
  const acceptUrl = `${base}/accept-invitation?token=${created.rawToken}`;
  const orgResult = await pool.query<{ name: string }>('SELECT name FROM organizations WHERE id=$1', [org]);
  const emailContent = invitationEmail({ name: orgResult.rows[0]?.name ?? 'your WorkSphere workspace', email, role: input.role, url: acceptUrl, expiresAt: created.expiresAt });
  const delivery = await sendEmail({ to: email, ...emailContent });
  res.status(201).json({
    invitation: { id: created.id, email, role: input.role, status: 'pending', expiresAt: created.expiresAt.toISOString() },
    ...(delivery === 'sent' ? {} : { acceptUrl }),
    delivery,
  });
});

teamRouter.delete('/invitations/:invitationId', requireOrgRole('owner', 'project_manager'), async (req, res) => {
  const org = orgId(res); const auth = actor(res); const actorRole = role(res);
  const result = await withTransaction(async (client) => {
    const found = await client.query<{ id: string; email: string; role: AssignableOrgRole; status: string }>(
      'SELECT id,email,role,status FROM invitations WHERE id=$1 AND org_id=$2 FOR UPDATE', [req.params.invitationId, org],
    );
    const invitation = found.rows[0];
    if (!invitation) throw new ApiError(404, 'INVITATION_NOT_FOUND', 'Invitation not found in this workspace.');
    if (invitation.status !== 'pending') throw new ApiError(409, 'INVITATION_NOT_PENDING', 'Only pending invitations can be revoked.');
    if (!canRevokeInvitation(actorRole, invitation.role)) throw new ApiError(403, 'INVITATION_REVOKE_FORBIDDEN', 'You cannot revoke an invitation for this role.');
    await client.query("UPDATE invitations SET status='revoked', revoked_at=NOW(), revoked_by=$3 WHERE id=$1 AND org_id=$2", [invitation.id, org, auth.userId]);
    await client.query(`INSERT INTO activity_events (org_id,actor_id,event_type,details) VALUES ($1,$2,'member.invitation_revoked',$3::jsonb)`, [org, auth.userId, JSON.stringify({ message: `revoked invitation for ${invitation.email}`, email: invitation.email })]);
    await client.query(`INSERT INTO audit_logs (org_id,actor_id,action,entity_type,entity_id,before_state,after_state) VALUES ($1,$2,'invitation.revoked','invitation',$3,$4::jsonb,$5::jsonb)`, [org, auth.userId, invitation.id, JSON.stringify({ email: invitation.email, role: invitation.role, status: 'pending' }), JSON.stringify({ status: 'revoked' })]);
    return invitation.id;
  });
  res.json({ id: result, status: 'revoked' });
});

teamRouter.patch('/:userId/role', requireOrgRole('owner'), validateBody(updateRoleSchema), async (req, res) => {
  const org = orgId(res); const auth = actor(res); const targetUserId = String(req.params.userId); const nextRole = (req.body as z.infer<typeof updateRoleSchema>).role;
  const result = await withTransaction(async (client) => {
    const found = await client.query<{ role: DbOrgRole; email: string; display_name: string }>(
      `SELECT m.role,u.email,p.display_name FROM memberships m JOIN users u ON u.id=m.user_id JOIN profiles p ON p.user_id=u.id
        WHERE m.org_id=$1 AND m.user_id=$2 FOR UPDATE OF m`, [org, targetUserId],
    );
    const current = found.rows[0];
    if (!current) throw new ApiError(404, 'MEMBER_NOT_FOUND', 'Member not found in this workspace.');
    if (!canChangeMemberRole(role(res), auth.userId, targetUserId, current.role, nextRole)) {
      throw new ApiError(403, 'ROLE_CHANGE_FORBIDDEN', 'You cannot change this member role. Ownership changes require a separate transfer process.');
    }
    await client.query('UPDATE memberships SET role=$3,updated_at=NOW(),updated_by=$4 WHERE org_id=$1 AND user_id=$2', [org, targetUserId, nextRole, auth.userId]);
    await client.query(`INSERT INTO activity_events (org_id,actor_id,event_type,details) VALUES ($1,$2,'member.role_changed',$3::jsonb)`, [org, auth.userId, JSON.stringify({ message: `changed ${current.display_name}'s role from ${current.role.replace('_', ' ')} to ${nextRole.replace('_', ' ')}`, userId: targetUserId, previousRole: current.role, role: nextRole })]);
    await client.query(`INSERT INTO audit_logs (org_id,actor_id,action,entity_type,entity_id,before_state,after_state) VALUES ($1,$2,'member.role_changed','membership',$3,$4::jsonb,$5::jsonb)`, [org, auth.userId, targetUserId, JSON.stringify({ role: current.role }), JSON.stringify({ role: nextRole })]);
    return { id: targetUserId, email: current.email, name: current.display_name, role: roleToUi(nextRole), title: roleToTitle(nextRole), hue: hueFor(targetUserId) };
  });
  res.json(result);
});

teamRouter.delete('/:userId', requireOrgRole('owner', 'project_manager'), async (req, res) => {
  const org = orgId(res); const auth = actor(res); const actorRole = role(res);
  await withTransaction(async (client) => {
    const found = await client.query<{ role: DbOrgRole; email: string; display_name: string }>(
      `SELECT m.role,u.email,p.display_name FROM memberships m JOIN users u ON u.id=m.user_id JOIN profiles p ON p.user_id=u.id
        WHERE m.org_id=$1 AND m.user_id=$2 FOR UPDATE OF m`, [org, req.params.userId],
    );
    const target = found.rows[0];
    if (!target) throw new ApiError(404, 'MEMBER_NOT_FOUND', 'Member not found in this workspace.');
    if (!canRemoveMember(actorRole, auth.userId, String(req.params.userId), target.role)) {
      throw new ApiError(403, 'MEMBER_REMOVE_FORBIDDEN', 'You cannot remove this member. Owners cannot remove themselves or another owner.');
    }
    const ownedProjects = await client.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM projects WHERE org_id=$1 AND owner_id=$2 AND status <> 'archived'",
      [org, req.params.userId],
    );
    if (Number(ownedProjects.rows[0]?.count ?? 0) > 0) {
      throw new ApiError(409, 'PROJECT_OWNERSHIP_REASSIGN_REQUIRED', 'Reassign this member’s active projects before removing them from the workspace.');
    }
    const unassigned = await client.query<{ id: string }>(
      'UPDATE tasks SET assignee_id=NULL,version=version+1,updated_at=NOW() WHERE org_id=$1 AND assignee_id=$2 RETURNING id',
      [org, req.params.userId],
    );
    await client.query('DELETE FROM memberships WHERE org_id=$1 AND user_id=$2', [org, req.params.userId]);
    await client.query('UPDATE auth_refresh_tokens SET revoked_at=COALESCE(revoked_at,NOW()) WHERE org_id=$1 AND user_id=$2', [org, req.params.userId]);
    await client.query(`INSERT INTO activity_events (org_id,actor_id,event_type,details) VALUES ($1,$2,'member.removed',$3::jsonb)`, [org, auth.userId, JSON.stringify({ message: `removed ${target.display_name} from the workspace`, userId: req.params.userId, unassignedTaskCount: unassigned.rowCount ?? 0 })]);
    await client.query(`INSERT INTO audit_logs (org_id,actor_id,action,entity_type,entity_id,before_state,after_state) VALUES ($1,$2,'member.removed','membership',$3,$4::jsonb,$5::jsonb)`, [org, auth.userId, req.params.userId, JSON.stringify({ email: target.email, name: target.display_name, role: target.role }), JSON.stringify({ removed: true, unassignedTaskCount: unassigned.rowCount ?? 0 })]);
  });
  res.status(204).send();
});
