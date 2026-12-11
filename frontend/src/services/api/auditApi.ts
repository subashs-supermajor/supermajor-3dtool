import { db } from '../db/database';
import { AuditLog, SafeUser } from '../../types/auth';
import { canManageUser } from './usersApi';

export interface AuditLogFilters {
  search?: string;
  action?: string;
  status?: string;
  user?: string;
  role?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

export const auditApi = {
  /** Kept for exports and any other Super-Admin-only audit operation. */
  checkSuperAdmin(caller: SafeUser): void {
    if (caller.roleType !== 'SUPER_ADMIN') {
      throw new Error('Forbidden: Only Super Administrators can inspect security audit trails.');
    }
  },

  /** Viewing/filtering audit logs is available to both Super Admin and Admin. Normal users are always rejected. */
  checkCanView(caller: SafeUser): void {
    if (caller.roleType !== 'SUPER_ADMIN' && caller.roleType !== 'ADMIN') {
      throw new Error('Forbidden: Only Administrators can inspect security audit trails.');
    }
  },

  async listAuditLogs(caller: SafeUser, filters: AuditLogFilters = {}): Promise<{
    logs: AuditLog[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    this.checkCanView(caller);
    let logs = db.getAuditLogs();

    // An Admin sees their own events and those of the users they manage.
    if (caller.roleType !== 'SUPER_ADMIN') {
      const visibleIds = new Set([caller.id, ...db.getUsers().filter((u) => canManageUser(caller, u)).map((u) => u.id)]);
      logs = logs.filter((l) => Boolean(l.userId) && visibleIds.has(l.userId as string));
    }

    // Search query
    if (filters.search) {
      const q = filters.search.toLowerCase().trim();
      logs = logs.filter(
        (l) =>
          l.userEmail.toLowerCase().includes(q) ||
          l.userName.toLowerCase().includes(q) ||
          (l.username || '').toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          l.details.toLowerCase().includes(q) ||
          l.ip.includes(q)
      );
    }

    // Action filter
    if (filters.action && filters.action !== 'ALL') {
      logs = logs.filter((l) => l.action === filters.action);
    }

    // Status filter
    if (filters.status && filters.status !== 'ALL') {
      logs = logs.filter((l) => l.status === filters.status);
    }

    // Role filter
    if (filters.role && filters.role !== 'ALL') {
      logs = logs.filter((l) => l.role === filters.role);
    }

    // User filter
    if (filters.user && filters.user !== 'ALL') {
      logs = logs.filter(
        (l) =>
          l.userId === filters.user ||
          l.userEmail.toLowerCase() === filters.user!.toLowerCase() ||
          (l.username || '').toLowerCase() === filters.user!.toLowerCase()
      );
    }

    // Date filters
    if (filters.startDate) {
      const start = new Date(filters.startDate).getTime();
      logs = logs.filter((l) => new Date(l.timestamp).getTime() >= start);
    }
    if (filters.endDate) {
      const end = new Date(filters.endDate).getTime();
      logs = logs.filter((l) => new Date(l.timestamp).getTime() <= end);
    }

    // Newest activity first, regardless of storage order.
    logs = [...logs].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const total = logs.length;
    const page = filters.page || 1;
    const limit = filters.limit || 15;
    const totalPages = Math.ceil(total / limit) || 1;
    const paginated = logs.slice((page - 1) * limit, page * limit);

    return { logs: paginated, total, page, totalPages };
  },

  exportAuditLogsCsv(caller: SafeUser): string {
    this.checkSuperAdmin(caller);
    const logs = db.getAuditLogs();
    const headers = ['Timestamp', 'User Email', 'Username', 'User Name', 'Role', 'Action', 'Resource', 'IP Address', 'Device', 'Status', 'Details'];
    const rows = logs.map((l) => [
      l.timestamp,
      `"${l.userEmail}"`,
      `"${l.username || ''}"`,
      `"${l.userName}"`,
      l.role || '',
      l.action,
      `"${l.resource}"`,
      l.ip,
      `"${l.device}"`,
      l.status,
      `"${l.details.replace(/"/g, '""')}"`,
    ]);

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  },
};
