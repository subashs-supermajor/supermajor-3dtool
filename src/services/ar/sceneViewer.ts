/**
 * Open Android's AR viewer (Google Scene Viewer) with a chosen model file.
 *
 * model-viewer can launch Scene Viewer too, but only with the file the 3D
 * viewer is showing. Heavy models need their lighter AR copy instead (see
 * arOptimize.ts), so pages launch it directly. The intent mirrors the one
 * model-viewer builds; the model URL must be a plain https address.
 */
import type { PublishedModel } from '../publishService';

/** Added to this page's address when Android could not open the AR app (see browser_fallback_url). */
export const SCENE_VIEWER_FALLBACK_HASH = '#ar-unavailable';

export interface SceneViewerOptions {
  title?: string;
  /** Hang the model on a wall instead of the floor. */
  wall?: boolean;
  /** Lock the model at true size (no pinch-to-resize). */
  fixedScale?: boolean;
  /**
   * Open the AR viewer inside Google Play Services for AR (ARCore) instead of
   * the Google app. Camera AR only. A second route for phones where the Google
   * app's viewer opens and closes again straight away.
   */
  viaArServices?: boolean;
}

export const AR_SERVICES_STORE_URL = 'https://play.google.com/store/apps/details?id=com.google.ar.core';

export const buildSceneViewerIntent = (fileUrl: string, opts: SceneViewerOptions = {}): string => {
  const params = new URLSearchParams({ mode: opts.viaArServices ? 'ar_only' : 'ar_preferred', disable_occlusion: 'true' });
  if (opts.title) params.set('title', opts.title);
  if (opts.wall) params.set('enable_vertical_placement', 'true');
  if (opts.fixedScale) params.set('resizable', 'false');
  // If the Google app is missing, Android sends the visitor back to this page,
  // marked with a hash so the page can tell (a hash change doesn't reload it).
  const fallback = typeof window !== 'undefined' ? window.location.href.split('#')[0] + SCENE_VIEWER_FALLBACK_HASH : '';
  return (
    `intent://arvr.google.com/scene-viewer/1.2?${params.toString()}&file=${encodeURIComponent(fileUrl)}` +
    `#Intent;scheme=https;package=${opts.viaArServices ? 'com.google.ar.core' : 'com.google.android.googlequicksearchbox'};action=android.intent.action.VIEW;` +
    `S.browser_fallback_url=${encodeURIComponent(fallback)};end;`
  );
};

export const openSceneViewer = (fileUrl: string, opts: SceneViewerOptions = {}) => {
  // A link in the page, clicked during the tap, like model-viewer's own launcher.
  const a = document.createElement('a');
  a.href = buildSceneViewerIntent(fileUrl, opts);
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
};

/**
 * The AR-sized file for the selected variant, or null when the normal file
 * already fits Scene Viewer (then the usual launch is fine). A variant with its
 * own file but no AR copy returns null rather than the base copy, so AR never
 * shows the wrong variant.
 */
export const getArLiteUrl = (model: Pick<PublishedModel, 'assets'> | null | undefined, variantId?: string | null): string | null => {
  if (!model) return null;
  const { variants, ar, arVariants } = model.assets;
  if (variantId && variants?.[variantId]) return arVariants?.[variantId]?.url || null;
  return ar?.url || null;
};
