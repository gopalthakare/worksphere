import { createHash, randomUUID } from 'node:crypto';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { hashPassword, verifyPassword } from '../auth/password';
import { createAccessToken, createRefreshToken, hashRefreshToken } from '../auth/tokens';
import { env } from '../config/env';
import { pool } from '../db/pool';
import { withTransaction } from '../db/transaction';
import { ApiError } from '../middleware/api-error';
import { validateBody } from '../middleware/validate-body';
import { userDto } from './serializers';

export const invitationsRouter = Router();
const acceptSchema = z.object({
  token: z.string().min(32).max(128),
  name: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128).regex(/[0-9]/, 'Password must contain at least one number.'),
});
const COOKIE = 'worksphere_refresh';
function setRefreshCookie(res: Response, token: string, maxAgeSeconds: number) {
  const secure = env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/api/v1/auth; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`);
}


invitationsRouter.get('/preview', async (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : ''; 
  if (token.length < 32 || token.length > 128) throw new ApiError(410, 'INVITATION_INVALID', 'This invitation link is invalid or expired.');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const result = await pool.query<{ email: string; role: string; status: string; expires_at: Date; org_name: string }>(
    `SELECT i.email,i.role,i.status,i.expires_at,o.name AS org_name
       FROM invitations i JOIN organizations o ON o.id=i.org_id
      WHERE i.token_hash=$1`, [tokenHash],
  );
  const invitation = result.rows[0];
  if (!invitation || invitation.status !== 'pending' || new Date(invitation.expires_at).getTime() <= Date.now()) {
    throw new ApiError(410, 'INVITATION_EXPIRED', 'This invitation has expired or was revoked. Ask the workspace owner for a new invitation.');
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({ email: invitation.email, role: invitation.role, organizationName: invitation.org_name, expiresAt: new Date(invitation.expires_at).toISOString() });
});

invitationsRouter.post('/accept', validateBody(acceptSchema), async (req, res) => {
  const input = req.body as z.infer<typeof acceptSchema>;
  const token = input.token;
  if (token.length < 32 || token.length > 128) throw new ApiError(410, 'INVITATION_INVALID', 'This invitation link is invalid or expired.');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const rawRefresh = createRefreshToken();
  const refreshExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 86_400_000);

  const accepted = await withTransaction(async (client) => {
    const invitationResult = await client.query<{
      id: string; org_id: string; email: string; role: 'project_manager' | 'team_member' | 'auditor'; status: string; expires_at: Date;
    }>(
      'SELECT id,org_id,email,role,status,expires_at FROM invitations WHERE token_hash=$1 FOR UPDATE', [tokenHash],
    );
    const invitation = invitationResult.rows[0];
    if (!invitation || invitation.status !== 'pending' || new Date(invitation.expires_at).getTime() <= Date.now()) {
      throw new ApiError(410, 'INVITATION_EXPIRED', 'This invitation has expired or was revoked. Ask the workspace owner for a new invitation.');
    }

    let userId: string;
    let createdAccount = false;
    const existing = await client.query<{ id: string; password_hash: string; is_active: boolean }>(
      'SELECT id,password_hash,is_active FROM users WHERE lower(email)=lower($1) FOR UPDATE', [invitation.email],
    );
    if (existing.rows[0]) {
      if (!existing.rows[0].is_active) throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account is disabled. Contact the workspace administrator.');
      if (!(await verifyPassword(input.password, existing.rows[0].password_hash))) {
        throw new ApiError(401, 'INVALID_CREDENTIALS', 'An account already exists for this email. Enter its current password to accept the invitation.');
      }
      userId = existing.rows[0].id;
    } else {
      userId = randomUUID();
      const passwordHash = await hashPassword(input.password);
      await client.query('INSERT INTO users (id,email,password_hash) VALUES ($1,lower($2),$3)', [userId, invitation.email, passwordHash]);
      await client.query('INSERT INTO profiles (user_id,display_name) VALUES ($1,$2)', [userId, input.name]);
      createdAccount = true;
    }

    const alreadyMember = await client.query('SELECT 1 FROM memberships WHERE org_id=$1 AND user_id=$2', [invitation.org_id, userId]);
    if (alreadyMember.rowCount) throw new ApiError(409, 'ALREADY_ORG_MEMBER', 'Your account is already a member of this workspace.');

    await client.query('INSERT INTO memberships (org_id,user_id,role,invited_by) VALUES ($1,$2,$3,(SELECT invited_by FROM invitations WHERE id=$4))', [invitation.org_id, userId, invitation.role, invitation.id]);
    await client.query("UPDATE invitations SET status='accepted',accepted_at=NOW(),accepted_by=$2 WHERE id=$1", [invitation.id, userId]);
    const details = JSON.stringify({ message: `joined the workspace as ${invitation.role.replace('_', ' ')}`, role: invitation.role, email: invitation.email });
    await client.query(`INSERT INTO activity_events (org_id,actor_id,event_type,details) VALUES ($1,$2,'member.joined',$3::jsonb)`, [invitation.org_id, userId, details]);
    await client.query(`INSERT INTO audit_logs (org_id,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'invitation.accepted','invitation',$3,$4::jsonb)`, [invitation.org_id, userId, invitation.id, JSON.stringify({ email: invitation.email, role: invitation.role, userId })]);
    await client.query(
      'INSERT INTO auth_refresh_tokens (user_id,org_id,token_hash,expires_at,session_days) VALUES ($1,$2,$3,$4,$5)',
      [userId, invitation.org_id, hashRefreshToken(rawRefresh), refreshExpiresAt, env.REFRESH_TOKEN_DAYS],
    );
    const identity = await client.query<{ id: string; email: string; display_name: string; role: 'owner' | 'project_manager' | 'team_member' | 'auditor' }>(
      `SELECT u.id,u.email,p.display_name,m.role FROM users u JOIN profiles p ON p.user_id=u.id JOIN memberships m ON m.user_id=u.id AND m.org_id=$2 WHERE u.id=$1`, [userId, invitation.org_id],
    );
    return { userId, orgId: invitation.org_id, user: userDto(identity.rows[0]!), createdAccount };
  });

  setRefreshCookie(res, rawRefresh, env.REFRESH_TOKEN_DAYS * 86_400);
  res.setHeader('Cache-Control', 'no-store');
  res.status(accepted.createdAccount ? 201 : 200).json({
    user: accepted.user,
    orgId: accepted.orgId,
    accessToken: createAccessToken(accepted.userId),
  });
});
