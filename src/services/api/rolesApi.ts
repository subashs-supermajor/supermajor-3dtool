import { db } from '../db/database';
import { Role, RolePermissionsMap, SafeUser } from '../../types/auth';

export const rolesApi = {
  checkSuperAdmin(caller: SafeUser): void {
    if (caller.roleType !== 'SUPER_ADMIN') {
      throw new Error('Forbidden: Only Super Administrators can manage roles and global permissions.');
    }
  },

  async listRoles(caller: SafeUser): Promise<Role[]> {
    return db.getRoles();
  },

  async getRolePermissions(caller: SafeUser, roleId: string): Promise<RolePermissionsMap> {
    return db.getRolePermissions(roleId);
  },

  async updateRolePermissions(
    caller: SafeUser,
    roleId: string,
    permissions: RolePermissionsMap
  ): Promise<RolePermissionsMap> {
    this.checkSuperAdmin(caller);
    db.saveRolePermissions(roleId, permissions);

    const role = db.getRoleById(roleId);
    db.logEvent({
      userId: caller.id,
      userEmail: caller.email,
      userName: `${caller.firstName} ${caller.lastName}`,
      action: 'PERMISSIONS_CHANGED',
      resource: `Role: ${role?.name || roleId}`,
      resourceId: roleId,
      ip: '127.0.0.1',
      device: 'Admin Console',
      status: 'SUCCESS',
      details: `Updated granular permission matrix for role ${role?.name || roleId}.`,
    });

    return permissions;
  },

  async createRole(
    caller: SafeUser,
    data: { name: string; key: string; description: string; permissions: RolePermissionsMap }
  ): Promise<Role> {
    this.checkSuperAdmin(caller);
    const newRole: Role = {
      id: 'role_' + Date.now(),
      name: data.name.trim(),
      key: data.key.trim().toUpperCase(),
      description: data.description.trim(),
      isSystem: false,
      createdAt: new Date().toISOString(),
    };

    db.saveRole(newRole);
    db.saveRolePermissions(newRole.id, data.permissions);

    db.logEvent({
      userId: caller.id,
      userEmail: caller.email,
      userName: `${caller.firstName} ${caller.lastName}`,
      action: 'ROLE_CREATED',
      resource: `Role: ${newRole.id}`,
      resourceId: newRole.id,
      ip: '127.0.0.1',
      device: 'Admin Console',
      status: 'SUCCESS',
      details: `Created new custom role ${newRole.name} (${newRole.key}).`,
    });

    return newRole;
  },

  async deleteRole(caller: SafeUser, roleId: string): Promise<boolean> {
    this.checkSuperAdmin(caller);
    const role = db.getRoleById(roleId);
    if (!role) throw new Error('Role not found.');
    if (role.isSystem) {
      throw new Error('System-defined default roles cannot be deleted.');
    }

    db.deleteRole(roleId);
    return true;
  },

  async getUserPermissions(caller: SafeUser, userId: string): Promise<RolePermissionsMap> {
    return db.getUserPermissions(userId);
  },

  async updateUserPermissions(
    caller: SafeUser,
    userId: string,
    permissions: RolePermissionsMap
  ): Promise<RolePermissionsMap> {
    this.checkSuperAdmin(caller);
    db.saveUserPermissions(userId, permissions);

    const targetUser = db.getUserById(userId);
    db.logEvent({
      userId: caller.id,
      userEmail: caller.email,
      userName: `${caller.firstName} ${caller.lastName}`,
      action: 'PERMISSIONS_CHANGED',
      resource: `User: ${targetUser?.email || userId}`,
      resourceId: userId,
      ip: '127.0.0.1',
      device: 'Admin Console',
      status: 'SUCCESS',
      details: `Updated user-specific permission overrides for ${targetUser?.firstName} ${targetUser?.lastName} (${targetUser?.email}).`,
    });

    return permissions;
  },

  async resetUserPermissions(caller: SafeUser, userId: string): Promise<boolean> {
    this.checkSuperAdmin(caller);
    db.saveUserPermissions(userId, null);

    const targetUser = db.getUserById(userId);
    db.logEvent({
      userId: caller.id,
      userEmail: caller.email,
      userName: `${caller.firstName} ${caller.lastName}`,
      action: 'PERMISSIONS_CHANGED',
      resource: `User: ${targetUser?.email || userId}`,
      resourceId: userId,
      ip: '127.0.0.1',
      device: 'Admin Console',
      status: 'SUCCESS',
      details: `Reset user-specific permission overrides for ${targetUser?.firstName} ${targetUser?.lastName}, reverting to role baseline.`,
    });

    return true;
  },
};
