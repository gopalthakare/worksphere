import { Router } from 'express';
import { pool } from '../db/pool';
import { authenticate, requireOrgMembership } from '../middleware/authenticate';
import { organizationDto } from './serializers';
import { ApiError } from '../middleware/api-error';

export const organizationsRouter = Router();
organizationsRouter.use(authenticate);
organizationsRouter.get('/', async (_req, res) => {
  const auth = res.locals.auth as { userId: string };
  const result = await pool.query(
    `SELECT o.id, o.name, o.slug, o.created_at,
            ARRAY(SELECT m2.user_id FROM memberships m2 WHERE m2.org_id = o.id ORDER BY m2.joined_at) AS member_ids
       FROM organizations o JOIN memberships m ON m.org_id = o.id
      WHERE m.user_id = $1 AND o.status = 'active'
      ORDER BY o.created_at ASC`, [auth.userId],
  );
  res.json(result.rows.map(organizationDto));
});
organizationsRouter.get('/:orgId', requireOrgMembership, async (req, res) => {
  const auth = res.locals.auth as { userId: string };
  const result = await pool.query(
    `SELECT o.id, o.name, o.slug, o.created_at,
            ARRAY(SELECT m2.user_id FROM memberships m2 WHERE m2.org_id = o.id ORDER BY m2.joined_at) AS member_ids
       FROM organizations o WHERE o.id = $1`, [req.params.orgId],
  );
  if (!result.rows[0]) throw new ApiError(404, 'ORG_NOT_FOUND', 'Workspace not found.');
  res.json(organizationDto(result.rows[0]));
});
