import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env';
import { ApiError } from '../middleware/api-error';

export interface AccessClaims { sub: string; iat: number; exp: number; iss: 'worksphere-api' }
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

export function createAccessToken(userId: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({ sub: userId, iat: now, exp: now + env.JWT_ACCESS_TTL_SECONDS, iss: 'worksphere-api' });
  const unsigned = `${header}.${payload}`;
  const signature = createHmac('sha256', env.JWT_ACCESS_SECRET).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

export function verifyAccessToken(token: string): AccessClaims {
  const parts = token.split('.');
  if (parts.length !== 3) throw new ApiError(401, 'AUTH_REQUIRED', 'Your session is invalid. Please sign in again.');
  const [header, payload, signature] = parts as [string, string, string];
  const expected = createHmac('sha256', env.JWT_ACCESS_SECRET).update(`${header}.${payload}`).digest();
  let actual: Buffer;
  try { actual = Buffer.from(signature, 'base64url'); } catch { throw new ApiError(401, 'AUTH_REQUIRED', 'Your session is invalid. Please sign in again.'); }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new ApiError(401, 'AUTH_REQUIRED', 'Your session is invalid. Please sign in again.');
  }
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as AccessClaims;
    if (!claims.sub || claims.iss !== 'worksphere-api' || !Number.isFinite(claims.exp) || claims.exp <= Math.floor(Date.now() / 1000)) {
      throw new Error('Invalid claims');
    }
    return claims;
  } catch {
    throw new ApiError(401, 'AUTH_REQUIRED', 'Your session has expired. Please sign in again.');
  }
}

export function createRefreshToken(): string { return randomBytes(48).toString('base64url'); }
export function hashRefreshToken(token: string): string { return createHash('sha256').update(token).digest('hex'); }
