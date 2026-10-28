/**
 * WebXR session for the appliance space-fit check.
 *
 * Why not model-viewer: furniture placement uses model-viewer's WebXR mode,
 * but model-viewer doesn't expose hit-test results, and measuring an opening
 * needs raw hit-test points. This class runs its own `immersive-ar` session
 * (three.js renderer + hit-test + dom-overlay) and does only three things:
 *
 *   1. place  — tap the floor where the appliance goes (true-scale model drops there)
 *   2. measure — tap the top-left and top-right corners of the opening
 *   3. show   — snap the appliance into the opening and draw the verdict outline
 *
 * It makes no fit decisions: the raw points go out through `onMeasured`, the
 * caller runs `measurementFromCorners` + `evaluateFit`, and hands the verdict
 * back through `showVerdict`. DOM labels registered with `registerLabel` are
 * positioned on world anchors every frame without React re-renders.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ProductDimensionsCm, computeTrueScale, dimensionsToMetres, cmToMetres } from './dimensions';
import type { PointMetres } from './fitCheck';

export type FitXRPhase = 'starting' | 'scanning' | 'aim' | 'placed' | 'measuring' | 'measured';

export interface FitXRState {
  phase: FitXRPhase;
  /** Reticle is on a surface right now. */
  reticleVisible: boolean;
  /** That surface is horizontal and facing up (floor-like). */
  reticleOnFloor: boolean;
  /** Corners tapped so far in the measuring phase (0–2). */
  cornerCount: number;
  /** Device pose is fully tracked (not emulated / lost). */
  tracking: boolean;
}

export interface FitXRCallbacks {
  onState: (s: FitXRState) => void;
  onMeasured: (m: { floorY: number; topLeft: PointMetres; topRight: PointMetres }) => void;
  onEnd: () => void;
}

export type VerdictTone = 'ok' | 'bad' | 'neutral';
export type AnchorName = 'top' | 'left' | 'right' | 'overflow' | 'door' | 'model';

export class XRFitUnavailableError extends Error {
  code: 'unsupported' | 'permission' | 'no-overlay' | 'failed';
  constructor(code: XRFitUnavailableError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

const TONE_COLOR: Record<VerdictTone, number> = { ok: 0x2f9e57, bad: 0xd8402f, neutral: 0xffffff };

export const isXRFitSupported = async (): Promise<boolean> => {
  try {
    const xr = (navigator as any).xr;
    return !!xr && (await xr.isSessionSupported('immersive-ar'));
  } catch {
    return false;
  }
};

const stripeTexture = (): THREE.CanvasTexture => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(216,64,47,0.28)';
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = 'rgba(216,64,47,0.95)';
  ctx.lineWidth = 7;
  for (let i = -64; i < 128; i += 18) {
    ctx.beginPath();
    ctx.moveTo(i, 64);
    ctx.lineTo(i + 64, 0);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

const blobShadowTexture = (): THREE.CanvasTexture => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
};

export class XRFitSession {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera();
  private session: any = null;
  private refSpace: any = null;
  private hitSource: any = null;
  private reticle: THREE.Group;
  private placed = new THREE.Group();
  private model: THREE.Object3D | null = null;
  private verdictGroup = new THREE.Group();
  private doorGroup = new THREE.Group();
  private disposables: Array<{ dispose: () => void }> = [];
  private labels = new Map<string, { el: HTMLElement; anchor: AnchorName }>();
  private anchors: Partial<Record<AnchorName, THREE.Vector3>> = {};
  private state: FitXRState = { phase: 'starting', reticleVisible: false, reticleOnFloor: false, cornerCount: 0, tracking: false };
  private lastEmitted = '';
  private floorY: number | null = null;
  private corners: THREE.Vector3[] = [];
  private cornerMarkers: THREE.Object3D[] = [];
  private dimsM: { x: number; y: number; z: number };
  private doorSwingM = 0;
  private ended = false;

  constructor(
    private overlay: HTMLElement,
    private dims: ProductDimensionsCm,
    private cb: FitXRCallbacks,
  ) {
    this.dimsM = dimensionsToMetres(dims);
    this.reticle = this.buildReticle();
    this.scene.add(this.reticle, this.placed, this.verdictGroup);
    this.placed.visible = false;
    this.placed.add(this.doorGroup);
    this.doorGroup.visible = false;

    const hemi = new THREE.HemisphereLight(0xffffff, 0x5a5550, 2.2);
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(0.5, 2, 1);
    this.scene.add(hemi, sun);
  }

  /** Must be called synchronously from a user gesture (tap) — requestSession needs activation. */
  async start(): Promise<void> {
    const xr = (navigator as any).xr;
    if (!xr) throw new XRFitUnavailableError('unsupported', 'WebXR is not available in this browser.');
    let session: any;
    try {
      session = await xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test'],
        optionalFeatures: ['dom-overlay', 'light-estimation'],
        domOverlay: { root: this.overlay },
      });
    } catch (err: any) {
      if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') {
        throw new XRFitUnavailableError('permission', 'Camera access for AR was not allowed.');
      }
      throw new XRFitUnavailableError('unsupported', err?.message || 'This device cannot start an AR session.');
    }
    this.session = session;
    if (!session.domOverlayState) {
      // Without the DOM overlay the customer would see no instructions or controls.
      await session.end().catch(() => {});
      throw new XRFitUnavailableError('no-overlay', 'This browser can’t show on-screen controls in AR.');
    }

    try {
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType('local');
      this.renderer = renderer;
      await renderer.xr.setSession(session);
      this.refSpace = renderer.xr.getReferenceSpace();
      const viewerSpace = await session.requestReferenceSpace('viewer');
      try {
        this.hitSource = await session.requestHitTestSource({ space: viewerSpace, entityTypes: ['plane', 'point'] });
      } catch {
        this.hitSource = await session.requestHitTestSource({ space: viewerSpace });
      }
    } catch (err: any) {
      await session.end().catch(() => {});
      throw new XRFitUnavailableError('failed', err?.message || 'AR could not start.');
    }

    session.addEventListener('select', this.onSelect);
    session.addEventListener('end', this.onSessionEnd);
    this.setState({ phase: 'scanning' });
    this.renderer!.setAnimationLoop(this.onFrame);
  }

  /** Load the appliance GLB, scaled to its true size, base on the floor, front facing +z. */
  async loadModel(url: string, tint?: { hex: string; materialName?: string }): Promise<void> {
    const gltf = await new GLTFLoader().loadAsync(url);
    if (this.ended) return;
    const root: THREE.Object3D = gltf.scene;
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const { scale } = computeTrueScale({ x: size.x, y: size.y, z: size.z }, this.dims);
    const centre = box.getCenter(new THREE.Vector3());
    root.position.set(-centre.x, -box.min.y, -centre.z);
    const holder = new THREE.Group();
    holder.add(root);
    holder.scale.setScalar(scale);
    root.traverse((o: any) => {
      if (o.isMesh) {
        this.disposables.push(o.geometry);
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: any) => this.disposables.push(m));
      }
    });

    const shadowTex = blobShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(this.dimsM.x * 1.5, this.dimsM.z * 1.5), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.002;
    this.disposables.push(shadowTex, shadowMat, shadow.geometry);

    if (this.model) this.placed.remove(this.model);
    const group = new THREE.Group();
    group.add(shadow, holder);
    this.model = group;
    this.placed.add(group);
    if (tint) this.setTint(tint.hex, tint.materialName);
  }

  setTint(hex: string, materialName?: string): void {
    if (!this.model) return;
    const color = new THREE.Color(hex);
    this.model.traverse((o: any) => {
      if (!o.isMesh) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: any) => {
        if (m?.color && (!materialName || m.name === materialName)) m.color.copy(color);
      });
    });
  }

  /** Back to "tap the floor where it goes" — keeps the session, clears any measurement. */
  reposition(): void {
    this.clearMeasurement();
    this.placed.visible = false;
    this.setState({ phase: this.floorY === null ? 'scanning' : 'aim' });
  }

  /** Start tapping corners of the opening. */
  startMeasuring(): void {
    this.clearMeasurement();
    this.setState({ phase: 'measuring', cornerCount: 0 });
  }

  /** Drop the most recent corner (undo). */
  undoCorner(): void {
    const m = this.cornerMarkers.pop();
    if (m) this.verdictGroup.remove(m);
    this.corners.pop();
    this.setState({ phase: 'measuring', cornerCount: this.corners.length });
  }

  /** Swap to another product size (e.g. the shorter model) without restarting the session. */
  setDimensions(dims: ProductDimensionsCm): void {
    this.dims = dims;
    this.dimsM = dimensionsToMetres(dims);
    this.rebuildDoorArc();
  }

  setDoorSwing(cm: number): void {
    this.doorSwingM = cmToMetres(cm);
    this.rebuildDoorArc();
  }

  setDoorVisible(visible: boolean): void {
    this.doorGroup.visible = visible && this.doorSwingM > 0;
  }

  /**
   * Snap the appliance into the measured opening and draw the verdict.
   * `overflowCm` = how far the appliance exceeds the opening (height, and
   * width split per side) — drawn as red striped zones.
   */
  showVerdict(tone: VerdictTone, overflowCm: { height: number; width: number }): void {
    if (this.corners.length < 2 || this.floorY === null) return;
    const [tl, tr] = this.corners;
    const floorY = this.floorY;
    const camPos = this.camera.getWorldPosition(new THREE.Vector3());

    const u = new THREE.Vector3(tr.x - tl.x, 0, tr.z - tl.z).normalize();
    let n = new THREE.Vector3(-u.z, 0, u.x);
    const midFloor = new THREE.Vector3((tl.x + tr.x) / 2, floorY, (tl.z + tr.z) / 2);
    if (n.dot(camPos.clone().sub(midFloor)) < 0) n = n.negate();

    // Front face flush with the opening, facing the customer.
    this.placed.position.copy(midFloor).addScaledVector(n, -this.dimsM.z / 2);
    this.placed.rotation.set(0, Math.atan2(n.x, n.z), 0);
    this.placed.visible = true;

    this.clearVerdictGraphics();
    const topY = (tl.y + tr.y) / 2;
    const openingW = Math.hypot(tr.x - tl.x, tr.z - tl.z);
    const color = TONE_COLOR[tone];
    const front = (p: THREE.Vector3) => p.clone().addScaledVector(n, 0.01);
    const bl = front(new THREE.Vector3(tl.x, floorY, tl.z));
    const br = front(new THREE.Vector3(tr.x, floorY, tr.z));
    const tlF = front(new THREE.Vector3(tl.x, topY, tl.z));
    const trF = front(new THREE.Vector3(tr.x, topY, tr.z));
    for (const [a, b] of [[bl, tlF], [tlF, trF], [trF, br]] as const) {
      this.verdictGroup.add(this.edge(a, b, color, tone === 'neutral'));
    }

    const applianceTop = floorY + this.dimsM.y;
    const halfW = this.dimsM.x / 2;
    const gapEach = Math.max(0, (openingW - this.dimsM.x) / 2);
    const labelY = floorY + this.dimsM.y * 0.55;
    const mid = front(midFloor);
    this.anchors = {
      // Gap above sits between the appliance top and the cabinet; when it's too tall, on the cabinet line.
      top: mid.clone().setY(applianceTop <= topY ? (applianceTop + topY) / 2 : topY),
      left: front(tl.clone().addScaledVector(u, gapEach / 2)).setY(labelY),
      right: front(tr.clone().addScaledVector(u, -gapEach / 2)).setY(labelY),
      overflow: mid.clone().addScaledVector(u, halfW).setY(Math.max(applianceTop, topY)),
      door: mid.clone().addScaledVector(n, Math.max(this.doorSwingM, 0.3) / 2),
      model: mid.clone().setY(floorY + this.dimsM.y * 0.45),
    };

    const stripes = (centre: THREE.Vector3, w: number, h: number) => {
      const tex = stripeTexture();
      tex.repeat.set(Math.max(1, w / 0.05), Math.max(1, h / 0.05));
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.position.copy(centre).addScaledVector(n, 0.005);
      mesh.rotation.set(0, Math.atan2(n.x, n.z), 0);
      mesh.renderOrder = 2;
      this.verdictGroup.add(mesh);
      this.disposables.push(tex, mat, mesh.geometry);
    };
    if (overflowCm.height > 0) {
      const h = cmToMetres(overflowCm.height);
      stripes(mid.clone().setY(topY + h / 2), this.dimsM.x, h);
    }
    if (overflowCm.width > 0) {
      const w = cmToMetres(overflowCm.width) / 2;
      const h = Math.min(applianceTop, topY) - floorY;
      for (const side of [-1, 1]) {
        stripes(mid.clone().addScaledVector(u, side * (halfW - w / 2)).setY(floorY + h / 2), w, h);
      }
    }
  }

  /** Keep `el` pinned over a world anchor. Pass `null` to unregister. */
  registerLabel(id: string, el: HTMLElement | null, anchor: AnchorName): void {
    if (el) this.labels.set(id, { el, anchor });
    else this.labels.delete(id);
  }

  async end(): Promise<void> {
    if (this.session && !this.ended) {
      await this.session.end().catch(() => this.onSessionEnd());
    } else {
      this.onSessionEnd();
    }
  }

  // ── internals ──────────────────────────────────────────────────────────────

  private setState(patch: Partial<FitXRState>) {
    this.state = { ...this.state, ...patch };
    const key = JSON.stringify(this.state);
    if (key !== this.lastEmitted) {
      this.lastEmitted = key;
      this.cb.onState(this.state);
    }
  }

  private buildReticle(): THREE.Group {
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    g.visible = false;
    const ringGeo = new THREE.RingGeometry(0.075, 0.09, 48).rotateX(-Math.PI / 2);
    const dotGeo = new THREE.CircleGeometry(0.018, 24).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false });
    g.add(new THREE.Mesh(ringGeo, mat), new THREE.Mesh(dotGeo, mat));
    this.disposables.push(ringGeo, dotGeo, mat);
    return g;
  }

  /** Thin cylinder between two points — WebGL ignores lineWidth, so lines would be 1px. */
  private edge(a: THREE.Vector3, b: THREE.Vector3, color: number, dashed: boolean): THREE.Object3D {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, depthTest: false });
    this.disposables.push(mat);
    const len = a.distanceTo(b);
    const segLen = dashed ? 0.03 : len;
    const gap = dashed ? 0.02 : 0;
    const dir = b.clone().sub(a).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    for (let s = 0; s < len - 1e-4; s += segLen + gap) {
      const l = Math.min(segLen, len - s);
      const geo = new THREE.CylinderGeometry(0.004, 0.004, l, 8);
      this.disposables.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(a).addScaledVector(dir, s + l / 2);
      m.quaternion.copy(quat);
      m.renderOrder = 3;
      group.add(m);
    }
    return group;
  }

  private rebuildDoorArc() {
    this.doorGroup.clear();
    if (this.doorSwingM <= 0) return;
    // Dotted quarter-circle swing from the hinge side, on the floor in front.
    const geo = new THREE.CircleGeometry(0.008, 12).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false });
    this.disposables.push(geo, mat);
    const hinge = new THREE.Vector3(-this.dimsM.x / 2, 0.003, this.dimsM.z / 2);
    const r = this.doorSwingM;
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * (Math.PI / 2);
      const dot = new THREE.Mesh(geo, mat);
      dot.position.set(hinge.x + Math.cos(a) * r, 0.003, hinge.z + Math.sin(a) * r);
      this.doorGroup.add(dot);
    }
  }

  private clearVerdictGraphics() {
    for (const child of [...this.verdictGroup.children]) {
      if (!this.cornerMarkers.includes(child)) this.verdictGroup.remove(child);
    }
    this.anchors = {};
  }

  private clearMeasurement() {
    this.verdictGroup.clear();
    this.cornerMarkers = [];
    this.corners = [];
    this.anchors = {};
  }

  private onSelect = () => {
    const { phase, reticleVisible, reticleOnFloor } = this.state;
    if (!reticleVisible) return;
    const p = new THREE.Vector3().setFromMatrixPosition(this.reticle.matrix);
    if (phase === 'aim' && reticleOnFloor) {
      this.floorY = p.y;
      const camPos = this.camera.getWorldPosition(new THREE.Vector3());
      this.placed.position.copy(p);
      const yaw = Math.atan2(camPos.x - p.x, camPos.z - p.z);
      this.placed.rotation.set(0, yaw, 0);
      this.placed.visible = true;
      const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      this.anchors = {
        model: p.clone().setY(p.y + this.dimsM.y * 0.45),
        door: p.clone().addScaledVector(forward, this.dimsM.z / 2 + Math.max(this.doorSwingM, 0.3) / 2),
      };
      this.setState({ phase: 'placed' });
    } else if (phase === 'measuring' && this.corners.length < 2) {
      this.corners.push(p);
      const geo = new THREE.SphereGeometry(0.012, 16, 12);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false });
      this.disposables.push(geo, mat);
      const marker = new THREE.Mesh(geo, mat);
      marker.position.copy(p);
      this.cornerMarkers.push(marker);
      this.verdictGroup.add(marker);
      if (this.corners.length === 2 && this.floorY !== null) {
        this.setState({ phase: 'measured', cornerCount: 2 });
        const toPoint = (v: THREE.Vector3): PointMetres => ({ x: v.x, y: v.y, z: v.z });
        this.cb.onMeasured({ floorY: this.floorY, topLeft: toPoint(this.corners[0]), topRight: toPoint(this.corners[1]) });
      } else {
        this.setState({ cornerCount: this.corners.length });
      }
    }
  };

  private onFrame = (_t: number, frame: any) => {
    if (!frame || !this.renderer) return;
    const viewerPose = frame.getViewerPose(this.refSpace);
    const tracking = !!viewerPose && !viewerPose.emulatedPosition;

    let reticleVisible = false;
    let reticleOnFloor = false;
    const results = this.hitSource ? frame.getHitTestResults(this.hitSource) : [];
    if (results.length > 0) {
      const pose = results[0].getPose(this.refSpace);
      if (pose) {
        this.reticle.matrix.fromArray(pose.transform.matrix);
        // Column 1 is the surface normal; mostly +y means an upward-facing surface.
        reticleOnFloor = this.reticle.matrix.elements[5] > 0.75;
        reticleVisible = true;
      }
    }
    const { phase } = this.state;
    const aiming = phase === 'scanning' || phase === 'aim' || phase === 'measuring';
    this.reticle.visible = reticleVisible && aiming;

    const patch: Partial<FitXRState> = { tracking, reticleVisible, reticleOnFloor };
    if (phase === 'scanning' && reticleOnFloor) patch.phase = 'aim';
    this.setState(patch);

    this.renderer.render(this.scene, this.camera);
    this.positionLabels();
  };

  private positionLabels() {
    if (this.labels.size === 0 || !this.renderer) return;
    const cam = this.renderer.xr.getCamera();
    const { width, height } = this.overlay.getBoundingClientRect();
    const v = new THREE.Vector3();
    this.labels.forEach(({ el, anchor }) => {
      const p = this.anchors[anchor];
      if (!p) {
        el.style.visibility = 'hidden';
        return;
      }
      v.copy(p).project(cam);
      const inFront = v.z < 1 && v.z > -1;
      el.style.visibility = inFront ? 'visible' : 'hidden';
      el.style.transform = `translate(${((v.x + 1) / 2) * width}px, ${((1 - v.y) / 2) * height}px) translate(-50%, -50%)`;
    });
  }

  private onSessionEnd = () => {
    if (this.ended) return;
    this.ended = true;
    try {
      this.hitSource?.cancel?.();
    } catch {
      /* already cancelled */
    }
    this.session?.removeEventListener('select', this.onSelect);
    this.session?.removeEventListener('end', this.onSessionEnd);
    this.renderer?.setAnimationLoop(null);
    this.disposables.forEach((d) => {
      try {
        d.dispose();
      } catch {
        /* ignore */
      }
    });
    this.disposables = [];
    this.renderer?.dispose();
    this.renderer = null;
    this.labels.clear();
    this.cb.onEnd();
  };
}
