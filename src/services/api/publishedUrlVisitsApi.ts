import { db } from '../db/database';
import { PublishedUrlVisit, SafeUser } from '../../types/auth';

export interface VisitFilters {
  search?: string;
  userId?: string;
  projectId?: string;
  startDate?: string;
  endDate?: string;
}

export const publishedUrlVisitsApi = {
  checkCanView(caller: SafeUser): void {
    if (caller.roleType !== 'SUPER_ADMIN' && caller.roleType !== 'ADMIN') {
      throw new Error('Forbidden: Only Administrators can view published URL visit history.');
    }
  },

  checkCanManage(caller: SafeUser): void {
    if (caller.roleType !== 'SUPER_ADMIN') {
      throw new Error('Forbidden: Only Super Administrators can edit or delete published URL visit records.');
    }
  },

  /**
   * Record one PublishedModelPage page-load. The visitor's identity comes
   * ENTIRELY from `authenticatedUser` — the app's own trusted auth/session
   * context (never from any other parameter) — so a caller cannot fabricate
   * a visit under someone else's userId/username/role. Every call creates a
   * brand-new record; there is intentionally no lookup-and-reuse by
   * userId+publishedUrl, so the same user opening the same project twice
   * produces two separate rows.
   */
  recordVisit(
    authenticatedUser: SafeUser,
    data: { projectId: string; projectName: string; publishedUrl: string }
  ): PublishedUrlVisit {
    const now = new Date().toISOString();
    return db.createPublishedUrlVisit({
      userId: authenticatedUser.id,
      username: authenticatedUser.username || authenticatedUser.email.split('@')[0],
      role: authenticatedUser.roleType,
      projectId: data.projectId,
      projectName: data.projectName,
      publishedUrl: data.publishedUrl,
      visitedAt: now,
    });
  },

  /** All visits across all users — Super Admin / Admin only. */
  listAllVisits(caller: SafeUser, filters: VisitFilters = {}): PublishedUrlVisit[] {
    this.checkCanView(caller);
    return this.applyFilters(db.getPublishedUrlVisits(), filters);
  },

  /** One user's visit history, for the User Directory activity panel. */
  listVisitsForUser(caller: SafeUser, userId: string): PublishedUrlVisit[] {
    this.checkCanView(caller);
    return db.getPublishedUrlVisits().filter((v) => v.userId === userId);
  },

  applyFilters(visits: PublishedUrlVisit[], filters: VisitFilters): PublishedUrlVisit[] {
    let out = visits;
    if (filters.userId) out = out.filter((v) => v.userId === filters.userId);
    if (filters.projectId) out = out.filter((v) => v.projectId === filters.projectId);
    if (filters.search) {
      const q = filters.search.toLowerCase().trim();
      out = out.filter(
        (v) =>
          v.username.toLowerCase().includes(q) ||
          v.projectName.toLowerCase().includes(q) ||
          v.publishedUrl.toLowerCase().includes(q)
      );
    }
    if (filters.startDate) {
      const start = new Date(filters.startDate).getTime();
      out = out.filter((v) => new Date(v.visitedAt).getTime() >= start);
    }
    if (filters.endDate) {
      const end = new Date(filters.endDate).getTime();
      out = out.filter((v) => new Date(v.visitedAt).getTime() <= end);
    }
    return out;
  },

  /**
   * Super Admin only. Only `projectName`/`publishedUrl` may be changed — id,
   * userId/username/role, projectId, visitedAt and createdAt are preserved
   * exactly as recorded; `updatedAt` is bumped to reflect the edit.
   */
  updateVisit(caller: SafeUser, id: string, patch: { projectName?: string; publishedUrl?: string }): PublishedUrlVisit {
    this.checkCanManage(caller);
    const updated = db.updatePublishedUrlVisit(id, patch);
    if (!updated) throw new Error('Published URL visit record not found.');
    return updated;
  },

  /**
   * Super Admin only. Removes ONLY this history record — never the published
   * project, its S3 files, the user's account, or any login/logout audit log.
   */
  deleteVisit(caller: SafeUser, id: string): boolean {
    this.checkCanManage(caller);
    const ok = db.deletePublishedUrlVisit(id);
    if (!ok) throw new Error('Published URL visit record not found.');
    return true;
  },
};
