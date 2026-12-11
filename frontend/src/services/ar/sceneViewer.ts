/**
 * Open Android's AR viewer (Google Scene Viewer) with a chosen model file.
 *
 * model-viewer can launch Scene Viewer too, but only with the file the 3D
 * viewer is showing. Heavy models need their lighter AR copy instead (see
 * arOptimize.ts), so pages launch it directly. The intent mirrors the one
 * model-viewer builds; the model URL must be a plain https address.
 */
import type { PublishedModel } from '../publishService';

export interface SceneViewerOptions {
  title?: string;
  /** Hang the model on a wall instead of the floor. */
  wall?: boolean;
}

export const buildSceneViewerIntent = (fileUrl: string): string => {
  // The AR viewer inside Google Play Services for AR. It only answers the 1.0
  // address with its plain options (as fibbl.com opens it); 1.2 is the Google
  // app's, which crashes on some phones ("Google keeps stopping"). If the app
  // is missing, Android comes back to this page.
  const fallback = typeof window !== 'undefined' ? window.location.href.split('#')[0] : '';
  return (
    `intent://arvr.google.com/scene-viewer/1.0?mode=ar_preferred&file=${encodeURIComponent(fileUrl)}` +
    '#Intent;scheme=https;package=com.google.ar.core;action=android.intent.action.VIEW;' +
    `S.browser_fallback_url=${encodeURIComponent(fallback)};end;`
  );
};

/**
 * Where the AR page (public/ar.html) is served over https. Chrome only runs AR
 * inside https pages (WebXR). On an S3 website host (plain http only) that is
 * the same bucket's https address, where the site build already put ar.html;
 * the files bucket's CORS rules must allow that origin. Elsewhere it is the
 * model file's own https address (upload it there with `npm run s3:ar-page`).
 */
const arPageOrigin = (fileUrl: string): string => {
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const site = /^([^.]+)\.s3-website[.-]([a-z0-9-]+)\.amazonaws\.com$/i.exec(host);
  return site ? `https://${site[1]}.s3.${site[2]}.amazonaws.com` : new URL(fileUrl).origin;
};

/** The AR page for Android, with the model file and its settings. */
export const buildArPageUrl = (fileUrl: string, opts: SceneViewerOptions & { back?: string; size?: string; orbit?: string } = {}): string => {
  const page = new URL('/ar.html', arPageOrigin(fileUrl));
  page.searchParams.set('file', fileUrl);
  if (opts.title) page.searchParams.set('t', opts.title.slice(0, 120));
  if (opts.size) page.searchParams.set('d', opts.size);
  if (opts.orbit) page.searchParams.set('o', opts.orbit);
  if (opts.wall) page.searchParams.set('w', '1');
  if (opts.back) page.searchParams.set('back', opts.back);
  return page.href;
};

export const openSceneViewer = (fileUrl: string) => {
  // A link in the page, clicked during the tap, like model-viewer's own launcher.
  const a = document.createElement('a');
  a.href = buildSceneViewerIntent(fileUrl);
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
