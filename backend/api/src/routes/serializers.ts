import type { DbOrgRole } from '../middleware/authenticate';

export const roleToUi = (role: DbOrgRole) => role === 'owner' ? 'org_owner' : role;
export const hueFor = (id: string) => [...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 360, 7);
export const titleFor = (role: DbOrgRole) => ({ owner: 'Workspace owner', project_manager: 'Project manager', team_member: 'Team member', auditor: 'Auditor' })[role];

export function userDto(row: { id: string; email: string; display_name: string; role: DbOrgRole }) {
  return { id: row.id, email: row.email, name: row.display_name, title: titleFor(row.role), role: roleToUi(row.role), hue: hueFor(row.id) };
}

export function organizationDto(row: { id: string; name: string; slug: string; created_at: Date | string; member_ids?: string[] }) {
  return { id: row.id, name: row.name, slug: row.slug, plan: 'Starter' as const, createdAt: new Date(row.created_at).toISOString(), memberIds: row.member_ids ?? [] };
}

export function projectDto(row: any) {
  const total = Number(row.total_tasks ?? 0);
  const done = Number(row.done_tasks ?? 0);
  return {
    id: row.id, orgId: row.org_id, name: row.name, description: row.description ?? '',
    ownerId: row.owner_id, memberIds: row.member_ids ?? [row.owner_id],
    status: row.status, priority: row.priority ?? 'medium',
    startDate: row.start_date ? new Date(row.start_date).toISOString() : '',
    dueDate: row.due_date ? new Date(row.due_date).toISOString() : '',
    createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString(),
    stats: { total, done, overdue: Number(row.overdue_tasks ?? 0), progress: total ? Math.round((done / total) * 100) : 0 },
  };
}

export function taskDto(row: any) {
  return {
    id: row.id, key: row.task_key, orgId: row.org_id, projectId: row.project_id,
    title: row.title, description: row.description ?? '', status: row.status, priority: row.priority,
    assigneeId: row.assignee_id, reporterId: row.created_by,
    dueDate: row.due_date ? new Date(row.due_date).toISOString() : null,
    labels: row.labels ?? [],
    subtasks: (row.subtasks ?? []).map((item: any) => ({ id: item.id, title: item.title, done: Boolean(item.done) })),
    comments: (row.comments ?? []).map((item: any) => ({
      id: item.id, authorId: item.authorId ?? item.author_id, body: item.body,
      createdAt: new Date(item.createdAt ?? item.created_at).toISOString(),
      parentId: item.parentId ?? item.parent_comment_id ?? null, mentions: item.mentions ?? [],
    })),
    position: Number(row.position), version: Number(row.version),
    createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString(),
  };
}
