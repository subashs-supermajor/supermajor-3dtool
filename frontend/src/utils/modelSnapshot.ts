import { getModelScene, queueModelViewerRender } from './animationEngine';
import { getThreeScene } from './explodeModel';
import { applyPbrMaterialsToViewer } from './materialApply';
import type { MaterialOverride } from '../types';
import { applyPartVisibility } from './sceneDisplay';

/**
 * Triggers an immediate render pass on model-viewer's internal Three.js renderer and scene.
 */
export function forceSceneRender(mv: any) {
  if (!mv) return;
  const symbols: symbol[] = [];
  let curr: any = mv;
  while (curr && curr !== Object.prototype) {
    symbols.push(...Object.getOwnPropertySymbols(curr));
    curr = Object.getPrototypeOf(curr);
  }
  let renderer: any = null;
  let modelScene: any = null;
  for (const sym of symbols) {
    const desc = sym.description || '';
    let val: any;
    try {
      val = (mv as any)[sym];
    } catch {
      continue;
    }
    if (!val) continue;
    if (!renderer && (desc === 'renderer' || val.threeRenderer != null)) {
      renderer = val;
    }
    if (!modelScene && (desc === 'scene' || typeof val.queueRender === 'function')) {
      modelScene = val;
    }
    if (renderer && modelScene) break;
  }

  if (modelScene && typeof modelScene.queueRender === 'function') {
    try {
      modelScene.queueRender();
    } catch {}
  }
  if (renderer && typeof renderer.render === 'function') {
    try {
      renderer.render(performance.now());
    } catch {}
  }
  queueModelViewerRender(mv);
}

/**
 * Temporarily hides the 3D ground grid and any highlight meshes from the Three.js scene graph.
 * Returns a cleanup callback to restore their visibility.
 */
export function hideGridAndHighlights(mv: any): () => void {
  const hiddenObjects: Array<{ obj: any; wasVisible: boolean }> = [];
  if (!mv) return () => {};

  // If Stage attached a direct grid helper, trigger it
  if (typeof (mv as any).__setGridTemporarilyHidden === 'function') {
    try {
      (mv as any).__setGridTemporarilyHidden(true);
    } catch {}
  }

  // Collect all scene roots
  const roots: any[] = [];
  try {
    const ms = getModelScene(mv);
    if (ms) roots.push(ms);
  } catch {}
  try {
    const ts = getThreeScene(mv);
    if (ts) roots.push(ts);
  } catch {}
  if ((mv as any).scene) roots.push((mv as any).scene);
  if ((mv as any).__supermajor_3d_grid) roots.push((mv as any).__supermajor_3d_grid);
  if ((mv as any).__supermajor_grid) roots.push((mv as any).__supermajor_grid);

  let curr = mv;
  while (curr && curr !== Object.prototype) {
    const symbols = Object.getOwnPropertySymbols(curr);
    for (const sym of symbols) {
      try {
        const val = (mv as any)[sym];
        if (val && typeof val === 'object') {
          if (val.isScene || val.isObject3D || typeof val.queueRender === 'function') {
            roots.push(val);
          }
          if (val.scene && (val.scene.isScene || val.scene.isObject3D)) {
            roots.push(val.scene);
          }
        }
      } catch {}
    }
    curr = Object.getPrototypeOf(curr);
  }

  const uniqueRoots = new Set<any>();
  for (const r of roots) {
    let top = r;
    while (top && top.parent) {
      top = top.parent;
    }
    if (top) uniqueRoots.add(top);
    if (r) uniqueRoots.add(r);
  }

  uniqueRoots.forEach((root) => {
    try {
      root.traverse?.((obj: any) => {
        const name = (obj.name || '').toLowerCase();
        if (
          name === '__supermajor_3d_grid__' ||
          (obj as any).__supermajor_3d_grid__ ||
          name.includes('grid') ||
          name.includes('helper') ||
          name === '__material_highlight__' ||
          (obj as any).__isMaterialHighlight
        ) {
          if (obj.visible !== false) {
            hiddenObjects.push({ obj, wasVisible: obj.visible });
            obj.visible = false;
          }
        }
      });
    } catch {}
  });

  // Force re-render with grid hidden
  forceSceneRender(mv);

  return () => {
    if (typeof (mv as any).__setGridTemporarilyHidden === 'function') {
      try {
        (mv as any).__setGridTemporarilyHidden(false);
      } catch {}
    }
    hiddenObjects.forEach(({ obj, wasVisible }) => {
      try {
        obj.visible = wasVisible;
      } catch {}
    });
    forceSceneRender(mv);
  };
}

/**
 * Captures a clean, high-resolution snapshot of the 3D model WITHOUT the grid.
 * Composites the result onto a crisp white background canvas.
 */
export async function captureCleanModelSnapshot(mv: any): Promise<string | null> {
  if (!mv) return null;

  // The grid is hidden, the frame is rendered and copied, and the grid is put back
  // all within this one task, so the browser never paints the editor without its
  // grid (waiting a frame here made the grid blink on every snapshot).
  // hideGridAndHighlights() renders the grid-free frame itself.
  const restoreGrid = hideGridAndHighlights(mv);
  let pendingBlob: Promise<Blob> | null = null;
  let rawDataUrl = '';
  try {
    // Strategy 1: mv.toBlob copies the frame into its own canvas before its
    // first await; only the PNG encoding happens later.
    if (typeof mv.toBlob === 'function') {
      try {
        pendingBlob = mv.toBlob({ mimeType: 'image/png', idealAspect: false });
      } catch (err) {
        console.warn('mv.toBlob failed:', err);
      }
    }

    // Strategy 2: mv.toDataURL fallback
    if (!pendingBlob && typeof mv.toDataURL === 'function') {
      try {
        rawDataUrl = mv.toDataURL('image/png') || mv.toDataURL('image/webp', 0.95);
      } catch {}
    }

    // Strategy 3: canvas element fallback
    if (!pendingBlob && !rawDataUrl) {
      try {
        const canvasEl = mv.shadowRoot?.querySelector('canvas') || mv.querySelector('canvas');
        if (canvasEl && typeof canvasEl.toDataURL === 'function') {
          rawDataUrl = canvasEl.toDataURL('image/png');
        }
      } catch {}
    }
  } finally {
    restoreGrid();
  }

  try {
    if (pendingBlob) {
      const blob = await pendingBlob.catch((err) => {
        console.warn('mv.toBlob failed:', err);
        return null;
      });
      if (blob) {
        rawDataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve((reader.result as string) || '');
          reader.readAsDataURL(blob);
        });
      }
    }

    if (!rawDataUrl) {
      return null;
    }

    // Composite onto a clean white background canvas
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to load raw snapshot image'));
      img.src = rawDataUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(img.naturalWidth || 800, 400);
    canvas.height = Math.max(img.naturalHeight || 800, 400);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL('image/png', 0.95);
  } catch (err) {
    console.warn('[modelSnapshot] Snapshot failed:', err);
    return null;
  }
}

export interface ThumbnailOptions {
  /** Material overrides from the editor, so the thumbnail matches what was configured. */
  materials?: MaterialOverride[];
  /** Parts hidden in the editor (by mesh or material name). */
  hiddenParts?: string[];
  width?: number;
  height?: number;
  /** The scene's `environment-image` value (an HDRI URL), so lighting matches the editor. */
  envImage?: string;
  /** The scene's exposure (already multiplied by the environment's own), so brightness matches the editor. */
  exposure?: number;
}

const waitForEvent = (el: EventTarget, name: string, ms: number) =>
  new Promise<boolean>((resolve) => {
    const t = window.setTimeout(() => resolve(false), ms);
    el.addEventListener(name, () => { window.clearTimeout(t); resolve(true); }, { once: true });
  });

/**
 * Project/model card thumbnail, rendered independently of the editor's camera.
 *
 * The editor view can be zoomed in, panned, mid-transition or not yet painted,
 * and a screenshot of it gives cropped, tiny or blank cards. This renders the
 * model in a hidden viewer from a standard three-quarter angle with the whole
 * model in frame, trims the empty space and centres it on a fixed 4:3 image.
 * Returns null for a blank render, so a good existing thumbnail is never
 * replaced by an empty one.
 */
export async function renderModelThumbnail(src: string, opts: ThumbnailOptions = {}): Promise<string | null> {
  const exposure = opts.exposure && opts.exposure > 0 ? opts.exposure : 1;
  const first = await renderThumbnailOnce(src, opts, exposure);
  if (!first) return null;
  // A dark product (black or navy) can come out nearly black on the card.
  // Render once more, brighter, so the card shows what the model looks like.
  if (first.brightness < 0.3) {
    const boost = Math.min(Math.max(0.45 / Math.max(first.brightness, 0.05), 1.4), 2.6);
    const second = await renderThumbnailOnce(src, opts, exposure * boost);
    if (second) return second.url;
  }
  return first.url;
}

async function renderThumbnailOnce(
  src: string,
  opts: ThumbnailOptions,
  exposure: number
): Promise<{ url: string; brightness: number } | null> {
  if (!src || typeof document === 'undefined' || !customElements.get('model-viewer')) return null;
  const W = opts.width ?? 640;
  const H = opts.height ?? 480;
  const mv: any = document.createElement('model-viewer');
  // Must be on screen (model-viewer doesn't render off-screen elements) yet invisible.
  mv.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;opacity:0;pointer-events:none;z-index:-1;`;
  mv.setAttribute('aria-hidden', 'true');
  for (const [k, v] of Object.entries({
    loading: 'eager',
    reveal: 'auto',
    'camera-orbit': '30deg 72deg auto',
    'environment-image': opts.envImage || 'neutral',
    'tone-mapping': 'neutral',
    'shadow-intensity': '1',
    'interaction-prompt': 'none',
    exposure: String(exposure),
  })) mv.setAttribute(k, v);
  const loaded = waitForEvent(mv, 'load', 30000);
  mv.setAttribute('src', src);
  document.body.appendChild(mv);
  try {
    if (!(await loaded)) return null;
    if (opts.materials?.length) applyPbrMaterialsToViewer(mv, opts.materials);
    if (opts.hiddenParts?.length) applyPartVisibility(mv, opts.hiddenParts);
    // Let textures upload and a few frames draw.
    for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r));
    await new Promise((r) => setTimeout(r, 150));
    const blob: Blob | null = await mv.toBlob({ mimeType: 'image/png', idealAspect: false });
    if (!blob) return null;
    const bitmap = await createImageBitmap(blob);

    // Bounding box of the non-transparent pixels (the background renders transparent).
    const scan = document.createElement('canvas');
    scan.width = bitmap.width;
    scan.height = bitmap.height;
    const sctx = scan.getContext('2d', { willReadFrequently: true })!;
    sctx.drawImage(bitmap, 0, 0);
    const { data } = sctx.getImageData(0, 0, scan.width, scan.height);
    let minX = scan.width, minY = scan.height, maxX = -1, maxY = -1;
    let lumSum = 0, lumCount = 0;
    for (let y = 0; y < scan.height; y++) {
      for (let x = 0; x < scan.width; x++) {
        const i = (y * scan.width + x) * 4;
        // Average brightness of the solid model pixels (not the soft shadow).
        if (data[i + 3] > 200) {
          lumSum += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
          lumCount++;
        }
        if (data[(y * scan.width + x) * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null; // nothing drawn

    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const scale = Math.min((W * 0.86) / bw, (H * 0.86) / bh);
    const dw = bw * scale;
    const dh = bh * scale;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(scan, minX, minY, bw, bh, (W - dw) / 2, (H - dh) / 2, dw, dh);
    bitmap.close?.();
    // JPEG keeps thumbnails small (~30–60 KB) in local storage and project.json.
    return { url: out.toDataURL('image/jpeg', 0.88), brightness: lumCount ? lumSum / lumCount : 1 };
  } catch {
    return null;
  } finally {
    mv.remove();
  }
}
