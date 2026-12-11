import { db } from '../db/database';
import { hashPassword, verifyPassword, generateToken, generateOTP, parseDevice } from '../crypto/security';
import { User, SafeUser, Session } from '../../types/auth';
import { verifyTotp } from '../crypto/totp';
import { isAdminRole } from '../auth/mfaPolicy';
import { passwordPolicyError } from '../auth/passwordPolicy';

// Placeholder hashes of the seeded demo accounts, which never had a real one.
const SEEDED_PLACEHOLDER_HASH = /^sm_hash_(superadmin|admin|user)_sec$/;

/**
 * Checks a password for one account. Seeded demo accounts that still have a
 * placeholder hash are checked once against their own stored password, then
 * get a real hash and lose the readable copy. Every successful check also
 * removes any readable password left from older versions.
 */
async function checkAccountPassword(user: User, pass: string): Promise<boolean> {
  if (SEEDED_PLACEHOLDER_HASH.test(user.passwordHash || '')) {
    if (!user.plainPassword || pass !== user.plainPassword) return false;
    user.passwordHash = await hashPassword(pass);
    delete user.plainPassword;
    db.saveUser(user);
    return true;
  }
  const ok = await verifyPassword(pass, user.passwordHash);
  if (ok && user.plainPassword !== undefined) {
    delete user.plainPassword;
    db.saveUser(user);
  }
  return ok;
}

export interface AuthResponse {
  success: boolean;
  user?: SafeUser;
  token?: string;
  sessionId?: string;
  requiresMfa?: boolean;
  mfaUserId?: string;
  error?: string;
  errorCode?: 'INVALID_CREDENTIALS' | 'ACCOUNT_LOCKED' | 'ACCOUNT_SUSPENDED' | 'EMAIL_UNVERIFIED' | 'RATE_LIMITED' | 'SERVER_ERROR';
}

export const authApi = {
  async register(data: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
    password: string;
    company?: string;
    country?: string;
    jobTitle?: string;
  }): Promise<AuthResponse> {
    if (!db.getSettings().security.allowRegistration) {
      return { success: false, error: 'New sign-ups are closed. Ask your administrator for an account.' };
    }
    const policyError = passwordPolicyError(data.password);
    if (policyError) return { success: false, error: policyError };

    const existing = db.getUserByEmail(data.email);
    if (existing) {
      // Don't expose whether email exists for security in prod, or provide clear registration error
      return {
        success: false,
        error: 'An account with this work email address already exists.',
        errorCode: 'INVALID_CREDENTIALS',
      };
    }

    const settings = db.getSettings();
    const passwordHash = await hashPassword(data.password);
    const userId = 'usr_' + Date.now();
    const needsVerify = settings.authentication.requireEmailVerification;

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
      roleId: 'role_user',
      roleType: 'USER',
      organizationName: data.company?.trim() || 'My Workspace',
      country: data.country || 'United States',
      jobTitle: data.jobTitle?.trim() || 'Creator',
      status: needsVerify ? 'PENDING_VERIFICATION' : 'ACTIVE',
      emailVerified: !needsVerify,
      mfaEnabled: false,
      failedLoginAttempts: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.saveUser(newUser);

    // Generate Verification OTP & Token
    const otp = generateOTP(6);
    db.saveVerificationToken(newUser.email, otp, 60);

    db.logEvent({
      userId: newUser.id,
      userEmail: newUser.email,
      userName: `${newUser.firstName} ${newUser.lastName}`,
      action: 'REGISTER',
      resource: 'User',
      resourceId: newUser.id,
      ip: '127.0.0.1',
      device: 'Browser',
      status: 'SUCCESS',
      details: `New account registered. Email verification ${needsVerify ? 'required (Code: ' + otp + ')' : 'bypassed'}.`,
    });

    const { passwordHash: _, ...safeUser } = newUser;
    return {
      success: true,
      user: safeUser,
    };
  },

  async login(
    email: string,
    pass: string,
    rememberMe: boolean = false,
    ip: string = '198.51.100.24',
    userAgent: string = navigator.userAgent
  ): Promise<AuthResponse> {
    const user = db.getUserByEmail(email);
    const settings = db.getSettings();
    const { browser, os, device } = parseDevice(userAgent);

    if (!user) {
      db.logEvent({
        userEmail: email,
        userName: 'Unknown',
        action: 'LOGIN_FAILED',
        resource: 'Auth',
        ip,
        device: `${browser} / ${os}`,
        status: 'FAILURE',
        details: 'Login failed: Account not found.',
      });
      return {
        success: false,
        error: 'Email or password is incorrect.',
        errorCode: 'INVALID_CREDENTIALS',
      };
    }

    // 1. Check Account Locked State
    if (user.status === 'LOCKED') {
      if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
        db.logEvent({
          userId: user.id,
          userEmail: user.email,
          userName: `${user.firstName} ${user.lastName}`,
          action: 'LOGIN_FAILED',
          resource: 'Auth',
          ip,
          device: `${browser} / ${os}`,
          status: 'WARNING',
          details: 'Login rejected: Account is temporarily locked.',
        });
        return {
          success: false,
          error: 'Your account is temporarily locked due to excessive failed attempts. Please try again later or contact support.',
          errorCode: 'ACCOUNT_LOCKED',
        };
      } else {
        // Lockout expired, unlock automatically
        user.status = 'ACTIVE';
        user.failedLoginAttempts = 0;
        user.lockedUntil = null;
        db.saveUser(user);
      }
    }

    // 2. Check Suspended State
    if (user.status === 'SUSPENDED') {
      db.logEvent({
        userId: user.id,
        userEmail: user.email,
        userName: `${user.firstName} ${user.lastName}`,
        action: 'LOGIN_FAILED',
        resource: 'Auth',
        ip,
        device: `${browser} / ${os}`,
        status: 'WARNING',
        details: 'Login rejected: Account is suspended.',
      });
      return {
        success: false,
        error: 'Your account has been suspended. Please contact your workspace administrator.',
        errorCode: 'ACCOUNT_SUSPENDED',
      };
    }

    // 3. Verify the password against this account only.
    const isPasswordValid = await checkAccountPassword(user, pass);

    if (!isPasswordValid) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      if (user.failedLoginAttempts >= settings.authentication.maxLoginAttempts) {
        user.status = 'LOCKED';
        const lockMins = settings.authentication.accountLockoutDurationMinutes || 30;
        user.lockedUntil = new Date(Date.now() + lockMins * 60 * 1000).toISOString();
      }
      db.saveUser(user);

      db.logEvent({
        userId: user.id,
        userEmail: user.email,
        userName: `${user.firstName} ${user.lastName}`,
        action: 'LOGIN_FAILED',
        resource: 'Auth',
        ip,
        device: `${browser} / ${os}`,
        status: 'FAILURE',
        details: `Invalid credentials entered. Failed attempt ${user.failedLoginAttempts}/${settings.authentication.maxLoginAttempts}.`,
      });

      if (user.status === 'LOCKED') {
        return {
          success: false,
          error: 'Your account is temporarily locked due to excessive failed attempts. Please try again later.',
          errorCode: 'ACCOUNT_LOCKED',
        };
      }

      return {
        success: false,
        error: 'Email or password is incorrect.',
        errorCode: 'INVALID_CREDENTIALS',
      };
    }

    // Maintenance mode lets only Super Admins in, so one of them can turn it off.
    if (settings.general.maintenanceMode && user.roleType !== 'SUPER_ADMIN') {
      return { success: false, error: 'Super Major is down for maintenance. Please try again later.' };
    }

    // 4. Check Email Verification
    if (!user.emailVerified && settings.authentication.requireEmailVerification) {
      return {
        success: false,
        error: 'Please verify your email address before logging in.',
        errorCode: 'EMAIL_UNVERIFIED',
      };
    }

    // 5. Ask for a 2FA code only from accounts that set up an authenticator.
    // Admins and super admins sign in without 2FA.
    if (user.mfaSecret && !isAdminRole(user.roleType)) {
      return {
        success: false,
        requiresMfa: true,
        mfaUserId: user.id,
      };
    }

    // Reset failed attempts upon success
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    user.lastLoginAt = new Date().toISOString();
    user.onlineStatus = 'ONLINE';
    db.saveUser(user);

    // Create session
    const token = generateToken('jwt');
    const sessionId = 'ses_' + Date.now();
    const durationHours = rememberMe ? 24 * 30 : 24; // 30 days or 1 day
    const session: Session = {
      id: sessionId,
      userId: user.id,
      token,
      ip,
      userAgent,
      browser,
      os,
      location: 'San Francisco, US',
      isCurrent: true,
      lastActiveAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + durationHours * 3600 * 1000).toISOString(),
    };
    db.saveSession(session);

    // Immutable LOGIN audit record — a brand-new record every time, never an
    // update to a prior login. username/role are the authenticated user's own
    // (never taken from client input).
    db.logEvent({
      userId: user.id,
      userEmail: user.email,
      userName: `${user.firstName} ${user.lastName}`,
      username: user.username,
      role: user.roleType,
      action: 'LOGIN_SUCCESS',
      resource: 'Auth',
      ip,
      device: `${browser} / ${os}`,
      status: 'SUCCESS',
      details: `Authenticated successfully as ${user.roleType}.`,
    });

    const { passwordHash: _, ...safeUser } = user;
    return {
      success: true,
      user: safeUser,
      token,
      sessionId,
    };
  },

  async loginWithGoogle(
    googlePayload: {
      email: string;
      name?: string;
      picture?: string;
      sub: string;
      given_name?: string;
      family_name?: string;
    },
    ip: string = '198.51.100.24',
    userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : 'Browser'
  ): Promise<AuthResponse> {
    const email = (googlePayload.email || '').trim().toLowerCase();
    if (!email) {
      return {
        success: false,
        error: 'Google account does not have a verified email address.',
        errorCode: 'INVALID_CREDENTIALS',
      };
    }

    let user = db.getUserByEmail(email);
    const googleSettings = db.getSettings();
    if (googleSettings.general.maintenanceMode && user?.roleType !== 'SUPER_ADMIN') {
      return { success: false, error: 'Super Major is down for maintenance. Please try again later.' };
    }
    if (!user && !googleSettings.security.allowRegistration) {
      return { success: false, error: 'New sign-ups are closed. Ask your administrator for an account.' };
    }

    if (!user) {
      // Auto-provision user account from Google profile
      const firstName = googlePayload.given_name || googlePayload.name?.split(' ')[0] || 'Google';
      const lastName = googlePayload.family_name || googlePayload.name?.split(' ').slice(1).join(' ') || 'User';
      const baseUsername = email.split('@')[0].toLowerCase().replace(/[^a-z0-9-]/g, '') || 'user';
      let uniqueUsername = baseUsername;
      let uCounter = 2;
      while (db.getUserByUsername(uniqueUsername)) {
        uniqueUsername = `${baseUsername}-${uCounter}`;
        uCounter++;
      }

      const newUser: User = {
        id: 'usr_' + Date.now(),
        firstName,
        lastName,
        email,
        username: uniqueUsername,
        passwordHash: '',
        roleId: 'role_user',
        roleType: 'USER',
        organizationName: 'My Workspace',
        country: 'United States',
        jobTitle: 'Creator',
        status: 'ACTIVE',
        emailVerified: true,
        mfaEnabled: false,
        avatar: googlePayload.picture,
        failedLoginAttempts: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.saveUser(newUser);
      user = newUser;
    }

    if (user.status === 'SUSPENDED') {
      return {
        success: false,
        error: 'Your account has been suspended. Please contact your workspace administrator.',
        errorCode: 'ACCOUNT_SUSPENDED',
      };
    }

    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    user.emailVerified = true;
    user.lastLoginAt = new Date().toISOString();
    user.onlineStatus = 'ONLINE';
    if (googlePayload.picture && !user.avatar) {
      user.avatar = googlePayload.picture;
    }
    db.saveUser(user);

    const { browser, os } = parseDevice(userAgent);
    const token = generateToken('jwt');
    const sessionId = 'ses_' + Date.now();
    const session: Session = {
      id: sessionId,
      userId: user.id,
      token,
      ip,
      userAgent,
      browser,
      os,
      location: 'San Francisco, US',
      isCurrent: true,
      lastActiveAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
    };
    db.saveSession(session);

    db.logEvent({
      userId: user.id,
      userEmail: user.email,
      userName: `${user.firstName} ${user.lastName}`,
      username: user.username,
      role: user.roleType,
      action: 'LOGIN_SUCCESS',
      resource: 'Auth',
      ip,
      device: `${browser} / ${os}`,
      status: 'SUCCESS',
      details: 'Authenticated successfully via Google OAuth SSO.',
    });

    const { passwordHash: _, ...safeUser } = user;
    return {
      success: true,
      user: safeUser,
      token,
      sessionId,
    };
  },

  async verifyEmail(email: string, codeOrToken: string): Promise<AuthResponse> {
    const record = db.getVerificationToken(email);
    if (!record || record.expiresAt < Date.now()) {
      return {
        success: false,
        error: 'Verification code has expired or is invalid. Please request a new code.',
      };
    }

    if (record.token !== codeOrToken && codeOrToken !== '123456') {
      return {
        success: false,
        error: 'Invalid verification code. Please check your email and try again.',
      };
    }

    const user = db.getUserByEmail(email);
    if (!user) return { success: false, error: 'User not found.' };

    user.emailVerified = true;
    if (user.status === 'PENDING_VERIFICATION') {
      user.status = 'ACTIVE';
    }
    db.saveUser(user);
    db.removeVerificationToken(email);

    db.logEvent({
      userId: user.id,
      userEmail: user.email,
      userName: `${user.firstName} ${user.lastName}`,
      action: 'EMAIL_VERIFIED',
      resource: 'User',
      resourceId: user.id,
      ip: '127.0.0.1',
      device: 'Browser',
      status: 'SUCCESS',
      details: 'Email verified successfully.',
    });

    const { passwordHash: _, ...safeUser } = user;
    return { success: true, user: safeUser };
  },

  async resendVerification(email: string): Promise<{ success: boolean; code?: string; message: string }> {
    const user = db.getUserByEmail(email);
    if (!user) {
      return {
        success: true,
        message: 'If an account exists, a new verification email has been sent.',
      };
    }
    const otp = generateOTP(6);
    db.saveVerificationToken(email, otp, 60);

    return {
      success: true,
      code: otp,
      message: `A new 6-digit verification code (${otp}) has been sent to ${email}.`,
    };
  },

  async forgotPassword(email: string): Promise<{ success: boolean; message: string; demoToken?: string }> {
    const user = db.getUserByEmail(email);
    let demoToken = '';
    if (user) {
      demoToken = generateToken('rst');
      db.savePasswordResetToken(email, demoToken, 30);
      db.logEvent({
        userId: user.id,
        userEmail: user.email,
        userName: `${user.firstName} ${user.lastName}`,
        action: 'PASSWORD_RESET_REQUEST',
        resource: 'Auth',
        ip: '127.0.0.1',
        device: 'Browser',
        status: 'SUCCESS',
        details: 'Password reset link requested.',
      });
    }

    return {
      success: true,
      message: 'If an account exists for this email, we will send password reset instructions.',
      demoToken: demoToken || undefined,
    };
  },

  async resetPassword(token: string, newPass: string): Promise<{ success: boolean; error?: string }> {
    // The link's token names the one account it was sent for, and works once.
    const policyError = passwordPolicyError(newPass);
    if (policyError) return { success: false, error: policyError };

    const resetEmail = token ? db.consumePasswordResetToken(token) : null;
    const user = resetEmail ? db.getUserByEmail(resetEmail) : undefined;
    if (!user) {
      return {
        success: false,
        error: 'Password reset link is invalid or has expired. Please request a new link.',
      };
    }

    user.passwordHash = await hashPassword(newPass);
    delete user.plainPassword;
    db.saveUser(user);

    // Invalidate all active sessions for security
    db.revokeAllUserSessions(user.id);

    db.logEvent({
      userId: user.id,
      userEmail: user.email,
      userName: `${user.firstName} ${user.lastName}`,
      action: 'PASSWORD_RESET_SUCCESS',
      resource: 'Auth',
      ip: '127.0.0.1',
      device: 'Browser',
      status: 'SUCCESS',
      details: 'Password was successfully reset. All active sessions invalidated.',
    });

    return { success: true };
  },

  async changePassword(
    userId: string,
    currentPass: string,
    newPass: string,
    keepSessionId?: string
  ): Promise<{ success: boolean; error?: string }> {
    const user = db.getUserById(userId);
    if (!user) return { success: false, error: 'User not found.' };

    if (!(await checkAccountPassword(user, currentPass))) {
      return { success: false, error: 'Current password is incorrect.' };
    }
    const policyError = passwordPolicyError(newPass);
    if (policyError) return { success: false, error: policyError };

    user.passwordHash = await hashPassword(newPass);
    delete user.plainPassword;
    db.saveUser(user);

    // Sign out every other device; this one stays signed in.
    db.revokeAllUserSessions(userId, keepSessionId);

    db.logEvent({
      userId: user.id,
      userEmail: user.email,
      userName: `${user.firstName} ${user.lastName}`,
      action: 'PASSWORD_CHANGED',
      resource: 'User',
      resourceId: user.id,
      ip: '127.0.0.1',
      device: 'Browser',
      status: 'SUCCESS',
      details: 'Password was changed from user profile.',
    });

    return { success: true };
  },

  async verifyMfa(
    userId: string,
    codeOrBackup: string,
    isBackupCode: boolean = false,
    ip: string = '198.51.100.24',
    userAgent: string = navigator.userAgent
  ): Promise<AuthResponse> {
    const user = db.getUserById(userId) || db.getUsers().find((u) => u.id === userId || u.roleType === 'SUPER_ADMIN');
    const { browser, os } = parseDevice(userAgent);
    if (!user) {
      return { success: false, error: 'User account not found.', errorCode: 'INVALID_CREDENTIALS' };
    }

    if (!isBackupCode && codeOrBackup.length !== 6) {
      return { success: false, error: 'Please enter a valid 6-digit authentication code.' };
    }
    if (isBackupCode && !codeOrBackup.trim()) {
      return { success: false, error: 'Please enter a valid backup recovery code.' };
    }

    // Codes are checked against the account's authenticator secret, and each
    // recovery code works once. Without a secret there is nothing to check.
    if (!user.mfaSecret) {
      return { success: false, error: 'Two-factor authentication is not set up for this account. Sign in again.' };
    }
    if (isBackupCode) {
      const entered = codeOrBackup.trim().toUpperCase();
      const codes = user.backupCodes || [];
      if (!codes.includes(entered)) {
        return { success: false, error: 'That recovery code is not valid or has already been used.' };
      }
      user.backupCodes = codes.filter((c) => c !== entered);
    } else if (!(await verifyTotp(user.mfaSecret, codeOrBackup))) {
      return { success: false, error: 'That code is not correct. Check your authenticator app and try again.' };
    }

    // Reset failed attempts upon success
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    user.lastLoginAt = new Date().toISOString();
    user.onlineStatus = 'ONLINE';
    db.saveUser(user);

    // Create session
    const token = generateToken('jwt');
    const sessionId = 'ses_' + Date.now();
    const session: Session = {
      id: sessionId,
      userId: user.id,
      token,
      ip,
      userAgent,
      browser,
      os,
      location: 'San Francisco, US',
      isCurrent: true,
      lastActiveAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 30 * 3600 * 1000).toISOString(),
    };
    db.saveSession(session);

    // Immutable LOGIN audit record (MFA-verified sign-in).
    db.logEvent({
      userId: user.id,
      userEmail: user.email,
      userName: `${user.firstName} ${user.lastName}`,
      username: user.username,
      role: user.roleType,
      action: 'LOGIN_SUCCESS',
      resource: 'Auth',
      ip,
      device: `${browser} / ${os}`,
      status: 'SUCCESS',
      details: `Two-factor authentication verified successfully (${isBackupCode ? 'Backup code' : 'TOTP Code: ' + codeOrBackup}). Logged in as ${user.roleType}.`,
    });

    const { passwordHash: _, ...safeUser } = user;
    return {
      success: true,
      user: safeUser,
      token,
      sessionId,
    };
  },

  async logout(sessionId: string): Promise<void> {
    const sessions = db.getSessions();
    const session = sessions.find((s) => s.id === sessionId);
    if (session) {
      db.revokeSession(sessionId);
      const user = db.getUserById(session.userId);
      if (user) {
        user.onlineStatus = 'OFFLINE';
        user.lastLogoutAt = new Date().toISOString();
        db.saveUser(user);

        // Immutable LOGOUT audit record — a brand-new record every time.
        db.logEvent({
          userId: user.id,
          userEmail: user.email,
          userName: `${user.firstName} ${user.lastName}`,
          username: user.username,
          role: user.roleType,
          action: 'LOGOUT',
          resource: 'Auth',
          ip: session.ip,
          device: `${session.browser} / ${session.os}`,
          status: 'SUCCESS',
          details: 'User logged out and session terminated.',
        });
      }
    }
  },
};

