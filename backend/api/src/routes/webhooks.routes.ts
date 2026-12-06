import { Router } from 'express';
import { pool } from '../db/pool';
import { env } from '../config/env';
import { ApiError } from '../middleware/api-error';
import { verifyWebhookSignature } from '../integrations/webhook-signature';

export const webhooksRouter = Router();
webhooksRouter.post('/events', async (req, res) => {
  if (!env.INBOUND_WEBHOOK_SECRET) throw new ApiError(503, 'WEBHOOK_NOT_CONFIGURED', 'Inbound webhook verification is not configured.');
  if (!Buffer.isBuffer(req.body)) throw new ApiError(400, 'WEBHOOK_BODY_INVALID', 'Expected an application/json webhook payload.');
  const body = req.body as Buffer;
  const signature = req.header('x-worksphere-signature');
  if (!verifyWebhookSignature(body, signature, env.INBOUND_WEBHOOK_SECRET)) throw new ApiError(401, 'WEBHOOK_SIGNATURE_INVALID', 'Webhook signature verification failed.');
  let payload: Record<string, unknown>;
  try { payload = JSON.parse(body.toString('utf8')) as Record<string, unknown>; }
  catch { throw new ApiError(400, 'WEBHOOK_JSON_INVALID', 'Webhook payload must be valid JSON.'); }
  const provider = String(req.header('x-webhook-provider') ?? 'external').trim().slice(0, 80);
  const eventId = String(payload.id ?? req.header('x-webhook-event-id') ?? '').trim();
  const eventType = String(payload.type ?? '').trim();
  if (!/^[A-Za-z0-9._:-]{1,200}$/.test(eventId) || !/^[A-Za-z0-9._:-]{1,160}$/.test(eventType)) {
    throw new ApiError(400, 'WEBHOOK_FIELDS_INVALID', 'Webhook payload must include a valid id and type.');
  }
  const result = await pool.query<{ id: string }>(
    `INSERT INTO webhook_events (provider,event_id,event_type,payload)
     VALUES ($1,$2,$3,$4::jsonb) ON CONFLICT (provider,event_id) DO NOTHING RETURNING id`,
    [provider, eventId, eventType, JSON.stringify(payload)],
  );
  res.status(200).json({ received: true, duplicate: result.rowCount === 0, eventId });
});
