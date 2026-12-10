// When an account must set up two-factor authentication before using the app.
import { db } from '../db/database';

/** The path accounts are sent to for setting up 2FA. */
export const MFA_SETUP_PATH = '/profile?tab=security&setup2fa=1';

/** Admins and super admins sign in without two-factor authentication. */
export function isAdminRole(roleType?: string): boolean {
  return roleType === 'SUPER_ADMIN' || roleType === 'ADMIN';
}

/** No role is required to use 2FA any more (it was required for admins before). */
export function isMfaRequiredByPolicy(_user?: { roleType?: string } | null): boolean {
  return false;
}

/**
 * True when the account has to set up an authenticator first: 2FA was switched
 * on before codes were really checked, and it has no authenticator set up yet.
 * Never for admins and super admins.
 */
export function mfaSetupRequired(user?: { id: string } | null): boolean {
  if (!user) return false;
  const stored = db.getUserById(user.id);
  if (!stored || stored.mfaSecret || isAdminRole(stored.roleType)) return false;
  return stored.mfaEnabled;
}
