import type { RequestHandler } from 'express';
import { verifyAccessToken } from '../auth/tokens';
import { pool } from '../db/pool';
import { ApiError } from './api-error';

export type DbOrgRole = 'owner' | 'project_manager' | 'team_member' | 'auditor';
export interface AuthContext { userId: string; email: string }

const frontendRole = (role: DbOrgRole) => role === 'owner' ? 'org_owner' : role;

export const authenticate: RequestHandler = async (req, res, next) => {
  try {
    const value = req.header('authorization');
    if (!value?.startsWith('Bearer ')) throw new ApiError(401, 'AUTH_REQUIRED', 'Sign in to continue.');
    const claims = verifyAccessToken(value.slice(7));
    const result = await pool.query<{ id: string; email: string; is_active: boolean }>(
      'SELECT id, email, is_active FROM users WHERE id = $1', [claims.sub],
    );
    const user = result.rows[0];
    if (!user || !user.is_active) throw new ApiError(401, 'AUTH_REQUIRED', 'This account is unavailable.');
    res.locals.auth = { userId: user.id, email: user.email } satisfies AuthContext;
    next();
  } catch (error) { next(error); }
};

export const requireOrgMembership: RequestHandler = async (req, res, next) => {
  try {
    const auth = res.locals.auth as AuthContext | undefined;
    if (!auth) throw new ApiError(401, 'AUTH_REQUIRED', 'Sign in to continue.');
    const orgId = String(req.params.orgId ?? '');
    const result = await pool.query<{ role: DbOrgRole }>(
      'SELECT role FROM memberships WHERE org_id = $1 AND user_id = $2', [orgId, auth.userId],
    );
    const membership = result.rows[0];
    if (!membership) throw new ApiError(403, 'ORG_ACCESS_DENIED', 'You do not have access to this workspace.');
    res.locals.orgId = orgId;
    res.locals.orgRole = membership.role;
    res.locals.role = frontendRole(membership.role);
    next();
  } catch (error) { next(error); }
};

export function requireOrgRole(...roles: DbOrgRole[]): RequestHandler {
  return (_req, res, next) => {
    const role = res.locals.orgRole as DbOrgRole | undefined;
    if (!role || !roles.includes(role)) {
      next(new ApiError(403, 'ROLE_FORBIDDEN', 'Your workspace role does not allow this action.'));
      return;
    }
    next();
  };
}
