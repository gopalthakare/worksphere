import { randomUUID } from 'node:crypto';
import express, { Router, type Response } from 'express';
import { pool } from '../db/pool';
import { authenticate, requireOrgMembership, requireOrgRole } from '../middleware/authenticate';
import { ApiError } from '../middleware/api-error';
import { env } from '../config/env';
import { assertProjectAccess, projectVisibilitySql } from '../middleware/access';
import { deleteObject, createDownloadUrl, uploadObject } from '../integrations/storage';

export const filesRouter = Router({ mergeParams: true });
filesRouter.use(authenticate, requireOrgMembership);

const allowedExtensions = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'zip', 'ppt', 'pptx']);
function cleanFileName(value: string): string {
  const name = value.replace(/[\\/\u0000-\u001f]/g, '_').trim().slice(0, 255);
  if (!name || name === '.' || name === '..') throw new ApiError(400, 'FILE_NAME_INVALID', 'Choose a valid file name.');
  const extension = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  if (!allowedExtensions.has(extension)) throw new ApiError(415, 'FILE_TYPE_NOT_ALLOWED', 'This file type is not allowed. Upload a document, spreadsheet, image, presentation or ZIP file.');
  return name;
}
function orgId(res: Response): string { return String(res.locals.orgId); }
function canWrite(res: Response): void {
  if (res.locals.orgRole === 'auditor') throw new ApiError(403, 'FILE_WRITE_FORBIDDEN', 'Auditors have read-only access to workspace files.');
}

filesRouter.get('/', async (_req, res) => {
  const auth = res.locals.auth as { userId: string };
  const role = res.locals.orgRole;
  const values: unknown[] = [orgId(res)];
  const visibility = projectVisibilitySql(role, '$2');
  const where = ['f.org_id=$1'];
  if (visibility) { values.push(auth.userId); where.push(visibility); }
  const result = await pool.query(
    `SELECT f.id,f.project_id,f.task_id,f.file_name,f.mime_type,f.byte_size,f.created_at,
            uploader.display_name AS uploader_name, p.name AS project_name,t.title AS task_title
       FROM stored_files f JOIN profiles uploader ON uploader.user_id=f.uploader_id
       LEFT JOIN projects p ON p.id=COALESCE(f.project_id,(SELECT task.project_id FROM tasks task WHERE task.id=f.task_id AND task.org_id=f.org_id)) AND p.org_id=f.org_id
       LEFT JOIN tasks t ON t.id=f.task_id AND t.org_id=f.org_id
      WHERE ${where.join(' AND ')} ORDER BY f.created_at DESC LIMIT 250`, values,
  );
  res.json(result.rows.map((row) => ({ id: row.id, projectId: row.project_id, taskId: row.task_id, fileName: row.file_name, mimeType: row.mime_type, byteSize: Number(row.byte_size), createdAt: new Date(row.created_at).toISOString(), uploaderName: row.uploader_name, projectName: row.project_name, taskTitle: row.task_title })));
});

filesRouter.post('/upload', requireOrgRole('owner', 'project_manager', 'team_member'), (req, res, next) => {
  canWrite(res);
  express.raw({ type: '*/*', limit: env.MAX_UPLOAD_BYTES })(req, res, next);
}, async (req, res) => {
  const org = orgId(res);
  const auth = res.locals.auth as { userId: string };
  const bytes = req.body;
  if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw new ApiError(400, 'FILE_EMPTY', 'Choose a non-empty file to upload.');
  if (bytes.length > env.MAX_UPLOAD_BYTES) throw new ApiError(413, 'FILE_TOO_LARGE', `Files must be ${Math.floor(env.MAX_UPLOAD_BYTES / (1024 * 1024))} MiB or smaller.`);
  let decodedFileName: string;
  try { decodedFileName = decodeURIComponent(String(req.header('x-file-name') ?? '')); }
  catch { throw new ApiError(400, 'FILE_NAME_INVALID', 'Choose a valid file name.'); }
  const fileName = cleanFileName(decodedFileName);
  const projectId = req.header('x-project-id') || null;
  const taskId = req.header('x-task-id') || null;
  if (!projectId && !taskId) throw new ApiError(400, 'FILE_SCOPE_REQUIRED', 'Choose a project or task for this file.');
  const userRole = res.locals.orgRole;
  if (projectId) await assertProjectAccess(org, auth.userId, userRole, projectId);
  if (taskId) {
    const found = await pool.query<{ project_id: string }>('SELECT project_id FROM tasks WHERE id=$1 AND org_id=$2', [taskId, org]);
    if (!found.rows[0]) throw new ApiError(404, 'TASK_NOT_FOUND', 'The selected task was not found in this workspace.');
    if (projectId && found.rows[0].project_id !== projectId) throw new ApiError(400, 'FILE_SCOPE_MISMATCH', 'The selected task does not belong to that project.');
    await assertProjectAccess(org, auth.userId, userRole, found.rows[0].project_id);
  }
  const mimeType = String(req.header('content-type') ?? 'application/octet-stream').split(';')[0]!.toLowerCase();
  if (mimeType === 'text/html' || mimeType === 'image/svg+xml' || mimeType.includes('javascript') || mimeType === 'application/x-msdownload') {
    throw new ApiError(415, 'FILE_TYPE_NOT_ALLOWED', 'This content type is not allowed.');
  }
  const id = randomUUID();
  const storagePath = `${org}/${id}/${fileName}`;
  await uploadObject(storagePath, bytes, mimeType);
  try {
    const inserted = await pool.query(
      `INSERT INTO stored_files (id,org_id,project_id,task_id,uploader_id,storage_path,file_name,mime_type,byte_size)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING id,project_id,task_id,file_name,mime_type,byte_size,created_at`,
      [id, org, projectId, taskId, auth.userId, storagePath, fileName, mimeType, bytes.length],
    );
    const row = inserted.rows[0]!;
    res.status(201).json({ id: row.id, projectId: row.project_id, taskId: row.task_id, fileName: row.file_name, mimeType: row.mime_type, byteSize: Number(row.byte_size), createdAt: new Date(row.created_at).toISOString() });
  } catch (error) {
    await deleteObject(storagePath).catch(() => undefined);
    throw error;
  }
});

filesRouter.get('/:fileId/download', async (req, res) => {
  const org = orgId(res);
  const auth = res.locals.auth as { userId: string };
  const result = await pool.query<{ storage_path: string; project_id: string | null; task_id: string | null }>('SELECT storage_path,project_id,task_id FROM stored_files WHERE id=$1 AND org_id=$2', [req.params.fileId, org]);
  const file = result.rows[0];
  if (!file) throw new ApiError(404, 'FILE_NOT_FOUND', 'This file was not found in the current workspace.');
  let projectId = file.project_id;
  if (!projectId && file.task_id) {
    const task = await pool.query<{ project_id: string }>('SELECT project_id FROM tasks WHERE id=$1 AND org_id=$2', [file.task_id, org]);
    projectId = task.rows[0]?.project_id ?? null;
  }
  if (!projectId) throw new ApiError(404, 'FILE_NOT_FOUND', 'The project associated with this file is no longer available.');
  await assertProjectAccess(org, auth.userId, res.locals.orgRole, projectId);
  res.json({ url: await createDownloadUrl(file.storage_path) });
});

filesRouter.delete('/:fileId', requireOrgRole('owner', 'project_manager', 'team_member'), async (req, res) => {
  canWrite(res);
  const org = orgId(res);
  const found = await pool.query<{ id: string; storage_path: string; uploader_id: string; project_id: string | null; task_id: string | null }>('SELECT id,storage_path,uploader_id,project_id,task_id FROM stored_files WHERE id=$1 AND org_id=$2', [req.params.fileId, org]);
  const file = found.rows[0];
  if (!file) throw new ApiError(404, 'FILE_NOT_FOUND', 'This file was not found in the current workspace.');
  const auth = res.locals.auth as { userId: string };
  let projectId = file.project_id;
  if (!projectId && file.task_id) {
    const task = await pool.query<{ project_id: string }>('SELECT project_id FROM tasks WHERE id=$1 AND org_id=$2', [file.task_id, org]);
    projectId = task.rows[0]?.project_id ?? null;
  }
  if (!projectId) throw new ApiError(404, 'FILE_NOT_FOUND', 'The project associated with this file is no longer available.');
  await assertProjectAccess(org, auth.userId, res.locals.orgRole, projectId);
  if (file.uploader_id !== auth.userId && !['owner', 'project_manager'].includes(res.locals.orgRole)) throw new ApiError(403, 'FILE_DELETE_FORBIDDEN', 'Only the uploader or a workspace manager can delete this file.');
  await deleteObject(file.storage_path);
  await pool.query('DELETE FROM stored_files WHERE id=$1 AND org_id=$2', [file.id, org]);
  res.status(204).send();
});
