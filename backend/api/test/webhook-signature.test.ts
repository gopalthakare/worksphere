import test from 'node:test';
import assert from 'node:assert/strict';
import { signWebhookBody, verifyWebhookSignature } from '../src/integrations/webhook-signature';

const secret = 'assessment08-test-secret-that-is-long-enough';
const body = Buffer.from(JSON.stringify({ id: 'evt_123', type: 'task.updated', data: { taskId: 'task-1' } }));

test('webhook signature accepts the exact signed request body', () => {
  const signature = signWebhookBody(body, secret);
  assert.equal(verifyWebhookSignature(body, signature, secret), true);
});

test('webhook signature rejects a changed body', () => {
  const signature = signWebhookBody(body, secret);
  assert.equal(verifyWebhookSignature(Buffer.from(`${body.toString()} `), signature, secret), false);
});

test('webhook signature rejects missing, malformed and wrong signatures', () => {
  assert.equal(verifyWebhookSignature(body, undefined, secret), false);
  assert.equal(verifyWebhookSignature(body, 'not-a-signature', secret), false);
  assert.equal(verifyWebhookSignature(body, '0'.repeat(64), secret), false);
});

test('webhook signature is bound to the configured secret', () => {
  const signature = signWebhookBody(body, secret);
  assert.equal(verifyWebhookSignature(body, signature, 'another-secret-that-is-different'), false);
});
