// Password rules set by the Super Admin (System Settings → Authentication).
import { db } from '../db/database';

/** Why a password breaks the platform's password rules, or null when it is allowed. */
export function passwordPolicyError(password: string): string | null {
  const rules = db.getSettings().authentication;
  const missing: string[] = [];
  const min = Math.max(1, rules.passwordMinLength || 8);
  if (password.length < min) missing.push(`at least ${min} characters`);
  if (rules.requireUppercase && !/[A-Z]/.test(password)) missing.push('an uppercase letter');
  if (rules.requireLowercase && !/[a-z]/.test(password)) missing.push('a lowercase letter');
  if (rules.requireNumbers && !/[0-9]/.test(password)) missing.push('a number');
  if (rules.requireSpecialChars && !/[^A-Za-z0-9]/.test(password)) missing.push('a special character');
  return missing.length ? `Password needs ${missing.join(', ')}.` : null;
}
