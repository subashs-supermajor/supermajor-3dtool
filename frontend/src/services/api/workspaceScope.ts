// What a Super Admin or Admin is allowed to see. Super Admins see the whole
// platform; an Admin sees themselves and the regular users of their workspace.
import { db, LiveProjectRecord } from '../db/database';
import { SafeUser, User, AuditLog } from '../../types/auth';
import { canManageUser } from './usersApi';

export function usersInScope(caller: SafeUser): User[] {
  const users = db.getUsers();
  if (caller.roleType === 'SUPER_ADMIN') return users;
  return users.filter((u) => u.id === caller.id || canManageUser(caller, u));
}

/** Published projects owned by someone in scope. */
export function liveProjectsInScope(caller: SafeUser): LiveProjectRecord[] {
  const all = db.getLiveProjects();
  if (caller.roleType === 'SUPER_ADMIN') return all;
  const scope = usersInScope(caller);
  const emails = new Set(scope.map((u) => u.email.toLowerCase()));
  const usernames = new Set(scope.map((u) => (u.username || '').toLowerCase()).filter(Boolean));
  return all.filter(
    (p) =>
      (p.ownerEmail && emails.has(p.ownerEmail.toLowerCase())) ||
      (!p.ownerEmail && p.ownerUsername && usernames.has(p.ownerUsername.toLowerCase()))
  );
}

/** Newest audit events by people in scope. */
export function recentActivityInScope(caller: SafeUser, limit = 5): AuditLog[] {
  const ids = new Set(usersInScope(caller).map((u) => u.id));
  return db
    .getAuditLogs()
    .filter((l) => l.userId && ids.has(l.userId))
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, limit);
}
