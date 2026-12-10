/**
 * Which browser/device is this, and can it start AR from a web page?
 *
 * AR from the web is only available in specific browsers:
 *   - iPhone / iPad: Safari (AR Quick Look). Chrome, Firefox, Edge and in-app
 *     browsers (Instagram, WhatsApp, QR scanners…) are WebKit wrappers that
 *     can't open it without a pre-built USDZ file.
 *   - Android: Chrome and most Chromium browsers (Samsung Internet, Edge) via
 *     Google Scene Viewer / WebXR. Firefox and in-app WebViews can't.
 *
 * model-viewer reports `canActivateAR` for the real answer; this module exists
 * to explain *why* in words and tell the visitor what to do about it, instead
 * of a button that silently does nothing.
 */

export type ArPlatform = 'ios' | 'android' | 'desktop';

export interface ArBrowserHelp {
  platform: ArPlatform;
  isMobile: boolean;
  /** Human name of the browser the visitor is using right now. */
  browser: string;
  /** This browser can never start AR; the visitor must switch. */
  needsDifferentBrowser: boolean;
  /** The browser to switch to, when there is a definite answer. */
  recommended: 'Safari' | 'Chrome' | null;
  /** One sentence explaining what to do. */
  message: string;
}

const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|WeChat|Snapchat|TikTok|BytedanceWebview|Twitter|LinkedInApp|Pinterest|GSA\/|Telegram|WhatsApp|Messenger/i;

const uaString = (ua?: string) => ua ?? (typeof navigator !== 'undefined' ? navigator.userAgent || '' : '');

const isIPadOSDesktopUA = () =>
  typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1;

export const getArBrowserHelp = (ua?: string): ArBrowserHelp => {
  const s = uaString(ua);
  const ios = /iPhone|iPad|iPod/i.test(s) || (ua === undefined && isIPadOSDesktopUA());
  const android = /Android/i.test(s);

  if (ios) {
    const inApp = IN_APP.test(s) || !/Safari\//i.test(s); // WKWebView has no "Safari/" token
    const other = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|Brave/i.test(s);
    const browser = /CriOS/i.test(s)
      ? 'Chrome'
      : /FxiOS/i.test(s)
        ? 'Firefox'
        : /EdgiOS/i.test(s)
          ? 'Edge'
          : inApp
            ? 'this app'
            : 'Safari';
    const bad = inApp || other;
    return {
      platform: 'ios',
      isMobile: true,
      browser,
      needsDifferentBrowser: bad,
      recommended: bad ? 'Safari' : null,
      message: bad
        ? `AR on iPhone only opens in Safari, not in ${browser === 'this app' ? 'this app' : browser}. Copy the link and open it in Safari.`
        : 'AR could not start. Make sure you are using Safari on iOS 12 or later, and that Camera access is allowed for Safari in Settings.',
    };
  }

  if (android) {
    // The Google app's browser (Google Lens QR scans) is fine: Google's AR viewer is part of it.
    const inApp = (IN_APP.test(s) || /; wv\)/i.test(s)) && !/GSA\//.test(s);
    const firefox = /Firefox\//i.test(s);
    const browser = firefox ? 'Firefox' : /SamsungBrowser/i.test(s) ? 'Samsung Internet' : /EdgA/i.test(s) ? 'Edge' : inApp ? 'this app' : 'Chrome';
    const bad = inApp || firefox;
    return {
      platform: 'android',
      isMobile: true,
      browser,
      needsDifferentBrowser: bad,
      recommended: bad ? 'Chrome' : null,
      message: bad
        ? `AR on Android doesn't work in ${browser === 'this app' ? 'this app' : browser}. Open this page in Chrome instead.`
        : 'AR could not start. Your phone needs "Google Play Services for AR" (ARCore); update or install it from the Play Store, then try again.',
    };
  }

  const touchTablet = typeof navigator !== 'undefined' && (navigator as any).maxTouchPoints > 1 && /Mobile|Tablet/i.test(s);
  return {
    platform: 'desktop',
    isMobile: touchTablet,
    browser: 'this browser',
    needsDifferentBrowser: false,
    recommended: null,
    message: 'AR needs a phone or tablet. Scan the QR code with your phone to open this on it.',
  };
};

/**
 * Link that opens `url` in Chrome from Android Firefox / in-app browsers.
 * (iPhone has no equivalent: the visitor has to copy the link into Safari.)
 */
export const getOpenInChromeUrl = (url: string): string | null => {
  try {
    const u = new URL(url);
    const scheme = u.protocol.replace(':', '');
    return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
  } catch {
    return null;
  }
};
