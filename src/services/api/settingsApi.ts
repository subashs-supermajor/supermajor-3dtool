import { db } from '../db/database';
import { SystemSettings, SafeUser } from '../../types/auth';

export const settingsApi = {
  checkSuperAdmin(caller: SafeUser): void {
    if (caller.roleType !== 'SUPER_ADMIN') {
      throw new Error('Forbidden: Only Super Administrators can modify global system settings.');
    }
  },

  async getSettings(caller: SafeUser): Promise<SystemSettings> {
    return db.getSettings();
  },

  async updateSettings(caller: SafeUser, newSettings: SystemSettings): Promise<SystemSettings> {
    this.checkSuperAdmin(caller);
    db.saveSettings(newSettings);

    db.logEvent({
      userId: caller.id,
      userEmail: caller.email,
      userName: `${caller.firstName} ${caller.lastName}`,
      action: 'SETTINGS_UPDATED',
      resource: 'SystemSettings',
      ip: '127.0.0.1',
      device: 'Admin Console',
      status: 'SUCCESS',
      details: 'Updated global authentication and security policies.',
    });

    return newSettings;
  },
};
