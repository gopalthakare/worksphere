import { Router, type Response } from 'express';
import { z } from 'zod';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { hashPassword, verifyPassword } from '../auth/password';
import { createAccessToken, createRefreshToken, hashRefreshToken } from '../auth/tokens';
import { env } from '../config/env';
import { pool } from '../db/pool';
import { withTransaction } from '../db/transaction';
import { authenticate } from '../middleware/authenticate';
import { ApiError } from '../middleware/api-error';
import { validateBody } from '../middleware/validate-body';
import { userDto } from './serializers';
import { sendEmail, passwordResetEmail } from '../integrations/email';

const router = Router();
const COOKIE = 'worksphere_refresh';
const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(320),
  password: z.string().min(8).max(128).regex(/[0-9]/, 'Password must contain at least one number.'),
  orgName: z.string().trim().min(2).max(120),
});
const loginSchema = z.object({ email: z.string().trim().email().max(320), password: z.string().min(1).max(128), remember: z.boolean().optional().default(true) });
const selectWorkspaceSchema = z.object({ orgId: z.string().uuid() });

function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return decodeURIComponent(value.join('='));
  }
  return null;
}
function setRefreshCookie(res: Response, token: string, maxAgeSeconds: number) {
  const secure = env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/api/v1/auth; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`);
}
function clearRefreshCookie(res: Response) {
  const secure = env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; Path=/api/v1/auth; SameSite=Lax; Max-Age=0${secure}`);
}
function orgSlug(name: string) {
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90) || 'workspace';
  return `${base}-${randomBytes(3).toString('hex')}`;
}
async function issueRefresh(userId: string, orgId: string, remember: boolean) {
  const raw = createRefreshToken();
  const days = remember ? env.REFRESH_TOKEN_DAYS : 1;
  const expiresAt = new Date(Date.now() + days * 86_400_000);
  await pool.query(
    'INSERT INTO auth_refresh_tokens (user_id, org_id, token_hash, expires_at, session_days) VALUES ($1, $2, $3, $4, $5)',
    [userId, orgId, hashRefreshToken(raw), expiresAt, days],
  );
  return { raw, expiresAt, maxAgeSeconds: days * 86_400 };
}
async function identity(userId: string, orgId: string) {
  const result = await pool.query<{ id: string; email: string; display_name: string; role: 'owner' | 'project_manager' | 'team_member' | 'auditor' }>(
    `SELECT u.id, u.email, p.display_name, m.role
       FROM users u JOIN profiles p ON p.user_id = u.id
       JOIN memberships m ON m.user_id = u.id AND m.org_id = $2
      WHERE u.id = $1 AND u.is_active = TRUE`, [userId, orgId],
  );
  const row = result.rows[0];
  if (!row) throw new ApiError(401, 'AUTH_REQUIRED', 'Your workspace membership is no longer active.');
  return userDto(row);
}

router.post('/register', validateBody(registerSchema), async (req, res) => {
  const input = req.body as z.infer<typeof registerSchema>;
  const passwordHash = await hashPassword(input.password);
  const result = await withTransaction(async (client) => {
    const userId = randomUUID();
    await client.query('INSERT INTO users (id, email, password_hash) VALUES ($1, lower($2), $3) RETURNING id', [userId, input.email, passwordHash]);
    await client.query('INSERT INTO profiles (user_id, display_name) VALUES ($1, $2)', [userId, input.name]);
    const organization = await client.query<{ id: string }>(
      'INSERT INTO organizations (name, slug, created_by) VALUES ($1, $2, $3) RETURNING id',
      [input.orgName, orgSlug(input.orgName), userId],
    );
    const orgId = organization.rows[0]!.id;
    await client.query('INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3)', [orgId, userId, 'owner']);
    await client.query(
      `INSERT INTO activity_events (org_id, actor_id, event_type, details)
       VALUES ($1, $2, 'member.joined', $3::jsonb)`,
      [orgId, userId, JSON.stringify({ message: 'created the workspace', type: 'member.joined' })],
    );
    await client.query(
      `INSERT INTO audit_logs (org_id, actor_id, action, entity_type, entity_id, after_state)
       VALUES ($1, $2, 'workspace.created', 'organization', $3, $4::jsonb)`,
      [orgId, userId, orgId, JSON.stringify({ name: input.orgName })],
    );
    return { userId, orgId };
  });
  const refresh = await issueRefresh(result.userId, result.orgId, true);
  setRefreshCookie(res, refresh.raw, refresh.maxAgeSeconds);
  res.status(201).json({ user: await identity(result.userId, result.orgId), orgId: result.orgId, accessToken: createAccessToken(result.userId) });
});

router.post('/login', validateBody(loginSchema), async (req, res) => {
  const input = req.body as z.infer<typeof loginSchema>;
  const result = await pool.query<{
    id: string; email: string; password_hash: string; display_name: string; org_id: string;
    role: 'owner' | 'project_manager' | 'team_member' | 'auditor';
  }>(
    `SELECT u.id, u.email, u.password_hash, p.display_name, m.org_id, m.role
       FROM users u JOIN profiles p ON p.user_id = u.id
       JOIN memberships m ON m.user_id = u.id
      WHERE lower(u.email) = lower($1) AND u.is_active = TRUE
      ORDER BY m.joined_at ASC LIMIT 1`, [input.email],
  );
  const user = result.rows[0];
  if (!user || !(await verifyPassword(input.password, user.password_hash))) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  }
  await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);
  await pool.query(
    `INSERT INTO activity_events (org_id, actor_id, event_type, details)
     VALUES ($1, $2, 'auth.login', $3::jsonb)`,
    [user.org_id, user.id, JSON.stringify({ message: 'signed in', type: 'auth.login' })],
  );
  const refresh = await issueRefresh(user.id, user.org_id, input.remember);
  setRefreshCookie(res, refresh.raw, refresh.maxAgeSeconds);
  res.json({ user: userDto(user), orgId: user.org_id, accessToken: createAccessToken(user.id) });
});

router.post('/refresh', async (req, res) => {
  const raw = readCookie(req.headers.cookie, COOKIE);
  if (!raw) throw new ApiError(401, 'REFRESH_REQUIRED', 'Your session has expired. Please sign in again.');
  const oldHash = hashRefreshToken(raw);
  const rotated = await withTransaction(async (client) => {
    const found = await client.query<{ id: string; user_id: string; org_id: string; expires_at: Date; session_days: number; revoked_at: Date | null }>(
      'SELECT id, user_id, org_id, expires_at, session_days, revoked_at FROM auth_refresh_tokens WHERE token_hash = $1 FOR UPDATE', [oldHash],
    );
    const token = found.rows[0];
    if (!token || token.revoked_at || new Date(token.expires_at).getTime() <= Date.now()) {
      throw new ApiError(401, 'REFRESH_INVALID', 'Your session has expired. Please sign in again.');
    }
    const membership = await client.query('SELECT 1 FROM memberships WHERE user_id = $1 AND org_id = $2', [token.user_id, token.org_id]);
    if (!membership.rowCount) throw new ApiError(401, 'REFRESH_INVALID', 'Your workspace membership is no longer active.');
    const newRaw = createRefreshToken();
    const newId = randomUUID();
    const sessionDays = Number(token.session_days);
    const expiresAt = new Date(Date.now() + sessionDays * 86_400_000);
    // Insert the replacement first so the self-referencing replaced_by FK is valid.
    await client.query(
      'INSERT INTO auth_refresh_tokens (id, user_id, org_id, token_hash, expires_at, session_days) VALUES ($1, $2, $3, $4, $5, $6)',
      [newId, token.user_id, token.org_id, hashRefreshToken(newRaw), expiresAt, sessionDays],
    );
    await client.query('UPDATE auth_refresh_tokens SET revoked_at = NOW(), replaced_by = $2 WHERE id = $1', [token.id, newId]);
    return { userId: token.user_id, orgId: token.org_id, raw: newRaw, maxAgeSeconds: sessionDays * 86_400 };
  });
  setRefreshCookie(res, rotated.raw, rotated.maxAgeSeconds);
  res.json({ user: await identity(rotated.userId, rotated.orgId), orgId: rotated.orgId, accessToken: createAccessToken(rotated.userId) });
});

router.post('/logout', async (req, res) => {
  const raw = readCookie(req.headers.cookie, COOKIE);
  if (raw) await pool.query('UPDATE auth_refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL', [hashRefreshToken(raw)]);
  clearRefreshCookie(res);
  res.status(204).send();
});

router.get('/me', authenticate, async (_req, res) => {
  const auth = res.locals.auth as { userId: string };
  const membership = await pool.query<{ org_id: string }>('SELECT org_id FROM memberships WHERE user_id = $1 ORDER BY joined_at LIMIT 1', [auth.userId]);
  const orgId = membership.rows[0]?.org_id;
  if (!orgId) throw new ApiError(403, 'NO_WORKSPACE', 'Your account is not a member of a workspace.');
  res.json({ user: await identity(auth.userId, orgId), orgId });
});

router.post('/select-workspace', authenticate, validateBody(selectWorkspaceSchema), async (req, res) => {
  const auth = res.locals.auth as { userId: string };
  const { orgId } = req.body as z.infer<typeof selectWorkspaceSchema>;
  const selected = await pool.query<{ id: string; email: string; display_name: string; role: 'owner' | 'project_manager' | 'team_member' | 'auditor' }>(
    `SELECT u.id,u.email,p.display_name,m.role
       FROM users u JOIN profiles p ON p.user_id=u.id
       JOIN memberships m ON m.user_id=u.id AND m.org_id=$2
      WHERE u.id=$1 AND u.is_active=TRUE`, [auth.userId, orgId],
  );
  if (!selected.rows[0]) throw new ApiError(403, 'ORG_ACCESS_DENIED', 'You are not a member of this workspace.');

  const previousRefresh = readCookie(req.headers.cookie, COOKIE);
  if (previousRefresh) {
    await pool.query('UPDATE auth_refresh_tokens SET revoked_at=COALESCE(revoked_at,NOW()) WHERE token_hash=$1 AND revoked_at IS NULL', [hashRefreshToken(previousRefresh)]);
  }
  const refresh = await issueRefresh(auth.userId, orgId, true);
  setRefreshCookie(res, refresh.raw, refresh.maxAgeSeconds);
  await pool.query(
    `INSERT INTO activity_events (org_id,actor_id,event_type,details) VALUES ($1,$2,'workspace.switched',$3::jsonb)`,
    [orgId, auth.userId, JSON.stringify({ message: 'switched to this workspace', type: 'workspace.switched' })],
  );
  res.json({ user: userDto(selected.rows[0]), orgId, accessToken: createAccessToken(auth.userId) });
});

const forgotSchema = z.object({ email: z.string().trim().email().max(320) });
const resetSchema = z.object({ token: z.string().min(32).max(128), password: z.string().min(8).max(128).regex(/[0-9]/, 'Password must contain at least one number.') });

router.post('/forgot-password', validateBody(forgotSchema), async (req, res) => {
  const { email } = req.body as z.infer<typeof forgotSchema>;
  const generic = { sent: true as const, email: 'If an account exists, a reset link will be sent.' };
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    // Do not disclose whether an account exists when email delivery is not configured.
    res.status(202).json(generic);
    return;
  }
  const found = await pool.query<{ id: string; email: string }>(
    'SELECT id,email FROM users WHERE lower(email)=lower($1) AND is_active=TRUE LIMIT 1', [email],
  );
  const user = found.rows[0];
  if (user) {
    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 60_000);
    await withTransaction(async (client) => {
      await client.query('UPDATE password_reset_tokens SET used_at=NOW() WHERE user_id=$1 AND used_at IS NULL', [user.id]);
      await client.query('INSERT INTO password_reset_tokens (user_id,token_hash,expires_at) VALUES ($1,$2,$3)', [user.id, tokenHash, expiresAt]);
    });
    const url = `${env.APP_BASE_URL.replace(/\/$/, '')}/reset-password?token=${rawToken}`;
    const message = passwordResetEmail(url);
    const delivery = await sendEmail({ to: user.email, ...message });
    if (delivery !== 'sent') {
      await pool.query('UPDATE password_reset_tokens SET used_at=NOW() WHERE token_hash=$1', [tokenHash]);
    }
  }
  res.status(202).json(generic);
});

router.post('/reset-password', validateBody(resetSchema), async (req, res) => {
  const input = req.body as z.infer<typeof resetSchema>;
  const tokenHash = createHash('sha256').update(input.token).digest('hex');
  const passwordHash = await hashPassword(input.password);
  await withTransaction(async (client) => {
    const result = await client.query<{ id: string; user_id: string; expires_at: Date; used_at: Date | null }>(
      'SELECT id,user_id,expires_at,used_at FROM password_reset_tokens WHERE token_hash=$1 FOR UPDATE', [tokenHash],
    );
    const token = result.rows[0];
    if (!token || token.used_at || new Date(token.expires_at).getTime() <= Date.now()) {
      throw new ApiError(400, 'RESET_TOKEN_INVALID', 'This password reset link is invalid or expired. Request a new one.');
    }
    await client.query('UPDATE users SET password_hash=$2,updated_at=NOW() WHERE id=$1', [token.user_id, passwordHash]);
    await client.query('UPDATE password_reset_tokens SET used_at=NOW() WHERE id=$1', [token.id]);
    await client.query('UPDATE auth_refresh_tokens SET revoked_at=COALESCE(revoked_at,NOW()) WHERE user_id=$1 AND revoked_at IS NULL', [token.user_id]);
  });
  res.json({ ok: true });
});

export const authRouter = router;
