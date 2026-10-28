/**
 * AR capability / strategy detection.
 *
 * model-viewer already cascades webxr → scene-viewer → quick-look internally,
 * so this module does NOT re-implement session management. Its job is to tell
 * the UI which experience the current device will get, so the page can:
 *   - label / enable the "View in AR" affordance correctly,
 *   - decide whether to even try `activateAR()` vs. going straight to the QR
 *     fallback,
 *   - tell the 3D/AR toggle which mode is (or will be) active.
 *
 * Capability probing is preferred; user-agent sniffing is used only to tell
 * Android and iOS apart, because their native AR technologies differ.
 */

export type ARMode = '3d' | 'webxr' | 'scene-viewer' | 'quick-look' | 'unsupported';

export type ARPlatform = 'android' | 'ios' | 'desktop' | 'other';

export interface ARCapability {
  platform: ARPlatform;
  /** navigator.xr.isSessionSupported('immersive-ar'); `null` until the async probe resolves. */
  webxrArSupported: boolean | null;
  /** Android Chromium build that can hand off to Google Scene Viewer. */
  sceneViewerSupported: boolean;
  /** iOS/iPadOS Safari-family that can open AR Quick Look. */
  quickLookSupported: boolean;
  /** The experience the user will actually get when they tap "View in AR". */
  preferredMode: ARMode;
  /** True when any native AR path is expected to work — i.e. don't jump to QR. */
  canUseNativeAR: boolean;
}

const ua = (): string => (typeof navigator !== 'undefined' ? navigator.userAgent || '' : '');

/** iPadOS 13+ Safari reports as desktop Mac; the touch-point check disambiguates. */
const isIOS = (): boolean => {
  const s = ua();
  if (/iPhone|iPad|iPod/i.test(s)) return true;
  return (
    typeof navigator !== 'undefined' &&
    navigator.platform === 'MacIntel' &&
    (navigator as any).maxTouchPoints > 1
  );
};

const isAndroid = (): boolean => /Android/i.test(ua());

export const getARPlatform = (): ARPlatform => {
  if (isIOS()) return 'ios';
  if (isAndroid()) return 'android';
  const s = ua();
  if (/Mobile|Tablet/i.test(s)) return 'other';
  return 'desktop';
};

/**
 * iOS AR Quick Look works from any browser on the platform that hands the
 * `rel="ar"` anchor to the system (Safari, plus Chrome/Edge/Firefox on iOS,
 * which are all WebKit). It does NOT work inside every in-app webview, so this
 * is a best-effort "very likely" rather than a guarantee.
 */
const detectQuickLook = (): boolean => {
  if (!isIOS()) return false;
  try {
    const a = document.createElement('a');
    return a.relList && typeof a.relList.supports === 'function' ? a.relList.supports('ar') : true;
  } catch {
    return true;
  }
};

const detectSceneViewer = (): boolean => isAndroid();

let webxrProbe: Promise<boolean> | null = null;
const detectWebXRAR = (): Promise<boolean> => {
  if (webxrProbe) return webxrProbe;
  webxrProbe = (async () => {
    try {
      const xr = (navigator as any).xr;
      if (!xr || typeof xr.isSessionSupported !== 'function') return false;
      return await xr.isSessionSupported('immersive-ar');
    } catch {
      return false;
    }
  })();
  return webxrProbe;
};

/**
 * Full capability report. Async because the WebXR probe is async. Result is
 * safe to cache for the lifetime of the page.
 */
export const getARCapability = async (): Promise<ARCapability> => {
  const platform = getARPlatform();
  const [webxrArSupported] = await Promise.all([detectWebXRAR()]);
  const sceneViewerSupported = detectSceneViewer();
  const quickLookSupported = detectQuickLook();

  let preferredMode: ARMode;
  if (platform === 'android') {
    preferredMode = webxrArSupported ? 'webxr' : sceneViewerSupported ? 'scene-viewer' : 'unsupported';
  } else if (platform === 'ios') {
    preferredMode = quickLookSupported ? 'quick-look' : 'unsupported';
  } else {
    // Desktop / other: WebXR AR headsets are rare but possible; otherwise no native AR.
    preferredMode = webxrArSupported ? 'webxr' : 'unsupported';
  }

  return {
    platform,
    webxrArSupported,
    sceneViewerSupported,
    quickLookSupported,
    preferredMode,
    canUseNativeAR: preferredMode !== 'unsupported',
  };
};

/** Synchronous best-guess (no WebXR probe) — for first paint before getARCapability resolves. */
export const getARCapabilitySync = (): ARCapability => {
  const platform = getARPlatform();
  const sceneViewerSupported = detectSceneViewer();
  const quickLookSupported = detectQuickLook();
  let preferredMode: ARMode = 'unsupported';
  if (platform === 'android') preferredMode = 'webxr';
  else if (platform === 'ios') preferredMode = quickLookSupported ? 'quick-look' : 'unsupported';
  return {
    platform,
    webxrArSupported: null,
    sceneViewerSupported,
    quickLookSupported,
    preferredMode,
    canUseNativeAR: platform === 'android' || (platform === 'ios' && quickLookSupported),
  };
};
