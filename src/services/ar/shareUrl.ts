/**
 * URLs that a phone can open from a QR code.
 *
 * `window.location` is wrong when the page is open on the developer's machine
 * (`localhost` is the phone itself), so the origin is chosen in this order:
 *   1. VITE_PUBLIC_APP_URL — the deployed site, when configured
 *   2. VITE_DEV_LAN_HOST — this machine's LAN address under `npm run dev:mobile`
 *   3. the current origin
 */

/** Query flag a QR code adds so the page offers AR straight away. */
export const AR_INTENT_PARAM = 'ar';

const env = (import.meta as any).env || {};

const isLoopback = (host: string) => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0)$/i.test(host);

export interface ShareableUrl {
  url: string;
  /** The phone can't open this URL (loopback host) — tell the user how to fix it. */
  unreachable: boolean;
  /** Plain http on a non-loopback host: the page opens but AR and the camera won't work. */
  insecure: boolean;
}

export const getShareableArUrl = (): ShareableUrl => {
  const here = new URL(window.location.href);
  const configured = String(env.VITE_PUBLIC_APP_URL || '').replace(/\/+$/, '');
  // Same protocol and port as this page, on the machine's LAN address.
  const lanHost = String(env.VITE_DEV_LAN_HOST || '');
  const lan = lanHost ? `${here.protocol}//${lanHost}${here.port ? `:${here.port}` : ''}` : '';
  const origin = configured || (isLoopback(here.hostname) && lan ? lan : here.origin);

  const target = new URL(here.pathname + here.search, origin);
  target.searchParams.set(AR_INTENT_PARAM, '1');
  return {
    url: target.toString(),
    unreachable: isLoopback(target.hostname),
    insecure: target.protocol !== 'https:' && !isLoopback(target.hostname),
  };
};

/** Drop the AR intent flag once used, so reload / back don't prompt again. */
export const clearArIntent = () => {
  try {
    const u = new URL(window.location.href);
    if (!u.searchParams.has(AR_INTENT_PARAM)) return;
    u.searchParams.delete(AR_INTENT_PARAM);
    window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
  } catch {
    /* ignore */
  }
};
