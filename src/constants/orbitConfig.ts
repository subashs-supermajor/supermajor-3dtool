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
