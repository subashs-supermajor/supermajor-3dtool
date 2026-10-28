import { db } from '../db/database';
import { hashPassword } from '../crypto/security';
import { User, SafeUser, UserStatus, RoleType } from '../../types/auth';

export interface UserFilters {
  search?: string;
  role?: string;
  status?: string;
  organization?: string;
  sortBy?: 'name' | 'email' | 'role' | 'created' | 'status';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export const usersApi = {
  // Server-side authorization check
  checkPermission(caller: SafeUser, action: 'view' | 'create' | 'edit' | 'delete'): void {
    if (caller.roleType === 'SUPER_ADMIN') return;
    const permissions = db.getUserPermissions(caller.id);
    if (!permissions.users.includes(action)) {
      throw new Error(`Unauthorized: User lacks '${action}' permission for users.`);
    }
  },

  async listUsers(caller: SafeUser, filters: UserFilters = {}): Promise<{
    users: SafeUser[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    this.checkPermission(caller, 'view');
    let users = db.getUsers();

    // Scoped restriction: Admins cannot see Super Admins unless Super Admin themselves
    if (caller.roleType === 'ADMIN') {
      users = users.filter((u) => u.roleType !== 'SUPER_ADMIN');
    }

    // Search filter
    if (filters.search) {
      const q = filters.search.toLowerCase().trim();
      users = users.filter(
        (u) =>
          u.firstName.toLowerCase().includes(q) ||
          u.lastName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.organizationName && u.organizationName.toLowerCase().includes(q))
      );
    }

    // Role filter
    if (filters.role && filters.role !== 'ALL') {
      users = users.filter((u) => u.roleType === filters.role || u.roleId === filters.role);
    }

    // Status filter
    if (filters.status && filters.status !== 'ALL') {
      users = users.filter((u) => u.status === filters.status);
    }

    // Organization filter
    if (filters.organization && filters.organization !== 'ALL') {
      users = users.filter((u) => u.organizationId === filters.organization || u.organizationName === filters.organization);
    }

    // Sort
    const sortBy = filters.sortBy || 'created';
    const sortOrder = filters.sortOrder || 'desc';
    users.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') cmp = `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`);
      else if (sortBy === 'email') cmp = a.email.localeCompare(b.email);
      else if (sortBy === 'role') cmp = a.roleType.localeCompare(b.roleType);
      else if (sortBy === 'status') cmp = a.status.localeCompare(b.status);
      else cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return sortOrder === 'desc' ? -cmp : cmp;
    });

    const total = users.length;
    const page = filters.page || 1;
    const limit = filters.limit || 10;
    const totalPages = Math.ceil(total / limit) || 1;
    const paginated = users.slice((page - 1) * limit, page * limit);

    const safeUsers = paginated.map(({ passwordHash: _, ...u }) => {
      if (caller.roleType !== 'SUPER_ADMIN') {
        const { plainPassword: __, ...nonSuper } = u;
        return nonSuper;
      }
      return u;
    });
    return { users: safeUsers, total, page, totalPages };
  },

  async createUser(caller: SafeUser, data: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
    password: string;
    roleType: RoleType;
    roleId?: string;
    organizationName?: string;
    jobTitle?: string;
    country?: string;
    status?: UserStatus;
  }): Promise<SafeUser> {
    this.checkPermission(caller, 'create');

    // Admin cannot create Super Admin
    if (caller.roleType === 'ADMIN' && data.roleType === 'SUPER_ADMIN') {
      throw new Error('Forbidden: Admins cannot create Super Admin accounts.');
    }

    const existing = db.getUserByEmail(data.email);
    if (existing) {
      throw new Error('A user with this email address already exists.');
    }

    const passwordHash = await hashPassword(data.password);
    const userId = 'usr_' + Date.now();
    const roleId = data.roleId || (data.roleType === 'SUPER_ADMIN' ? 'role_super_admin' : data.roleType === 'ADMIN' ? 'role_admin' : 'role_user');

    // Generate unique sanitized username derived from email prefix
    const baseUsername = data.email.split('@')[0].toLowerCase().replace(/[^a-z0-9-]/g, '') || 'user';
    let uniqueUsername = baseUsername;
    let uCounter = 2;
    while (db.getUserByUsername(uniqueUsername)) {
      uniqueUsername = `${baseUsername}-${uCounter}`;
      uCounter++;
    }

    const newUser: User = {
      id: userId,
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      email: data.email.trim().toLowerCase(),
      username: uniqueUsername,
      phone: data.phone?.trim(),
      passwordHash,
      plainPassword: data.password,
      roleId,
      roleType: data.roleType,
      organizationName: data.organizationName || caller.organizationName || 'Aerobar Studios',
      jobTitle: data.jobTitle || 'Team Member',
      country: data.country || 'United States',
      status: data.status || 'ACTIVE',
      emailVerified: true,
      mfaEnabled: false,
      failedLoginAttempts: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.saveUser(newUser);

    db.logEvent({
      userId: caller.id,
      userEmail: caller.email,
      userName: `${caller.firstName} ${caller.lastName}`,
      action: 'USER_CREATED',
      resource: `User: ${newUser.id}`,
      resourceId: newUser.id,
      ip: '127.0.0.1',
      device: 'Admin Console',
      status: 'SUCCESS',
      details: `Created new user ${newUser.email} with role ${newUser.roleType}.`,
    });

    const { passwordHash: _, ...safeUser } = newUser;
    if (caller.roleType !== 'SUPER_ADMIN') {
      delete (safeUser as any).plainPassword;
    }
    return safeUser;
  },

  async updateUser(caller: SafeUser, userId: string, data: Partial<User>): Promise<SafeUser> {
    this.checkPermission(caller, 'edit');
    const target = db.getUserById(userId);
    if (!target) throw new Error('User not found.');

    // Security check: Admin cannot modify Super Admin
    if (caller.roleType === 'ADMIN' && target.roleType === 'SUPER_ADMIN') {
      throw new Error('Forbidden: Admins cannot modify Super Admin accounts.');
    }

    if (caller.roleType === 'ADMIN' && data.roleType === 'SUPER_ADMIN') {
      throw new Error('Forbidden: Admins cannot escalate a user to Super Admin.');
    }

    const updatedUser: User = {
      ...target,
      ...data,
      id: target.id,
      passwordHash: target.passwordHash, // prevent direct password overwrite here
      plainPassword: target.plainPassword,
      updatedAt: new Date().toISOString(),
    };

    db.saveUser(updatedUser);

    db.logEvent({
      userId: caller.id,
      userEmail: caller.email,
      userName: `${caller.firstName} ${caller.lastName}`,
      action: 'USER_UPDATED',
      resource: `User: ${userId}`,
      resourceId: userId,
      ip: '127.0.0.1',
      device: 'Admin Console',
      status: 'SUCCESS',
      details: `Updated details for ${target.email}.`,
    });

    const { passwordHash: _, ...safeUser } = updatedUser;
    if (caller.roleType !== 'SUPER_ADMIN') {
      delete (safeUser as any).plainPassword;
    }
    return safeUser;
  },

  async setUserStatus(caller: SafeUser, userId: string, status: UserStatus): Promise<SafeUser> {
    this.checkPermission(caller, 'edit');
    const target = db.getUserById(userId);
    if (!target) throw new Error('User not found.');

    if (caller.roleType === 'ADMIN' && target.roleType === 'SUPER_ADMIN') {
      throw new Error('Forbidden: Admins cannot suspend or modify Super Admins.');
    }

    if (caller.id === userId && status !== 'ACTIVE') {
      throw new Error('Cannot change status of your own active account.');
    }

    target.status = status;
    if (status === 'ACTIVE') {
      target.failedLoginAttempts = 0;
      target.lockedUntil = null;
    }
    db.saveUser(target);

    if (status === 'SUSPENDED' || status === 'LOCKED') {
      db.revokeAllUserSessions(userId);
    }

    db.logEvent({
      userId: caller.id,
      userEmail: caller.email,
      userName: `${caller.firstName} ${caller.lastName}`,
      action: status === 'SUSPENDED' ? 'USER_SUSPENDED' : status === 'ACTIVE' ? 'USER_ACTIVATED' : 'USER_UPDATED',
      resource: `User: ${userId}`,
      resourceId: userId,
      ip: '127.0.0.1',
      device: 'Admin Console',
      status: 'SUCCESS',
      details: `Changed status of ${target.email} to ${status}.`,
    });

    const { passwordHash: _, ...safeUser } = target;
    if (caller.roleType !== 'SUPER_ADMIN') {
      delete (safeUser as any).plainPassword;
    }
    return safeUser;
  },

  async resetUserPassword(caller: SafeUser, userId: string, newPass: string): Promise<void> {
    this.checkPermission(caller, 'edit');
    const target = db.getUserById(userId);
    if (!target) throw new Error('User not found.');

    if (caller.roleType === 'ADMIN' && target.roleType === 'SUPER_ADMIN') {
      throw new Error('Forbidden: Admins cannot reset Super Admin passwords.');
    }

    target.passwordHash = await hashPassword(newPass);
    target.plainPassword = newPass;
    target.failedLoginAttempts = 0;
    target.lockedUntil = null;
    db.saveUser(target);
    db.revokeAllUserSessions(userId);

    db.logEvent({
      userId: caller.id,
      userEmail: caller.email,
      userName: `${caller.firstName} ${caller.lastName}`,
      action: 'PASSWORD_RESET_SUCCESS',
      resource: `User: ${userId}`,
      resourceId: userId,
      ip: '127.0.0.1',
      device: 'Admin Console',
      status: 'SUCCESS',
      details: `Administrator manually reset password for ${target.email}.`,
    });
  },

  async deleteUser(caller: SafeUser, userId: string): Promise<boolean> {
    this.checkPermission(caller, 'delete');
    const target = db.getUserById(userId);
    if (!target) throw new Error('User not found.');

    if (target.roleType === 'SUPER_ADMIN') {
      throw new Error('Forbidden: Super Administrator accounts cannot be deleted.');
    }

    if (caller.id === userId) {
      throw new Error('Cannot delete your own active account.');
    }

    db.deleteUser(userId);
    db.revokeAllUserSessions(userId);

    db.logEvent({
      userId: caller.id,
      userEmail: caller.email,
      userName: `${caller.firstName} ${caller.lastName}`,
      action: 'USER_DELETED',
      resource: `User: ${userId}`,
      resourceId: userId,
      ip: '127.0.0.1',
      device: 'Admin Console',
      status: 'SUCCESS',
      details: `Deleted user account ${target.email}.`,
    });

    return true;
  },

  exportUsersCsv(caller: SafeUser): string {
    this.checkPermission(caller, 'export');
    let users = db.getUsers();
    if (caller.roleType === 'ADMIN') {
      users = users.filter((u) => u.roleType !== 'SUPER_ADMIN');
    }

    const isSuper = caller.roleType === 'SUPER_ADMIN';
    const headers = isSuper
      ? ['ID', 'First Name', 'Last Name', 'Email', 'Role', 'Password', 'Organization', 'Status', 'Email Verified', 'Created At']
      : ['ID', 'First Name', 'Last Name', 'Email', 'Role', 'Organization', 'Status', 'Email Verified', 'Created At'];

    const rows = users.map((u) => {
      const row = [
        u.id,
        `"${u.firstName}"`,
        `"${u.lastName}"`,
        `"${u.email}"`,
        u.roleType,
      ];
      if (isSuper) {
        row.push(`"${u.plainPassword || ''}"`);
      }
      row.push(
        `"${u.organizationName || ''}"`,
        u.status,
        u.emailVerified ? 'Yes' : 'No',
        u.createdAt
      );
      return row;
    });

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  },
};
