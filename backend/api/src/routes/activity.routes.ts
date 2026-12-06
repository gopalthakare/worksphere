import { Router } from 'express';
import { pool } from '../db/pool';
import { authenticate, requireOrgMembership } from '../middleware/authenticate';
import { projectVisibilitySql } from '../middleware/access';

export const activityRouter = Router({mergeParams:true});
activityRouter.use(authenticate,requireOrgMembership);
activityRouter.get('/',async(req,res)=>{
 const values:unknown[]=[res.locals.orgId]; const where=['a.org_id=$1'];
 const auth=res.locals.auth as {userId:string}; const memberRole=res.locals.orgRole as 'owner'|'project_manager'|'team_member'|'auditor';
 const visibility=projectVisibilitySql(memberRole,'$2'); if(visibility){values.push(auth.userId);where.push(`(a.project_id IS NULL OR EXISTS (SELECT 1 FROM projects p WHERE p.id=a.project_id AND p.org_id=a.org_id AND ${visibility}))`);}
 if(typeof req.query.projectId==='string'){values.push(req.query.projectId);where.push(`a.project_id=$${values.length}`);}
 if(typeof req.query.taskId==='string'){values.push(req.query.taskId);where.push(`a.task_id=$${values.length}`);}
 if(req.query.securityOnly==='true')where.push("(a.event_type LIKE 'auth.%' OR a.event_type='member.joined')");
 const limit=Math.min(100,Math.max(1,Number(req.query.limit)||30));
 const rows=await pool.query(`SELECT a.*,p.display_name FROM activity_events a LEFT JOIN profiles p ON p.user_id=a.actor_id WHERE ${where.join(' AND ')} ORDER BY a.created_at DESC LIMIT $${values.length+1}`,[...values,limit]);
 res.json(rows.rows.map(r=>({id:r.id,orgId:r.org_id,projectId:r.project_id??undefined,taskId:r.task_id??undefined,actorId:r.actor_id,type:r.event_type,message:r.details?.message??r.event_type,createdAt:new Date(r.created_at).toISOString()})));
});
