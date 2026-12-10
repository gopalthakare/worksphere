import { randomBytes } from 'node:crypto';
import type { PoolClient } from 'pg';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool';
import { withTransaction } from '../db/transaction';
import { authenticate, requireOrgMembership, type DbOrgRole } from '../middleware/authenticate';
import { ApiError } from '../middleware/api-error';
import { validateBody } from '../middleware/validate-body';
import { taskDto } from './serializers';
import { assertProjectAccess, taskVisibilitySql } from '../middleware/access';
import { enqueueWorkflowEvent, workflowTriggerForTask } from '../services/workflow-engine';

export const tasksRouter = Router({ mergeParams: true });
tasksRouter.use(authenticate, requireOrgMembership);
const taskSelect = `SELECT t.*,
  COALESCE((SELECT json_agg(json_build_object('id',s.id,'title',s.title,'done',s.is_completed) ORDER BY s.created_at) FROM subtasks s WHERE s.task_id=t.id AND s.org_id=t.org_id),'[]'::json) AS subtasks,
  COALESCE((SELECT json_agg(json_build_object('id',c.id,'authorId',c.author_id,'body',c.body,'createdAt',c.created_at,'parentId',c.parent_comment_id,'mentions','[]'::json) ORDER BY c.created_at) FROM comments c WHERE c.task_id=t.id AND c.org_id=t.org_id),'[]'::json) AS comments
  FROM tasks t`;
const createSchema = z.object({
  projectId: z.string().uuid(), title: z.string().trim().min(1).max(200), description: z.string().max(10000).optional().default(''),
  status: z.enum(['backlog', 'todo', 'in_progress', 'in_review', 'done']).default('todo'),
  priority: z.enum(['low','medium','high','urgent']).default('medium'), assigneeId: z.string().uuid().nullable().optional(),
  dueDate: z.string().nullable().optional(), labels: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
});
const patchSchema = createSchema.omit({ projectId: true }).partial().extend({ subtasks: z.array(z.object({ id: z.string().min(1), title: z.string().trim().min(1).max(200), done: z.boolean() })).optional() });
const commentSchema = z.object({ body: z.string().trim().min(1).max(10000), parentId: z.string().uuid().nullable().optional() });
const role = (res: Response) => res.locals.orgRole as DbOrgRole;
const actor = (res: Response) => res.locals.auth as { userId: string };

function toDatabaseDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) throw new ApiError(422, 'INVALID_DATE', 'Provide a valid task due date.');
  return parsed.toISOString().slice(0, 10);
}

type DbClient = PoolClient | typeof pool;

async function loadTask(orgId: string, id: string, client: DbClient = pool) {
  const result = await client.query(`${taskSelect} WHERE t.id=$1 AND t.org_id=$2`, [id, orgId]);
  if (!result.rows[0]) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found in this workspace.');
  return taskDto(result.rows[0]);
}
async function assertTaskWrite(orgId: string, userId: string, memberRole: DbOrgRole, task: ReturnType<typeof taskDto>, mode: 'edit'|'delete'|'comment'='edit') {
  if (memberRole === 'owner' || memberRole === 'project_manager') return;
  if (memberRole === 'team_member' && mode === 'comment') return;
  if (memberRole === 'team_member' && mode !== 'delete' && (task.assigneeId === userId || task.reporterId === userId)) return;
  throw new ApiError(403, 'TASK_FORBIDDEN', 'Your workspace role does not allow this task operation.');
}
function activityMessage(type: string, task: ReturnType<typeof taskDto>, extra='') {
  if (type === 'task.created') return `created ${task.key} “${task.title}”`;
  if (type === 'task.moved') return `moved ${task.key} to ${task.status.replace('_',' ')}`;
  if (type === 'task.commented') return `commented on ${task.key}`;
  if (type === 'task.assigned') return `changed assignee of ${task.key}`;
  return `updated ${task.key} “${task.title}”${extra}`;
}

async function insertActivity(client: PoolClient, orgId: string, userId: string, task: ReturnType<typeof taskDto>, type: string, message?: string) {
  await client.query(
    `INSERT INTO activity_events (org_id, actor_id, project_id, task_id, event_type, details)
     VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
    [orgId, userId, task.projectId, task.id, type, JSON.stringify({ type, message: message ?? activityMessage(type, task) })],
  );
  const triggerEvent = workflowTriggerForTask(type, task.status);
  if (triggerEvent) {
    await enqueueWorkflowEvent(client, orgId, triggerEvent, {
      taskId: task.id,
      taskKey: task.key,
      taskTitle: task.title,
      projectId: task.projectId,
      assigneeId: task.assigneeId,
      dueDate: task.dueDate,
      version: task.version,
    });
  }
}

// List endpoint supports the UI filters and pagination.
tasksRouter.get('/', async (req, res) => {
  const orgId = String(res.locals.orgId);
  const auth = actor(res); const memberRole = role(res);
  const values: unknown[] = [orgId]; const where = ['t.org_id=$1'];
  const visibility = taskVisibilitySql(memberRole, '$2');
  if (visibility) { values.push(auth.userId); where.push(visibility); }
  const add = (sql: string, value: unknown) => { values.push(value); where.push(sql.replace('?', `$${values.length}`)); };
  if (typeof req.query.projectId === 'string') add('t.project_id=?', req.query.projectId);
  if (typeof req.query.status === 'string' && req.query.status !== 'all') add('t.status=?', req.query.status);
  if (typeof req.query.priority === 'string' && req.query.priority !== 'all') add('t.priority=?', req.query.priority);
  if (typeof req.query.assigneeId === 'string' && req.query.assigneeId === 'unassigned') where.push('t.assignee_id IS NULL');
  else if (typeof req.query.assigneeId === 'string' && !['all',''].includes(req.query.assigneeId)) add('t.assignee_id=?', req.query.assigneeId);
  if (typeof req.query.q === 'string' && req.query.q.trim()) add("(t.task_key ILIKE ? OR t.title ILIKE ? OR array_to_string(t.labels, ' ') ILIKE ?)", `%${req.query.q.trim()}%`);
  // Search clause has three placeholders; expand them without interpolating user content.
  const qIndex = where.length - 1;
  if (qIndex >= 0 && where[qIndex]?.includes('array_to_string')) {
    const param = values.length;
    where[qIndex] = `(t.task_key ILIKE $${param} OR t.title ILIKE $${param} OR array_to_string(t.labels, ' ') ILIKE $${param})`;
  }
  const page = Math.max(1, Number(req.query.page) || 1); const pageSize = Math.min(1000, Math.max(1, Number(req.query.pageSize) || 500));
  const sortCols: Record<string,string> = { position:'t.position', title:'t.title', priority:'t.priority', dueDate:'t.due_date', updatedAt:'t.updated_at' };
  const sort = sortCols[String(req.query.sort)] ?? 't.position'; const dir = req.query.dir === 'desc' ? 'DESC' : 'ASC';
  const clause = where.join(' AND ');
  const count = await pool.query(`SELECT count(*)::int AS total FROM tasks t JOIN projects p ON p.id=t.project_id AND p.org_id=t.org_id WHERE ${clause}`, values);
  const rows = await pool.query(`${taskSelect.replace('FROM tasks t', 'FROM tasks t JOIN projects p ON p.id=t.project_id AND p.org_id=t.org_id')} WHERE ${clause} ORDER BY ${sort} ${dir} NULLS LAST, t.created_at DESC LIMIT $${values.length+1} OFFSET $${values.length+2}`, [...values,pageSize,(page-1)*pageSize]);
  res.json({ items: rows.rows.map(taskDto), total: count.rows[0]!.total, page, pageSize });
});

tasksRouter.post('/', validateBody(createSchema), async (req, res) => {
  const orgId = String(res.locals.orgId); const auth = actor(res); const input = req.body as z.infer<typeof createSchema>;
  if (role(res) === 'auditor') throw new ApiError(403, 'TASK_FORBIDDEN', 'Auditors have read-only access.');
  const taskId = await withTransaction(async (client) => {
    const project = await client.query('SELECT id FROM projects WHERE id=$1 AND org_id=$2 AND status <> $3', [input.projectId,orgId,'archived']);
    if (!project.rowCount) throw new ApiError(422, 'INVALID_PROJECT', 'Choose an active project from this workspace.');
    await assertProjectAccess(orgId, auth.userId, role(res), input.projectId);
    if (input.assigneeId) {
      const member = await client.query('SELECT 1 FROM project_members WHERE org_id=$1 AND project_id=$2 AND user_id=$3', [orgId,input.projectId,input.assigneeId]);
      if (!member.rowCount) throw new ApiError(422, 'INVALID_ASSIGNEE', 'The assignee must be a member of the selected project.');
    }
    const prefix = `WS-${randomBytes(4).toString('hex').toUpperCase()}`;
    const pos = await client.query('SELECT COALESCE(max(position),0)+1000 AS position FROM tasks WHERE org_id=$1 AND project_id=$2 AND status=$3', [orgId,input.projectId,input.status]);
    const row = await client.query<{ id: string }>(
      `INSERT INTO tasks (org_id,project_id,task_key,title,description,status,priority,assignee_id,due_date,labels,position,created_by,completed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,CASE WHEN $13::text='done' THEN NOW() ELSE NULL END) RETURNING id`,
      [orgId,input.projectId,prefix,input.title,input.description,input.status,input.priority,input.assigneeId ?? null,toDatabaseDate(input.dueDate),input.labels,pos.rows[0]!.position,auth.userId,input.status],
    );
    const id = row.rows[0]!.id;
    const task = await loadTask(orgId,id,client);
    await insertActivity(client,orgId,auth.userId,task,'task.created');
    await client.query(`INSERT INTO audit_logs (org_id, actor_id, action, entity_type, entity_id, after_state) VALUES ($1,$2,'task.created','task',$3,$4::jsonb)`, [orgId,auth.userId,id,JSON.stringify(task)]);
    if (input.assigneeId && input.assigneeId !== auth.userId) {
      await client.query(`INSERT INTO notifications (org_id,user_id,title,body,target_path,dedupe_key) VALUES ($1,$2,'New assignment',$3,$4,$5) ON CONFLICT DO NOTHING`, [orgId,input.assigneeId,`${task.key} “${task.title}” was assigned to you.`,`/tasks?task=${id}`,`task-assigned:${id}:1`]);
    }
    return id;
  });
  res.status(201).json(await loadTask(orgId,taskId));
});

tasksRouter.get('/:taskId', async (req, res) => {
  const orgId = String(res.locals.orgId);
  const auth = actor(res);
  const task = await loadTask(orgId, String(req.params.taskId));
  await assertProjectAccess(orgId, auth.userId, role(res), task.projectId);
  res.json(task);
});

tasksRouter.patch('/:taskId', validateBody(patchSchema), async (req,res) => {
  const orgId=String(res.locals.orgId); const auth=actor(res); const id=String(req.params.taskId);
  const baseVersion=Number(req.header('if-match'));
  if (!Number.isInteger(baseVersion) || baseVersion < 1) throw new ApiError(428,'VERSION_REQUIRED','Send the task version in the If-Match header.');
  const input=req.body as z.infer<typeof patchSchema>;
  const result=await withTransaction(async(client)=>{
    const found=await client.query(`${taskSelect} WHERE t.id=$1 AND t.org_id=$2 FOR UPDATE`,[id,orgId]);
    if(!found.rows[0]) throw new ApiError(404,'TASK_NOT_FOUND','Task not found in this workspace.');
    const current=taskDto(found.rows[0]); await assertProjectAccess(orgId,auth.userId,role(res),current.projectId); await assertTaskWrite(orgId,auth.userId,role(res),current,'edit');
    if (role(res) === 'team_member' && Object.prototype.hasOwnProperty.call(input, 'assigneeId') && input.assigneeId !== current.assigneeId) throw new ApiError(403, 'TASK_REASSIGN_FORBIDDEN', 'Team members cannot reassign tasks. Ask a project manager to change the assignee.');
    if(current.version!==baseVersion) throw new ApiError(409,'TASK_VERSION_CONFLICT','This task was changed by someone else.',undefined,current);
    if(input.assigneeId){const member=await client.query('SELECT 1 FROM project_members WHERE org_id=$1 AND project_id=$2 AND user_id=$3',[orgId,current.projectId,input.assigneeId]); if(!member.rowCount) throw new ApiError(422,'INVALID_ASSIGNEE','The assignee must be a member of this project.');}
    const next={...current,...input};
    await client.query(
      `UPDATE tasks SET title=$3,description=$4,status=$5,priority=$6,assignee_id=$7,due_date=$8,labels=$9,completed_at=CASE WHEN $10::text='done' THEN COALESCE(completed_at,NOW()) ELSE NULL END,version=version+1,updated_at=NOW() WHERE id=$1 AND org_id=$2`,
      [id,orgId,next.title,next.description,next.status,next.priority,next.assigneeId,toDatabaseDate(next.dueDate),next.labels,next.status],
    );
    if(input.subtasks){
      const existing=await client.query<{ id: string }>('SELECT id::text FROM subtasks WHERE task_id=$1 AND org_id=$2',[id,orgId]);
      const validIds=new Set(existing.rows.map((row)=>row.id));
      const retainedIds=input.subtasks.filter((sub) => validIds.has(sub.id)).map((sub) => sub.id);
      await client.query('DELETE FROM subtasks WHERE task_id=$1 AND org_id=$2 AND NOT (id::text = ANY($3::text[]))',[id,orgId,retainedIds]);
      for(const sub of input.subtasks){
        if(validIds.has(sub.id)) await client.query('UPDATE subtasks SET title=$3,is_completed=$4 WHERE id=$1 AND org_id=$2',[sub.id,orgId,sub.title,sub.done]);
        else if(sub.title.trim()) await client.query('INSERT INTO subtasks (org_id,task_id,title,is_completed,created_by) VALUES ($1,$2,$3,$4,$5)',[orgId,id,sub.title,sub.done,auth.userId]);
      }
    }
    const updated=await loadTask(orgId,id,client);
    await insertActivity(client,orgId,auth.userId,updated,input.status && input.status!==current.status?'task.moved':'task.updated');
    await client.query(`INSERT INTO audit_logs (org_id,actor_id,action,entity_type,entity_id,before_state,after_state) VALUES ($1,$2,'task.updated','task',$3,$4::jsonb,$5::jsonb)`,[orgId,auth.userId,id,JSON.stringify(current),JSON.stringify(updated)]);
    if(input.assigneeId && input.assigneeId!==current.assigneeId && input.assigneeId!==auth.userId){
      await client.query(`INSERT INTO notifications (org_id,user_id,title,body,target_path,dedupe_key) VALUES ($1,$2,'New assignment',$3,$4,$5) ON CONFLICT DO NOTHING`,[orgId,input.assigneeId,`${updated.key} “${updated.title}” was assigned to you.`,`/tasks?task=${id}`,`task-assigned:${id}:${updated.version}`]);
    }
    return updated;
  });
  res.json(result);
});

tasksRouter.post('/:taskId/move', validateBody(z.object({status:z.enum(['backlog','todo','in_progress','in_review','done']),index:z.number().int().min(0).max(10000)})), async(req,res)=>{
  const orgId=String(res.locals.orgId); const auth=actor(res); const id=String(req.params.taskId); const baseVersion=Number(req.header('if-match'));
  if(!Number.isInteger(baseVersion)||baseVersion<1) throw new ApiError(428,'VERSION_REQUIRED','Send the task version in the If-Match header.');
  const task=await withTransaction(async(client)=>{
    const found=await client.query(`${taskSelect} WHERE t.id=$1 AND t.org_id=$2 FOR UPDATE`,[id,orgId]);
    if(!found.rows[0]) throw new ApiError(404,'TASK_NOT_FOUND','Task not found in this workspace.');
    const current=taskDto(found.rows[0]); await assertProjectAccess(orgId,auth.userId,role(res),current.projectId); await assertTaskWrite(orgId,auth.userId,role(res),current,'edit');
    if(current.version!==baseVersion) throw new ApiError(409,'TASK_VERSION_CONFLICT','This task was changed by someone else.',undefined,current);
    const from=current.status; const {status,index}=req.body as {status:string;index:number};
    const others=await client.query<{ id: string }>('SELECT id FROM tasks WHERE org_id=$1 AND project_id=$2 AND status=$3 AND id<>$4 ORDER BY position,id',[orgId,current.projectId,status,id]);
    const ids=others.rows.map((row)=>row.id); ids.splice(Math.max(0,Math.min(index,ids.length)),0,id);
    for(let i=0;i<ids.length;i++) await client.query(`UPDATE tasks SET completed_at=CASE WHEN $5::text='done' THEN COALESCE(completed_at,NOW()) ELSE NULL END,version=version+CASE WHEN status<>$3 OR position<>$4 THEN 1 ELSE 0 END,status=$3,position=$4,updated_at=CASE WHEN status<>$3 OR position<>$4 THEN NOW() ELSE updated_at END WHERE id=$1 AND org_id=$2`,[ids[i],orgId,status,(i+1)*1000,status]);
    const updated=await loadTask(orgId,id,client);
    if(from!==status) await insertActivity(client,orgId,auth.userId,updated,'task.moved');
    await client.query(`INSERT INTO audit_logs (org_id,actor_id,action,entity_type,entity_id,before_state,after_state) VALUES ($1,$2,'task.moved','task',$3,$4::jsonb,$5::jsonb)`,[orgId,auth.userId,id,JSON.stringify(current),JSON.stringify(updated)]);
    return updated;
  });
  res.json(task);
});

tasksRouter.delete('/:taskId', async(req,res)=>{
  const orgId=String(res.locals.orgId); const auth=actor(res); const id=String(req.params.taskId);
  const current=await loadTask(orgId,id); await assertProjectAccess(orgId,auth.userId,role(res),current.projectId); await assertTaskWrite(orgId,auth.userId,role(res),current,'delete');
  await withTransaction(async(client)=>{
    await client.query(`INSERT INTO audit_logs (org_id,actor_id,action,entity_type,entity_id,before_state) VALUES ($1,$2,'task.deleted','task',$3,$4::jsonb)`,[orgId,auth.userId,id,JSON.stringify(current)]);
    await client.query('DELETE FROM tasks WHERE id=$1 AND org_id=$2',[id,orgId]);
  });
  res.status(204).send();
});

tasksRouter.post('/:taskId/comments',validateBody(commentSchema),async(req,res)=>{
  const orgId=String(res.locals.orgId); const auth=actor(res); const id=String(req.params.taskId);
  const task=await loadTask(orgId,id); await assertProjectAccess(orgId,auth.userId,role(res),task.projectId); await assertTaskWrite(orgId,auth.userId,role(res),task,'comment');
  const input=req.body as z.infer<typeof commentSchema>;
  await withTransaction(async(client)=>{
    if(input.parentId){const parent=await client.query('SELECT 1 FROM comments WHERE id=$1 AND task_id=$2 AND org_id=$3',[input.parentId,id,orgId]);if(!parent.rowCount)throw new ApiError(422,'INVALID_PARENT_COMMENT','The parent comment does not belong to this task.');}
    await client.query('INSERT INTO comments (org_id,task_id,author_id,parent_comment_id,body) VALUES ($1,$2,$3,$4,$5)',[orgId,id,auth.userId,input.parentId??null,input.body]);
    await insertActivity(client,orgId,auth.userId,task,'task.commented');
    await client.query(`INSERT INTO audit_logs (org_id,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'comment.created','task',$3,$4::jsonb)`,[orgId,auth.userId,id,JSON.stringify({body:input.body})]);
  });
  res.json(await loadTask(orgId,id));
});
