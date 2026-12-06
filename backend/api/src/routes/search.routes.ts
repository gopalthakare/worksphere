import { Router } from 'express';
import { pool } from '../db/pool';
import { authenticate, requireOrgMembership } from '../middleware/authenticate';
import { projectDto, taskDto } from './serializers';
import { projectVisibilitySql, taskVisibilitySql } from '../middleware/access';

export const searchRouter = Router({ mergeParams: true });
searchRouter.use(authenticate, requireOrgMembership);
searchRouter.get('/', async (req, res) => {
  const orgId = String(res.locals.orgId);
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) { res.json({ projects: [], tasks: [] }); return; }
  const needle = `%${q}%`;
  const auth = res.locals.auth as {userId:string};
  const memberRole = res.locals.orgRole as 'owner'|'project_manager'|'team_member'|'auditor';
  const projectVisibility = projectVisibilitySql(memberRole, '$3');
  const taskVisibility = taskVisibilitySql(memberRole, '$3');
  const projects = await pool.query(
    `SELECT p.*, ARRAY(SELECT pm.user_id FROM project_members pm WHERE pm.project_id=p.id ORDER BY pm.created_at) AS member_ids,
      count(t.id)::int AS total_tasks, count(t.id) FILTER (WHERE t.status='done')::int AS done_tasks,
      count(t.id) FILTER (WHERE t.due_date<CURRENT_DATE AND t.status<>'done')::int AS overdue_tasks
     FROM projects p LEFT JOIN tasks t ON t.project_id=p.id AND t.org_id=p.org_id
     WHERE p.org_id=$1 AND p.status<>'archived' AND (p.name ILIKE $2 OR p.description ILIKE $2) ${projectVisibility ? `AND ${projectVisibility}` : ''}
     GROUP BY p.id ORDER BY p.updated_at DESC LIMIT 4`, projectVisibility ? [orgId, needle, auth.userId] : [orgId, needle],
  );
  const tasks = await pool.query(
    `SELECT t.*, COALESCE((SELECT json_agg(json_build_object('id',s.id,'title',s.title,'done',s.is_completed) ORDER BY s.created_at) FROM subtasks s WHERE s.task_id=t.id AND s.org_id=t.org_id),'[]'::json) AS subtasks,
      COALESCE((SELECT json_agg(json_build_object('id',c.id,'authorId',c.author_id,'body',c.body,'createdAt',c.created_at,'parentId',c.parent_comment_id,'mentions','[]'::json) ORDER BY c.created_at) FROM comments c WHERE c.task_id=t.id AND c.org_id=t.org_id),'[]'::json) AS comments
     FROM tasks t JOIN projects p ON p.id=t.project_id AND p.org_id=t.org_id WHERE t.org_id=$1 AND (t.task_key ILIKE $2 OR t.title ILIKE $2) ${taskVisibility ? `AND ${taskVisibility}` : ''} ORDER BY t.updated_at DESC LIMIT 6`, taskVisibility ? [orgId, needle, auth.userId] : [orgId, needle],
  );
  res.json({ projects: projects.rows.map(projectDto), tasks: tasks.rows.map(taskDto) });
});
