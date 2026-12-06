import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool';
import { withTransaction } from '../db/transaction';
import { authenticate, requireOrgMembership, requireOrgRole } from '../middleware/authenticate';
import { ApiError } from '../middleware/api-error';
import { validateBody } from '../middleware/validate-body';
import { projectDto } from './serializers';
import { assertProjectAccess, projectVisibilitySql } from '../middleware/access';

export const projectsRouter = Router({ mergeParams: true });
projectsRouter.use(authenticate, requireOrgMembership);
const inputSchema = z.object({
  name: z.string().trim().min(1).max(160), description: z.string().max(10_000).optional().default(''),
  ownerId: z.string().uuid().optional(), memberIds: z.array(z.string().uuid()).optional().default([]),
  status: z.enum(['planning', 'active', 'on_hold', 'completed', 'archived']).optional().default('planning'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
  startDate: z.string().optional().nullable(), dueDate: z.string().optional().nullable(),
});
const sortColumns: Record<string, string> = { name: 'p.name', dueDate: 'p.due_date', progress: 'progress', updatedAt: 'p.updated_at' };

function toDatabaseDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) throw new ApiError(422, 'INVALID_DATE', 'Provide a valid project date.');
  return parsed.toISOString().slice(0, 10);
}

async function getProject(orgId: string, projectId: string) {
  const result = await pool.query(
    `SELECT p.*, ARRAY(SELECT pm.user_id FROM project_members pm WHERE pm.project_id=p.id ORDER BY pm.created_at) AS member_ids,
       count(t.id)::int AS total_tasks,
       count(t.id) FILTER (WHERE t.status='done')::int AS done_tasks,
       count(t.id) FILTER (WHERE t.due_date < CURRENT_DATE AND t.status <> 'done')::int AS overdue_tasks
     FROM projects p LEFT JOIN tasks t ON t.project_id=p.id AND t.org_id=p.org_id
     WHERE p.id=$1 AND p.org_id=$2
     GROUP BY p.id`, [projectId, orgId],
  );
  if (!result.rows[0]) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'Project not found in this workspace.');
  return projectDto(result.rows[0]);
}

projectsRouter.get('/', async (req, res) => {
  const orgId = String(res.locals.orgId);
  const auth = res.locals.auth as { userId: string };
  const memberRole = res.locals.orgRole as 'owner' | 'project_manager' | 'team_member' | 'auditor';
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  const priority = typeof req.query.priority === 'string' ? req.query.priority : 'all';
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 9));
  const sort = sortColumns[String(req.query.sort)] ?? sortColumns.updatedAt!;
  const dir = req.query.dir === 'asc' ? 'ASC' : 'DESC';
  const where = ['p.org_id=$1']; const values: unknown[] = [orgId];
  const visibility = projectVisibilitySql(memberRole, '$2');
  if (visibility) { values.push(auth.userId); where.push(visibility); }
  if (status === 'all') where.push("p.status <> 'archived'"); else { values.push(status); where.push(`p.status=$${values.length}`); }
  if (priority !== 'all') { values.push(priority); where.push(`p.priority=$${values.length}`); }
  if (q) { values.push(`%${q}%`); where.push(`(p.name ILIKE $${values.length} OR p.description ILIKE $${values.length})`); }
  const clause = where.join(' AND ');
  const count = await pool.query(`SELECT count(*)::int AS total FROM projects p WHERE ${clause}`, values);
  const rows = await pool.query(
    `SELECT p.*, ARRAY(SELECT pm.user_id FROM project_members pm WHERE pm.project_id=p.id ORDER BY pm.created_at) AS member_ids,
      count(t.id)::int AS total_tasks,
      count(t.id) FILTER (WHERE t.status='done')::int AS done_tasks,
      count(t.id) FILTER (WHERE t.due_date < CURRENT_DATE AND t.status <> 'done')::int AS overdue_tasks,
      CASE WHEN count(t.id)=0 THEN 0 ELSE round(100.0*count(t.id) FILTER (WHERE t.status='done')/count(t.id)) END AS progress
     FROM projects p LEFT JOIN tasks t ON t.project_id=p.id AND t.org_id=p.org_id
     WHERE ${clause} GROUP BY p.id ORDER BY ${sort} ${dir} NULLS LAST, p.created_at DESC
     LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, pageSize, (page - 1) * pageSize],
  );
  res.json({ items: rows.rows.map(projectDto), total: count.rows[0]!.total, page, pageSize });
});

projectsRouter.post('/', requireOrgRole('owner', 'project_manager'), validateBody(inputSchema), async (req, res) => {
  const orgId = String(res.locals.orgId); const auth = res.locals.auth as { userId: string };
  const input = req.body as z.infer<typeof inputSchema>;
  const ownerId = input.ownerId ?? auth.userId;
  const memberIds = Array.from(new Set([...input.memberIds, ownerId, auth.userId]));
  const projectId = await withTransaction(async (client) => {
    const valid = await client.query('SELECT user_id FROM memberships WHERE org_id=$1 AND user_id = ANY($2::uuid[])', [orgId, memberIds]);
    if (valid.rowCount !== memberIds.length) throw new ApiError(422, 'INVALID_PROJECT_MEMBER', 'Every project member must belong to this workspace.');
    const key = `PRJ-${randomBytes(3).toString('hex').toUpperCase()}`;
    const row = await client.query<{ id: string }>(
      `INSERT INTO projects (org_id, name, project_key, description, status, priority, start_date, due_date, created_by, owner_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [orgId, input.name, key, input.description, input.status, input.priority, toDatabaseDate(input.startDate), toDatabaseDate(input.dueDate), auth.userId, ownerId],
    );
    for (const userId of memberIds) await client.query(
      `INSERT INTO project_members (org_id, project_id, user_id, project_role, added_by) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (project_id,user_id) DO NOTHING`,
      [orgId, row.rows[0]!.id, userId, userId === ownerId ? 'owner' : 'member', auth.userId],
    );
    await client.query(`INSERT INTO activity_events (org_id, actor_id, project_id, event_type, details) VALUES ($1,$2,$3,'project.created',$4::jsonb)`, [orgId, auth.userId, row.rows[0]!.id, JSON.stringify({ type: 'project.created', message: `created project "${input.name}"` })]);
    await client.query(`INSERT INTO audit_logs (org_id, actor_id, action, entity_type, entity_id, after_state) VALUES ($1,$2,'project.created','project',$3,$4::jsonb)`, [orgId, auth.userId, row.rows[0]!.id, JSON.stringify({ name: input.name, status: input.status })]);
    return row.rows[0]!.id;
  });
  res.status(201).json(await getProject(orgId, projectId));
});

projectsRouter.get('/:projectId', async (req, res) => {
  await assertProjectAccess(String(res.locals.orgId), (res.locals.auth as {userId:string}).userId, res.locals.orgRole, String(req.params.projectId));
  res.json(await getProject(String(res.locals.orgId), String(req.params.projectId)));
});

projectsRouter.patch('/:projectId', requireOrgRole('owner', 'project_manager'), validateBody(inputSchema.partial()), async (req, res) => {
  const orgId = String(res.locals.orgId); const auth = res.locals.auth as { userId: string };
  const input = req.body as z.infer<typeof inputSchema>;
  await assertProjectAccess(orgId, auth.userId, res.locals.orgRole, String(req.params.projectId));
  const before = await getProject(orgId, String(req.params.projectId));
  const merged = { ...before, ...input };
  const memberIds = Array.from(new Set([...(input.memberIds ?? before.memberIds), input.ownerId ?? before.ownerId, auth.userId]));
  await withTransaction(async (client) => {
    const valid = await client.query('SELECT user_id FROM memberships WHERE org_id=$1 AND user_id=ANY($2::uuid[])', [orgId, memberIds]);
    if (valid.rowCount !== memberIds.length) throw new ApiError(422, 'INVALID_PROJECT_MEMBER', 'Every project member must belong to this workspace.');
    await client.query(
      `UPDATE projects SET name=$3, description=$4, status=$5, priority=$6, start_date=$7, due_date=$8, owner_id=$9 WHERE id=$1 AND org_id=$2`,
      [req.params.projectId, orgId, merged.name, merged.description, merged.status, merged.priority, toDatabaseDate(merged.startDate), toDatabaseDate(merged.dueDate), merged.ownerId],
    );
    await client.query('DELETE FROM project_members WHERE project_id=$1 AND org_id=$2', [req.params.projectId, orgId]);
    for (const userId of memberIds) await client.query('INSERT INTO project_members (org_id, project_id, user_id, project_role, added_by) VALUES ($1,$2,$3,$4,$5)', [orgId, req.params.projectId, userId, userId === merged.ownerId ? 'owner' : 'member', auth.userId]);
    await client.query(`INSERT INTO activity_events (org_id, actor_id, project_id, event_type, details) VALUES ($1,$2,$3,'project.updated',$4::jsonb)`, [orgId, auth.userId, req.params.projectId, JSON.stringify({ type: 'project.updated', message: `updated project "${merged.name}"` })]);
    await client.query(`INSERT INTO audit_logs (org_id, actor_id, action, entity_type, entity_id, before_state, after_state) VALUES ($1,$2,'project.updated','project',$3,$4::jsonb,$5::jsonb)`, [orgId, auth.userId, req.params.projectId, JSON.stringify(before), JSON.stringify(merged)]);
  });
  res.json(await getProject(orgId, String(req.params.projectId)));
});

projectsRouter.post('/:projectId/archive', requireOrgRole('owner', 'project_manager'), async (req, res) => {
  const orgId = String(res.locals.orgId); const auth = res.locals.auth as { userId: string };
  await assertProjectAccess(orgId, auth.userId, res.locals.orgRole, String(req.params.projectId));
  const before = await getProject(orgId, String(req.params.projectId));
  await withTransaction(async (client) => {
    const result = await client.query(
      "UPDATE projects SET status=CASE WHEN status='archived' THEN 'active'::project_status ELSE 'archived'::project_status END WHERE id=$1 AND org_id=$2 RETURNING name,status",
      [req.params.projectId, orgId],
    );
    if (!result.rows[0]) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'Project not found in this workspace.');
    const message = `${result.rows[0].status === 'archived' ? 'archived' : 'restored'} project \"${result.rows[0].name}\"`;
    await client.query(
      `INSERT INTO activity_events (org_id, actor_id, project_id, event_type, details) VALUES ($1,$2,$3,'project.archived',$4::jsonb)`,
      [orgId, auth.userId, req.params.projectId, JSON.stringify({ type: 'project.archived', message })],
    );
    await client.query(
      `INSERT INTO audit_logs (org_id, actor_id, action, entity_type, entity_id, before_state, after_state) VALUES ($1,$2,'project.archived','project',$3,$4::jsonb,$5::jsonb)`,
      [orgId, auth.userId, req.params.projectId, JSON.stringify(before), JSON.stringify({ ...before, status: result.rows[0].status })],
    );
    return result.rows[0];
  });
  res.json(await getProject(orgId, String(req.params.projectId)));
});

projectsRouter.delete('/:projectId', requireOrgRole('owner'), async (req, res) => {
  const orgId = String(res.locals.orgId); const auth = res.locals.auth as { userId: string };
  await assertProjectAccess(orgId, auth.userId, res.locals.orgRole, String(req.params.projectId));
  const before = await getProject(orgId, String(req.params.projectId));
  await withTransaction(async (client) => {
    await client.query(`INSERT INTO audit_logs (org_id, actor_id, action, entity_type, entity_id, before_state) VALUES ($1,$2,'project.deleted','project',$3,$4::jsonb)`, [orgId, auth.userId, req.params.projectId, JSON.stringify(before)]);
    await client.query('DELETE FROM projects WHERE id=$1 AND org_id=$2', [req.params.projectId, orgId]);
  });
  res.status(204).send();
});
