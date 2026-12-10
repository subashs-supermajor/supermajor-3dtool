/**
 * Output sizes for the Snap (image) and 360° Video exports. Shared by the
 * right-panel inspectors (which list the options) and Stage (which renders at
 * the computed pixel size), so both always agree.
 */

// ─── Video ──────────────────────────────────────────────────────────────

export type VideoFormat = 'mp4' | 'webm' | 'mov';
export const VIDEO_FORMATS: { id: VideoFormat; label: string }[] = [
  { id: 'mp4', label: 'MP4' },
  { id: 'webm', label: 'WEBM' },
  { id: 'mov', label: 'MOV' },
];

export type VideoRatio = 'free' | '16:9' | '9:16' | '1:1' | '4:3';
export const VIDEO_RATIOS: { id: VideoRatio; label: string }[] = [
  { id: 'free', label: 'Free (viewport)' },
  { id: '16:9', label: '16:9 Landscape' },
  { id: '9:16', label: '9:16 Portrait' },
  { id: '1:1', label: '1:1 Square' },
  { id: '4:3', label: '4:3 Classic' },
];

/**
 * `short` is the length of the shorter side; the longer side follows the
 * ratio. So 1080p is 1920×1080 at 16:9, 1080×1920 at 9:16, 1080×1080 at 1:1
 * and 1440×1080 at 4:3. 4K is the 4096-wide cinema size (4096×2304 at 16:9).
 */
export const VIDEO_RESOLUTIONS: { key: string; label: string; short: number }[] = [
  { key: '480p', label: '480p', short: 480 },
  { key: '720p', label: '720p HD', short: 720 },
  { key: '1080p', label: '1080p Full HD (Recommended)', short: 1080 },
  { key: '1440p', label: '1440p QHD', short: 1440 },
  { key: '2160p', label: '2160p UHD', short: 2160 },
  { key: '4k', label: '4K', short: 2304 },
];

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

const RATIO_WH: Record<string, [number, number]> = {
  '16:9': [16, 9],
  '9:16': [9, 16],
  '1:1': [1, 1],
  '4:3': [4, 3],
};

/**
 * Free uses the viewport's own shape (pass its size as vw / vh); the
 * resolution still sets the shorter side.
 */
export function videoSize(
  resKey: string,
  ratio: VideoRatio,
  vw?: number,
  vh?: number
): { width: number; height: number; label: string } {
  const res = VIDEO_RESOLUTIONS.find((r) => r.key === resKey) || VIDEO_RESOLUTIONS[2];
  const [rw, rh] =
    ratio === 'free'
      ? [Math.max(1, vw || 16), Math.max(1, vh || 9)]
      : RATIO_WH[ratio] || RATIO_WH['16:9'];
  const long = res.short * (Math.max(rw, rh) / Math.min(rw, rh));
  const width = even(rw >= rh ? long : res.short);
  const height = even(rw >= rh ? res.short : long);
  const name = res.label.replace(' (Recommended)', '');
  return { width, height, label: ratio === 'free' ? name : `${name} ${ratio}` };
}

// ─── Snap (image) ───────────────────────────────────────────────────────

export type SnapFormat = 'jpg' | 'png' | 'webp' | 'avif' | 'svg';
export const SNAP_FORMATS: { id: SnapFormat; label: string }[] = [
  { id: 'jpg', label: 'JPEG / JPG' },
  { id: 'png', label: 'PNG' },
  { id: 'webp', label: 'WEBP' },
  { id: 'avif', label: 'AVIF' },
  { id: 'svg', label: 'SVG' },
];

export type SnapSize = '0.5x' | '0.75x' | '1x' | '1.5x' | '2x' | '3x' | '4x';
export const SNAP_SIZES: { id: SnapSize; label: string }[] = [
  { id: '0.5x', label: '0.5x' },
  { id: '0.75x', label: '0.75x' },
  { id: '1x', label: '1x' },
  { id: '1.5x', label: '1.5x' },
  { id: '2x', label: '2x (Recommended)' },
  { id: '3x', label: '3x' },
  { id: '4x', label: '4x' },
];

export type SnapRatio = 'original' | '16:9' | '4:3' | '1:1' | '9:16';
export const SNAP_RATIOS: { id: SnapRatio; label: string }[] = [
  { id: 'original', label: 'Original (viewport)' },
  { id: '16:9', label: '16:9' },
  { id: '4:3', label: '4:3' },
  { id: '1:1', label: '1:1' },
  { id: '9:16', label: '9:16' },
];

/** Width ÷ height of a snap ratio; null for Original (the viewport's own shape). */
export function snapAspect(ratio: SnapRatio): number | null {
  if (ratio === 'original') return null;
  const [w, h] = RATIO_WH[ratio];
  return w / h;
}

/** Width ÷ height of a video ratio; null for Free (the viewport's own shape). */
export function videoAspect(ratio: VideoRatio): number | null {
  if (ratio === 'free') return null;
  const [w, h] = RATIO_WH[ratio] || RATIO_WH['16:9'];
  return w / h;
}

/**
 * The capture frame inside a viewport of vw × vh: the largest centred box of
 * the given aspect that fits. This is exactly the area the export renders.
 */
export function frameInViewport(aspect: number | null, vw: number, vh: number): { width: number; height: number } {
  const w0 = Math.max(1, vw || 1280);
  const h0 = Math.max(1, vh || 720);
  if (!aspect) return { width: w0, height: h0 };
  return aspect > w0 / h0 ? { width: w0, height: w0 / aspect } : { width: h0 * aspect, height: h0 };
}

/**
 * Pixel size of a snap. The x sizes scale the on-screen frame (so 1x is what
 * you see, 2x is twice that).
 */
export function snapSize(size: SnapSize, ratio: SnapRatio, vw: number, vh: number): { width: number; height: number } {
  const frame = frameInViewport(snapAspect(ratio), vw, vh);
  const scale = parseFloat(size) || 1;
  return {
    width: Math.max(1, Math.round(frame.width * scale)),
    height: Math.max(1, Math.round(frame.height * scale)),
  };
}
