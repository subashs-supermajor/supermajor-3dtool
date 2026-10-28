/**
 * Helpers for snapshotting and restoring a <model-viewer> camera pose.
 *
 * The whole point of a snapshot is that Reset restores the *exact* camera the
 * model was framed with when it first loaded — never a hard-coded orbit. A
 * snapshot is plain data so it can live on a ref (or be stashed on the element
 * as `__originalCameraState` for sibling inspectors to read).
 */
export interface CameraSnapshot {
  /** "<theta>rad <phi>rad <radius>m" — the exact string the camera-orbit setter wants back. */
  orbit: string;
  /** "<x>m <y>m <z>m" — the resolved (non-"auto") camera target. */
  target: string;
  /** Framed field of view in degrees (what the field-of-view attribute expects). */
  fov: number;
}

/**
 * Read the model-viewer's current camera pose. `getCameraOrbit()` already
 * returns angles in radians and radius in metres, which is exactly what the
 * camera-orbit setter accepts, so the pose round-trips with no unit juggling
 * and no re-framing.
 *
 * `fovDeg` is passed in rather than read from `getFieldOfView()` on purpose:
 * `getFieldOfView()` returns the aspect-adjusted *vertical* FOV, but the
 * `field-of-view` attribute is interpreted as the *framed* FOV and adjusted
 * again on the way in — feeding the adjusted value back would double-adjust it
 * on non-landscape viewports. The framed FOV is simply the value the slider is
 * driving.
 */
export function captureCameraSnapshot(mv: any, fovDeg: number): CameraSnapshot | null {
  if (!mv || typeof mv.getCameraOrbit !== 'function') return null;
  try {
    const o = mv.getCameraOrbit();
    const t = mv.getCameraTarget();
    if (!o || !t) return null;
    if (![o.theta, o.phi, o.radius, t.x, t.y, t.z].every((n) => Number.isFinite(n))) return null;
    const fov = Number.isFinite(fovDeg) ? Math.round(fovDeg) : 29;
    return {
      orbit: `${o.theta}rad ${o.phi}rad ${o.radius}m`,
      target: `${t.x}m ${t.y}m ${t.z}m`,
      fov,
    };
  } catch {
    return null;
  }
}

/**
 * Push a snapshot back onto the model-viewer and snap straight to it (no
 * fly-through) so Reset lands on the exact original framing. Only the camera is
 * touched — materials, hotspots, variants, animations, lighting and model
 * transforms are all left alone.
 */
export function applyCameraSnapshot(mv: any, snap: CameraSnapshot | null | undefined): void {
  if (!mv || !snap) return;
  try {
    mv.setAttribute('min-field-of-view', '10deg');
    mv.setAttribute('max-field-of-view', '90deg');
    mv.setAttribute('field-of-view', `${snap.fov}deg`);
    mv.fieldOfView = `${snap.fov}deg`;
    mv.setAttribute('camera-target', snap.target);
    mv.cameraTarget = snap.target;
    mv.setAttribute('camera-orbit', snap.orbit);
    mv.cameraOrbit = snap.orbit;
    if (typeof mv.jumpCameraToGoal === 'function') mv.jumpCameraToGoal();
  } catch (err) {
    console.warn('applyCameraSnapshot failed:', err);
  }
}
