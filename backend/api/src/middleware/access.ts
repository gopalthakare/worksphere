import { pool } from '../db/pool';
import type { DbOrgRole } from './authenticate';
import { ApiError } from './api-error';

/** Resource-level project visibility, in addition to the organization membership check. */
export async function assertProjectAccess(orgId: string, userId: string, role: DbOrgRole, projectId: string): Promise<void> {
  if (role === 'owner' || role === 'auditor') return;
  const condition = role === 'project_manager'
    ? '(p.owner_id = $3 OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id=p.id AND pm.org_id=p.org_id AND pm.user_id=$3))'
    : 'EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id=p.id AND pm.org_id=p.org_id AND pm.user_id=$3)';
  const result = await pool.query(`SELECT 1 FROM projects p WHERE p.id=$1 AND p.org_id=$2 AND ${condition}`, [projectId, orgId, userId]);
  if (!result.rowCount) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'Project not found in this workspace.');
}

export function projectVisibilitySql(role: DbOrgRole, userIdParameter: string): string | null {
  if (role === 'owner' || role === 'auditor') return null;
  if (role === 'project_manager') return `(p.owner_id = ${userIdParameter} OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id=p.id AND pm.org_id=p.org_id AND pm.user_id=${userIdParameter}))`;
  return `EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id=p.id AND pm.org_id=p.org_id AND pm.user_id=${userIdParameter})`;
}

export function taskVisibilitySql(role: DbOrgRole, userIdParameter: string): string | null {
  if (role === 'owner' || role === 'auditor') return null;
  if (role === 'project_manager') return `(p.owner_id = ${userIdParameter} OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id=p.id AND pm.org_id=p.org_id AND pm.user_id=${userIdParameter}))`;
  return `EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id=p.id AND pm.org_id=p.org_id AND pm.user_id=${userIdParameter})`;
}
