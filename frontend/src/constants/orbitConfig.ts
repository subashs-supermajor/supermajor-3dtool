/**
 * Shared configuration for 3D model rotation, orbit sensitivity, and gesture responsiveness.
 * Used across Editor (Stage), PreviewMode, and PublishedModelPage for unified, crisp interaction.
 */

export interface OrbitConfig {
  /**
   * Multiplier for horizontal and vertical orbit sensitivity.
   * Model-viewer default is 1.0. A value of 2.8 increases responsiveness ~2.8x
   * so small mouse and touch movements immediately rotate the model.
   */
  orbitSensitivity: number;

  /**
   * Camera damper decay time in milliseconds.
   * Model-viewer default is 100ms (and previously set to 160ms).
   * Lowering to 25ms removes sluggish inertia lag while preserving smooth motion without jitter.
   */
  interpolationDecay: number;

  /**
   * Touch action for the 3D canvas viewport.
   * 'none' delegates all touch gestures directly to the 3D model viewer,
   * enabling full 360° one-finger orbit (horizontal & vertical) without the browser
   * intercepting vertical drags as page scrolling. Two-finger pinch-to-zoom remains fully active.
   */
  touchAction: string;

  /**
   * Sensitivity multiplier for zoom gestures.
   */
  zoomSensitivity: number;

  /**
   * Pan sensitivity when panning is enabled.
   */
  panSensitivity: number;
}

export const SHARED_ORBIT_CONFIG: OrbitConfig = {
  orbitSensitivity: 2.8,
  interpolationDecay: 25,
  touchAction: 'none',
  zoomSensitivity: 1.0,
  panSensitivity: 1.0,
};

/**
 * Apply the shared orbit and touch responsiveness settings to any <model-viewer> element
 * across both HTML attributes and underlying JavaScript component properties.
 */
export function applySharedOrbitControls(
  mv: HTMLElement | null,
  customConfig?: Partial<OrbitConfig>
) {
  if (!mv) return;
  const cfg = { ...SHARED_ORBIT_CONFIG, ...customConfig };

  // 1. HTML attributes
  mv.setAttribute('orbit-sensitivity', cfg.orbitSensitivity.toString());
  mv.setAttribute('interpolation-decay', cfg.interpolationDecay.toString());
  mv.setAttribute('touch-action', cfg.touchAction);
  mv.setAttribute('zoom-sensitivity', cfg.zoomSensitivity.toString());
  mv.setAttribute('pan-sensitivity', cfg.panSensitivity.toString());

  // 2. Direct DOM component properties & SmoothControls sync
  const anyMv = mv as any;
  anyMv.orbitSensitivity = cfg.orbitSensitivity;
  anyMv.interpolationDecay = cfg.interpolationDecay;
  anyMv.zoomSensitivity = cfg.zoomSensitivity;
  anyMv.panSensitivity = cfg.panSensitivity;

  // 3. Ensure inline CSS touch-action matches
  if (mv.style) {
    mv.style.touchAction = cfg.touchAction;
  }
}

const GLIDE_DECAY_MS = 140; // higher = slower, softer camera ease
const GLIDE_DURATION_MS = 1800;
const glideTimers = new WeakMap<object, number>();

/**
 * Slow the camera's interpolation while it glides to a hotspot view, then put
 * the normal (snappy) orbit feel back. Call this right before setting
 * cameraTarget / cameraOrbit. Dragging the model ends the glide immediately.
 */
export function beginSmoothGlide(mv: any) {
  if (!mv) return;
  const normal = SHARED_ORBIT_CONFIG.interpolationDecay;
  const restore = () => {
    mv.interpolationDecay = normal;
    mv.setAttribute?.('interpolation-decay', String(normal));
    mv.removeEventListener?.('pointerdown', restore);
    const t = glideTimers.get(mv);
    if (t) window.clearTimeout(t);
    glideTimers.delete(mv);
  };
  const prev = glideTimers.get(mv);
  if (prev) window.clearTimeout(prev);
  mv.interpolationDecay = GLIDE_DECAY_MS;
  mv.setAttribute?.('interpolation-decay', String(GLIDE_DECAY_MS));
  mv.addEventListener?.('pointerdown', restore, { once: true });
  glideTimers.set(mv, window.setTimeout(restore, GLIDE_DURATION_MS));
}

/**
 * Rewrite an orbit string ("<theta> <phi> <radius>", deg or rad) so the horizontal
 * angle takes the SHORTEST way round from where the camera is now. Without this,
 * going from 350° to 10° spins the model nearly a full turn.
 */
export function shortestOrbit(mv: any, orbit: string): string {
  try {
    const parts = orbit.trim().split(/\s+/);
    const m = /^(-?[\d.]+)(deg|rad)$/.exec(parts[0] || '');
    const cur = mv?.getCameraOrbit?.();
    if (!m || !cur || !Number.isFinite(cur.theta)) return orbit;
    const unitRad = m[2] === 'rad';
    let target = unitRad ? parseFloat(m[1]) : (parseFloat(m[1]) * Math.PI) / 180;
    const TAU = Math.PI * 2;
    target += Math.round((cur.theta - target) / TAU) * TAU;
    parts[0] = unitRad ? `${target}rad` : `${(target * 180) / Math.PI}deg`;
    return parts.join(' ');
  } catch {
    return orbit;
  }
}
