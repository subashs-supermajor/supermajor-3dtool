// Security & Cryptographic utility functions for Super Major

export async function sha256(str: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(str);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Synchronous fallback hash for environments without crypto.subtle
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return 'sm_hash_' + Math.abs(hash).toString(16) + '_sec';
}

const SALT_PREFIX = 'sm_salt_2026_';

export async function hashPassword(password: string): Promise<string> {
  return await sha256(SALT_PREFIX + password);
}

export async function verifyPassword(password: string, expectedHash: string): Promise<boolean> {
  const hash = await hashPassword(password);
  return hash === expectedHash;
}

export function generateToken(prefix: string = 'tok'): string {
  const randomValues = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(randomValues);
  } else {
    for (let i = 0; i < 16; i++) {
      randomValues[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(randomValues)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${hex}_${Date.now()}`;
}

export function generateOTP(length: number = 6): string {
  let otp = '';
  for (let i = 0; i < length; i++) {
    otp += Math.floor(Math.random() * 10).toString();
  }
  return otp;
}

export interface PasswordRulesBreakdown {
  hasMinLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSpecialChar: boolean;
  score: number; // 0 to 100
  label: 'Too Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
  color: string;
}

export function checkPasswordStrength(password: string): PasswordRulesBreakdown {
  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecialChar = /[^A-Za-z0-9]/.test(password);

  let passedCount = 0;
  if (hasMinLength) passedCount++;
  if (hasUppercase) passedCount++;
  if (hasLowercase) passedCount++;
  if (hasNumber) passedCount++;
  if (hasSpecialChar) passedCount++;

  let score = 0;
  let label: PasswordRulesBreakdown['label'] = 'Too Weak';
  let color = 'var(--red)';

  if (password.length === 0) {
    score = 0;
    label = 'Too Weak';
    color = 'var(--line-2)';
  } else if (passedCount <= 2) {
    score = 25;
    label = 'Weak';
    color = 'var(--red)';
  } else if (passedCount === 3 || passedCount === 4) {
    score = passedCount === 3 ? 50 : 75;
    label = passedCount === 3 ? 'Fair' : 'Strong';
    color = passedCount === 3 ? 'var(--yellow)' : 'var(--blue)';
  } else if (passedCount === 5) {
    score = 100;
    label = 'Very Strong';
    color = 'var(--green)';
  }

  return {
    hasMinLength,
    hasUppercase,
    hasLowercase,
    hasNumber,
    hasSpecialChar,
    score,
    label,
    color,
  };
}

export function parseDevice(userAgent: string): { browser: string; os: string; device: string } {
  let browser = 'Unknown Browser';
  let os = 'Unknown OS';
  let device = 'Desktop';

  if (/chrome|crios/i.test(userAgent)) browser = 'Chrome';
  else if (/firefox|fxios/i.test(userAgent)) browser = 'Firefox';
  else if (/safari/i.test(userAgent)) browser = 'Safari';
  else if (/edg/i.test(userAgent)) browser = 'Edge';

  if (/windows/i.test(userAgent)) os = 'Windows';
  else if (/macintosh|mac os/i.test(userAgent)) os = 'macOS';
  else if (/android/i.test(userAgent)) {
    os = 'Android';
    device = 'Mobile';
  } else if (/iphone|ipad|ipod/i.test(userAgent)) {
    os = 'iOS';
    device = /ipad/i.test(userAgent) ? 'Tablet' : 'Mobile';
  } else if (/linux/i.test(userAgent)) os = 'Linux';

  return { browser, os, device };
}
