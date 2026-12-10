import { Router } from 'express';
import { pool } from '../db/pool';
import { authenticate, requireOrgMembership } from '../middleware/authenticate';
import { ApiError } from '../middleware/api-error';

export const notificationsRouter=Router({mergeParams:true});
notificationsRouter.use(authenticate,requireOrgMembership);
notificationsRouter.get('/',async(_req,res)=>{
 const auth=res.locals.auth as {userId:string};
 const rows=await pool.query('SELECT * FROM notifications WHERE org_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 100',[res.locals.orgId,auth.userId]);
 res.json(rows.rows.map(r=>({id:r.id,orgId:r.org_id,userId:r.user_id,category:r.dedupe_key?.startsWith('workflow-execution:')?'workflow':'assignment',title:r.title,body:r.body,read:!!r.read_at,createdAt:new Date(r.created_at).toISOString(),href:r.target_path??undefined})));
});
notificationsRouter.post('/read-all',async(_req,res)=>{
 const auth=res.locals.auth as {userId:string}; await pool.query('UPDATE notifications SET read_at=NOW() WHERE org_id=$1 AND user_id=$2 AND read_at IS NULL',[res.locals.orgId,auth.userId]);res.json({ok:true});
});
notificationsRouter.post('/:notificationId/read',async(req,res)=>{
 const auth=res.locals.auth as {userId:string};const result=await pool.query('UPDATE notifications SET read_at=COALESCE(read_at,NOW()) WHERE id=$1 AND org_id=$2 AND user_id=$3 RETURNING id',[req.params.notificationId,res.locals.orgId,auth.userId]);if(!result.rows[0])throw new ApiError(404,'NOTIFICATION_NOT_FOUND','Notification not found.');res.json({id:result.rows[0].id});
});
