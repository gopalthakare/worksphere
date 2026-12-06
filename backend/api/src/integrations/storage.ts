import { env } from '../config/env';
import { ApiError } from '../middleware/api-error';

function configuration() {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.SUPABASE_STORAGE_BUCKET) {
    throw new ApiError(503, 'STORAGE_NOT_CONFIGURED', 'File storage is not configured. Contact the workspace administrator.');
  }
  return { base: env.SUPABASE_URL.replace(/\/$/, ''), key: env.SUPABASE_SERVICE_ROLE_KEY, bucket: env.SUPABASE_STORAGE_BUCKET };
}
function headers(key: string, contentType?: string) {
  return { apikey: key, Authorization: `Bearer ${key}`, ...(contentType ? { 'Content-Type': contentType } : {}) };
}
export async function uploadObject(path: string, bytes: Buffer, contentType: string): Promise<void> {
  const cfg = configuration();
  const response = await fetch(`${cfg.base}/storage/v1/object/${encodeURIComponent(cfg.bucket)}/${path.split('/').map(encodeURIComponent).join('/')}`, {
    method: 'POST', headers: { ...headers(cfg.key, contentType), 'x-upsert': 'false' }, body: new Uint8Array(bytes), signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new ApiError(response.status === 413 ? 413 : 502, 'STORAGE_UPLOAD_FAILED', 'The file could not be uploaded. Please try again.');
}
export async function createDownloadUrl(path: string): Promise<string> {
  const cfg = configuration();
  const response = await fetch(`${cfg.base}/storage/v1/object/sign/${encodeURIComponent(cfg.bucket)}/${path.split('/').map(encodeURIComponent).join('/')}`, {
    method: 'POST', headers: { ...headers(cfg.key), 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 300 }), signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new ApiError(502, 'STORAGE_DOWNLOAD_FAILED', 'A download link could not be created. Please try again.');
  const data = await response.json() as { signedURL?: string };
  if (!data.signedURL) throw new ApiError(502, 'STORAGE_DOWNLOAD_FAILED', 'A download link could not be created. Please try again.');
  return data.signedURL.startsWith('http') ? data.signedURL : `${cfg.base}/storage/v1${data.signedURL}`;
}
export async function deleteObject(path: string): Promise<void> {
  const cfg = configuration();
  const response = await fetch(`${cfg.base}/storage/v1/object/${encodeURIComponent(cfg.bucket)}`, {
    method: 'DELETE', headers: { ...headers(cfg.key), 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: [path] }), signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new ApiError(502, 'STORAGE_DELETE_FAILED', 'The file could not be deleted from storage. Please try again.');
}
