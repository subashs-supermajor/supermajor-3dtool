/**
 * Domain security and allowlist enforcement for 3D project embeds and public views.
 */

/**
 * Normalizes a domain string:
 * - Strips protocol (http://, https://)
 * - Strips path, query, hash
 * - Strips port (:5000, :8080, etc.)
 * - Trims and converts to lowercase
 */
export function normalizeDomain(input: string): string {
  if (!input) return '';
  let str = input.trim().toLowerCase();

  // Strip leading protocol if present
  str = str.replace(/^[a-zA-Z]+:\/\//, '');

  // Strip path, query params, hash
  str = str.split('/')[0].split('?')[0].split('#')[0];

  // Strip port if present (e.g., localhost:5000 -> localhost)
  str = str.split(':')[0];

  return str.trim();
}

/**
 * Checks whether a given host matches any entry in the allowed domains list.
 * Supports:
 * - Exact match ('aerobar.com' matches 'aerobar.com')
 * - Subdomain match ('shop.aerobar.com' matches 'aerobar.com')
 * - Wildcard match ('sub.domain.com' matches '*.domain.com')
 * - www. alias ('www.aerobar.com' matches 'aerobar.com' and vice-versa)
 * - Localhost / 127.0.0.1 equivalence
 */
export function isDomainAllowed(host: string, allowedDomains: string[]): boolean {
  if (!allowedDomains || allowedDomains.length === 0) {
    return true; // No restrictions when allowlist is empty
  }

  const cleanHost = normalizeDomain(host);
  if (!cleanHost) return false;

  return allowedDomains.some((rawAllowed) => {
    let cleanAllowed = normalizeDomain(rawAllowed);
    if (!cleanAllowed) return false;

    // Wildcard prefix: *.example.com
    if (cleanAllowed.startsWith('*.')) {
      cleanAllowed = cleanAllowed.slice(2);
      if (cleanHost === cleanAllowed || cleanHost.endsWith('.' + cleanAllowed)) {
        return true;
      }
    }

    // Exact match
    if (cleanHost === cleanAllowed) {
      return true;
    }

    // Localhost equivalence for local development & testing
    if (
      (cleanHost === 'localhost' || cleanHost === '127.0.0.1' || cleanHost === 'unknown-origin') &&
      (cleanAllowed === 'localhost' || cleanAllowed === '127.0.0.1')
    ) {
      return true;
    }

    // Subdomain matching: host 'sub.aerobar.com' matches allowed 'aerobar.com'
    if (cleanHost.endsWith('.' + cleanAllowed)) {
      return true;
    }

    // 'www.' normalization
    if (cleanAllowed.startsWith('www.') && cleanHost === cleanAllowed.slice(4)) {
      return true;
    }
    if (cleanHost.startsWith('www.') && cleanHost.slice(4) === cleanAllowed) {
      return true;
    }

    return false;
  });
}

export interface DomainAuthStatus {
  isRestricted: boolean;
  isAuthorized: boolean;
  currentHost: string;
  isEmbedded: boolean;
  allowedDomains: string[];
}

/**
 * Resolves current host (either embedding parent or direct standalone hostname)
 * and verifies authorization against the project's allowed domains list.
 */
export function getDomainAuthorizationStatus(allowedDomains?: string[]): DomainAuthStatus {
  const domains = (allowedDomains || []).map((d) => normalizeDomain(d)).filter(Boolean);

  // If no domains are configured, allow everywhere
  if (domains.length === 0) {
    return {
      isRestricted: false,
      isAuthorized: true,
      currentHost: '',
      isEmbedded: false,
      allowedDomains: [],
    };
  }

  // Detect whether we are embedded inside an <iframe>
  let isEmbedded = false;
  try {
    isEmbedded = typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    // Cross-origin access to window.top throws SecurityError -> definitely embedded
    isEmbedded = true;
  }

  let hostToVerify = '';

  if (isEmbedded) {
    // 1. Try window.location.ancestorOrigins (Chromium & WebKit / Safari)
    try {
      const ancestors = (window.location as any)?.ancestorOrigins;
      if (ancestors && ancestors.length > 0) {
        const u = new URL(ancestors[0]);
        if (u.hostname) hostToVerify = u.hostname;
      }
    } catch {}

    // 2. Try document.referrer (Firefox & fallback)
    if (!hostToVerify && typeof document !== 'undefined' && document.referrer) {
      try {
        const u = new URL(document.referrer);
        if (u.hostname) hostToVerify = u.hostname;
      } catch {}
    }

    // 3. Try window.parent (same-origin iframe fallback)
    if (!hostToVerify) {
      try {
        if (window.parent && window.parent.location && window.parent.location.hostname) {
          hostToVerify = window.parent.location.hostname;
        }
      } catch {}
    }
  } else {
    // Standalone direct visit in address bar
    if (typeof window !== 'undefined' && window.location) {
      hostToVerify = window.location.hostname;
    }
  }

  const cleanHost = normalizeDomain(hostToVerify);

  // If inside an iframe and unable to detect referrer/ancestor, block for security
  if (isEmbedded && !cleanHost) {
    return {
      isRestricted: true,
      isAuthorized: false,
      currentHost: 'unknown-origin',
      isEmbedded: true,
      allowedDomains: domains,
    };
  }

  const authorized = isDomainAllowed(cleanHost, domains);

  return {
    isRestricted: true,
    isAuthorized: authorized,
    currentHost: cleanHost || (typeof window !== 'undefined' ? window.location.hostname : ''),
    isEmbedded,
    allowedDomains: domains,
  };
}
