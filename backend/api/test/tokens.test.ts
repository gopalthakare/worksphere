import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../src/middleware/api-error';
import { createAccessToken, createRefreshToken, hashRefreshToken, verifyAccessToken } from '../src/auth/tokens';

test('access tokens can be verified and identify their subject', () => {
  const token = createAccessToken('user-test-1');
  const claims = verifyAccessToken(token);
  assert.equal(claims.sub, 'user-test-1');
  assert.equal(claims.iss, 'worksphere-api');
  assert.ok(claims.exp > claims.iat);
});

test('tampered access tokens are rejected with an authentication error', () => {
  const token = createAccessToken('user-test-1');
  const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;
  assert.throws(() => verifyAccessToken(tampered), (error: unknown) =>
    error instanceof ApiError && error.statusCode === 401 && error.code === 'AUTH_REQUIRED',
  );
});

test('refresh tokens are random and stored as one-way hashes', () => {
  const first = createRefreshToken();
  const second = createRefreshToken();
  assert.notEqual(first, second);
  assert.notEqual(hashRefreshToken(first), first);
  assert.equal(hashRefreshToken(first).length, 64);
});
