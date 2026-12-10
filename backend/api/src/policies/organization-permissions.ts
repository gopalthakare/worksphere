import type { DbOrgRole } from '../middleware/authenticate';

export type AssignableOrgRole = Exclude<DbOrgRole, 'owner'>;

/** Owners can invite any non-owner role. Project managers can invite team members only. */
export function canInviteRole(actorRole: DbOrgRole, invitedRole: AssignableOrgRole): boolean {
  if (actorRole === 'owner') return true;
  return actorRole === 'project_manager' && invitedRole === 'team_member';
}

/** Workspace owner is the only role allowed to change another member's role. */
export function canChangeMemberRole(
  actorRole: DbOrgRole,
  actorId: string,
  targetId: string,
  currentRole: DbOrgRole,
  nextRole: AssignableOrgRole,
): boolean {
  void nextRole; // AssignableOrgRole already excludes owner.
  return actorRole === 'owner' && actorId !== targetId && currentRole !== 'owner';
}

/** Managers may remove team members; owners may remove any non-owner member. */
export function canRemoveMember(
  actorRole: DbOrgRole,
  actorId: string,
  targetId: string,
  targetRole: DbOrgRole,
): boolean {
  if (actorId === targetId || targetRole === 'owner') return false;
  if (actorRole === 'owner') return true;
  return actorRole === 'project_manager' && targetRole === 'team_member';
}

export function canRevokeInvitation(actorRole: DbOrgRole, invitationRole: AssignableOrgRole): boolean {
  if (actorRole === 'owner') return true;
  return actorRole === 'project_manager' && invitationRole === 'team_member';
}
