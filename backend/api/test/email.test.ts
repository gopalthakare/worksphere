import assert from 'node:assert/strict';
import test from 'node:test';
import { sendEmailWithConfig } from '../src/integrations/email';

const message = {
  to: 'person@example.test',
  subject: 'WorkSphere notification',
  html: '<p>Hello</p>',
  text: 'Hello',
};

test('email delivery reports not_configured without contacting the provider', async () => {
  let called = false;
  const result = await sendEmailWithConfig(message, {
    apiKey: '',
    from: 'WorkSphere <noreply@example.test>',
    fetcher: async () => { called = true; return new Response(null, { status: 200 }); },
  });
  assert.equal(result, 'not_configured');
  assert.equal(called, false);
});

test('email delivery returns sent for a successful provider response', async () => {
  const result = await sendEmailWithConfig(message, {
    apiKey: 'test-only-secret',
    from: 'WorkSphere <noreply@example.test>',
    fetcher: async (_url, init) => {
      assert.equal(init?.method, 'POST');
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer test-only-secret');
      return new Response('{}', { status: 200 });
    },
  });
  assert.equal(result, 'sent');
});

test('email provider rejection fails closed without exposing provider response details', async () => {
  const originalError = console.error;
  const logged: string[] = [];
  console.error = (...args: unknown[]) => { logged.push(args.map(String).join(' ')); };
  try {
    const result = await sendEmailWithConfig(message, {
      apiKey: 'test-only-secret',
      from: 'WorkSphere <noreply@example.test>',
      fetcher: async () => new Response('recipient private diagnostic', { status: 503 }),
    });
    assert.equal(result, 'failed');
    assert.equal(logged.join('\n').includes('recipient private diagnostic'), false);
    assert.equal(logged.join('\n').includes('test-only-secret'), false);
  } finally {
    console.error = originalError;
  }
});

test('network failures return failed rather than leaking provider exceptions', async () => {
  const originalError = console.error;
  const logged: string[] = [];
  console.error = (...args: unknown[]) => { logged.push(args.map(String).join(' ')); };
  try {
    const result = await sendEmailWithConfig(message, {
      apiKey: 'test-only-secret',
      from: 'WorkSphere <noreply@example.test>',
      fetcher: async () => { throw new Error('request failed with https://private-provider.example/token'); },
    });
    assert.equal(result, 'failed');
    assert.equal(logged.join('\n').includes('private-provider'), false);
  } finally {
    console.error = originalError;
  }
});
