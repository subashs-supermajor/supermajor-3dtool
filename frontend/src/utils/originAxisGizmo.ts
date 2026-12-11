import * as THREE from 'three';

export type GizmoAxis = 'x' | 'y' | 'z';

export interface OriginAxisGizmoInstance {
  group: THREE.Group;
  size: number;
  updatePosition: (pos: { x: number; y: number; z: number }, scale?: number) => void;
  pickAxis: (raycaster: THREE.Raycaster) => GizmoAxis | null;
  getAxisTipWorldPosition: (axis: GizmoAxis) => THREE.Vector3;
  getAxisCubeWorldPosition: (axis: GizmoAxis) => THREE.Vector3;
  setHoveredAxis: (axis: GizmoAxis | null) => void;
  dispose: () => void;
}

/**
 * Creates an interactive 3D origin axis gizmo matching Image 2:
 * - Red (+X) axis with white cube and red cone arrow
 * - Blue (+Y) UP axis with white cube and blue cone arrow
 * - Green (+Z) FORWARD axis with white cube and green sphere tip
 * - 3 colored quadrant rotation arcs:
 *   - Blue arc in X-Z plane
 *   - Green arc in X-Y plane
 *   - Red/Pink arc in Y-Z plane
 * - Center origin gray sphere
 */
export function createOriginAxisGizmo(initialSize: number = 0.22): OriginAxisGizmoInstance {
  const group = new THREE.Group();
  group.name = '__supermajor_origin_axis_gizmo__';
  (group as any).__supermajor_gizmo__ = true;
  group.renderOrder = 9999;

  const disposables: Array<{ dispose: () => void }> = [];

  const createMaterial = (color: number, opacity: number = 0.95) => {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    disposables.push(mat);
    return mat;
  };

  const createLineMaterial = (color: number, opacity: number = 0.9) => {
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      linewidth: 2,
    });
    disposables.push(mat);
    return mat;
  };

  // Color Palette matching Image 2
  const RED_COLOR = 0xef4444; // X axis
  const BLUE_COLOR = 0x0ea5e9; // Y axis (UP)
  const GREEN_COLOR = 0x10b981; // Z axis (Forward)
  const CUBE_COLOR = 0xf8fafc;
  const CUBE_EDGE_COLOR = 0x64748b;
  const CENTER_COLOR = 0x94a3b8;

  const L = initialSize;
  const rodRadius = Math.max(L * 0.016, 0.003);
  const coneRadius = Math.max(L * 0.095, 0.018);
  const coneHeight = Math.max(L * 0.22, 0.04);
  const cubeSize = Math.max(L * 0.12, 0.022);
  const sphereRadius = Math.max(L * 0.085, 0.016);
  const arcRadius = L * 0.75;
  const centerRadius = Math.max(L * 0.065, 0.012);
  const hitRadius = Math.max(coneRadius * 2.2, 0.035);

  const axisMeshes: Record<GizmoAxis, THREE.Object3D[]> = {
    x: [],
    y: [],
    z: [],
  };

  // --- 1. Center Origin Sphere ---
  const centerGeo = new THREE.SphereGeometry(centerRadius, 16, 16);
  disposables.push(centerGeo);
  const centerMat = createMaterial(CENTER_COLOR, 0.9);
  const centerMesh = new THREE.Mesh(centerGeo, centerMat);
  centerMesh.renderOrder = 10002;
  group.add(centerMesh);

  // Helper to build a cube with subtle border edges
  const makeCube = (axis: GizmoAxis, pos: THREE.Vector3) => {
    const cubeGeo = new THREE.BoxGeometry(cubeSize, cubeSize, cubeSize);
    disposables.push(cubeGeo);
    const cubeMat = createMaterial(CUBE_COLOR, 0.98);
    const cube = new THREE.Mesh(cubeGeo, cubeMat);
    cube.position.copy(pos);
    cube.renderOrder = 10001;
    cube.userData = { axis, type: 'cube' };

    const edgeGeo = new THREE.EdgesGeometry(cubeGeo);
    disposables.push(edgeGeo);
    const edgeMat = createLineMaterial(CUBE_EDGE_COLOR, 0.85);
    const edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
    edgeLines.renderOrder = 10002;
    cube.add(edgeLines);

    group.add(cube);
    axisMeshes[axis].push(cube);
    return cube;
  };

  // Helper for invisible generous raycast hit volume
  const makeHitVolume = (axis: GizmoAxis, dir: 'x' | 'y' | 'z') => {
    const hitGeo = new THREE.CylinderGeometry(hitRadius, hitRadius, L * 1.05, 8);
    disposables.push(hitGeo);
    hitGeo.translate(0, (L * 1.05) / 2, 0);
    if (dir === 'x') {
      hitGeo.rotateZ(-Math.PI / 2);
    } else if (dir === 'z') {
      hitGeo.rotateX(Math.PI / 2);
    }
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
    });
    disposables.push(hitMat);
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.renderOrder = 10005;
    hitMesh.userData = { axis, type: 'hit' };
    group.add(hitMesh);
    axisMeshes[axis].push(hitMesh);
    return hitMesh;
  };

  // --- 2. X Axis (Red) ---
  const xRodGeo = new THREE.CylinderGeometry(rodRadius, rodRadius, L - coneHeight, 12);
  disposables.push(xRodGeo);
  xRodGeo.translate(0, (L - coneHeight) / 2, 0);
  xRodGeo.rotateZ(-Math.PI / 2);
  const xRodMat = createMaterial(RED_COLOR);
  const xRod = new THREE.Mesh(xRodGeo, xRodMat);
  xRod.renderOrder = 9999;
  xRod.userData = { axis: 'x', type: 'rod' };
  group.add(xRod);
  axisMeshes.x.push(xRod);

  makeCube('x', new THREE.Vector3(L * 0.45, 0, 0));

  const xConeGeo = new THREE.ConeGeometry(coneRadius, coneHeight, 20);
  disposables.push(xConeGeo);
  xConeGeo.rotateZ(-Math.PI / 2);
  const xConeMat = createMaterial(RED_COLOR);
  const xCone = new THREE.Mesh(xConeGeo, xConeMat);
  xCone.position.set(L - coneHeight / 2, 0, 0);
  xCone.renderOrder = 10000;
  xCone.userData = { axis: 'x', type: 'arrow' };
  group.add(xCone);
  axisMeshes.x.push(xCone);

  makeHitVolume('x', 'x');

  // --- 3. Y Axis (Blue - UP) ---
  const yRodGeo = new THREE.CylinderGeometry(rodRadius, rodRadius, L - coneHeight, 12);
  disposables.push(yRodGeo);
  yRodGeo.translate(0, (L - coneHeight) / 2, 0);
  const yRodMat = createMaterial(BLUE_COLOR);
  const yRod = new THREE.Mesh(yRodGeo, yRodMat);
  yRod.renderOrder = 9999;
  yRod.userData = { axis: 'y', type: 'rod' };
  group.add(yRod);
  axisMeshes.y.push(yRod);

  makeCube('y', new THREE.Vector3(0, L * 0.45, 0));

  const yConeGeo = new THREE.ConeGeometry(coneRadius, coneHeight, 20);
  disposables.push(yConeGeo);
  const yConeMat = createMaterial(BLUE_COLOR);
  const yCone = new THREE.Mesh(yConeGeo, yConeMat);
  yCone.position.set(0, L - coneHeight / 2, 0);
  yCone.renderOrder = 10000;
  yCone.userData = { axis: 'y', type: 'arrow' };
  group.add(yCone);
  axisMeshes.y.push(yCone);

  makeHitVolume('y', 'y');

  // --- 4. Z Axis (Green - Forward) ---
  const zRodGeo = new THREE.CylinderGeometry(rodRadius, rodRadius, L - sphereRadius, 12);
  disposables.push(zRodGeo);
  zRodGeo.translate(0, (L - sphereRadius) / 2, 0);
  zRodGeo.rotateX(Math.PI / 2);
  const zRodMat = createMaterial(GREEN_COLOR);
  const zRod = new THREE.Mesh(zRodGeo, zRodMat);
  zRod.renderOrder = 9999;
  zRod.userData = { axis: 'z', type: 'rod' };
  group.add(zRod);
  axisMeshes.z.push(zRod);

  makeCube('z', new THREE.Vector3(0, 0, L * 0.45));

  const zTipGeo = new THREE.SphereGeometry(sphereRadius, 20, 20);
  disposables.push(zTipGeo);
  const zTipMat = createMaterial(GREEN_COLOR);
  const zTip = new THREE.Mesh(zTipGeo, zTipMat);
  zTip.position.set(0, 0, L - sphereRadius / 2);
  zTip.renderOrder = 10000;
  zTip.userData = { axis: 'z', type: 'arrow' };
  group.add(zTip);
  axisMeshes.z.push(zTip);

  makeHitVolume('z', 'z');

  // --- 5. Three Curved Rotation Arcs (Matching Image 2) ---
  const ARC_SEGMENTS = 36;

  // Arc 1: X-Z plane (between +X and +Z) -> Blue arc
  const xzPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= ARC_SEGMENTS; i++) {
    const theta = (i / ARC_SEGMENTS) * (Math.PI / 2);
    xzPoints.push(new THREE.Vector3(arcRadius * Math.cos(theta), 0, arcRadius * Math.sin(theta)));
  }
  const xzGeo = new THREE.BufferGeometry().setFromPoints(xzPoints);
  disposables.push(xzGeo);
  const xzLine = new THREE.Line(xzGeo, createLineMaterial(BLUE_COLOR, 0.95));
  xzLine.renderOrder = 9998;
  group.add(xzLine);

  // Arc 2: X-Y plane (between +X and +Y) -> Green arc
  const xyPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= ARC_SEGMENTS; i++) {
    const theta = (i / ARC_SEGMENTS) * (Math.PI / 2);
    xyPoints.push(new THREE.Vector3(arcRadius * Math.cos(theta), arcRadius * Math.sin(theta), 0));
  }
  const xyGeo = new THREE.BufferGeometry().setFromPoints(xyPoints);
  disposables.push(xyGeo);
  const xyLine = new THREE.Line(xyGeo, createLineMaterial(GREEN_COLOR, 0.95));
  xyLine.renderOrder = 9998;
  group.add(xyLine);

  // Arc 3: Y-Z plane (between +Z and +Y) -> Pink/Red arc
  const yzPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= ARC_SEGMENTS; i++) {
    const theta = (i / ARC_SEGMENTS) * (Math.PI / 2);
    yzPoints.push(new THREE.Vector3(0, arcRadius * Math.sin(theta), arcRadius * Math.cos(theta)));
  }
  const yzGeo = new THREE.BufferGeometry().setFromPoints(yzPoints);
  disposables.push(yzGeo);
  const yzLine = new THREE.Line(yzGeo, createLineMaterial(RED_COLOR, 0.95));
  yzLine.renderOrder = 9998;
  group.add(yzLine);

  let hoveredAxis: GizmoAxis | null = null;

  return {
    group,
    size: L,

    updatePosition: (pos, scale) => {
      group.position.set(pos.x, pos.y, pos.z);
      if (scale && scale > 0) {
        group.scale.set(scale, scale, scale);
      }
      group.updateMatrixWorld(true);
    },

    pickAxis: (raycaster: THREE.Raycaster): GizmoAxis | null => {
      if (!group.visible) return null;
      group.updateMatrixWorld(true);
      const intersects = raycaster.intersectObjects(group.children, true);
      for (const hit of intersects) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj && obj !== group) {
          if (obj.userData?.axis) {
            return obj.userData.axis as GizmoAxis;
          }
          obj = obj.parent;
        }
      }
      return null;
    },

    getAxisTipWorldPosition: (axis: GizmoAxis): THREE.Vector3 => {
      group.updateMatrixWorld(true);
      const local = new THREE.Vector3(
        axis === 'x' ? L : 0,
        axis === 'y' ? L : 0,
        axis === 'z' ? L : 0
      );
      return group.localToWorld(local);
    },

    getAxisCubeWorldPosition: (axis: GizmoAxis): THREE.Vector3 => {
      group.updateMatrixWorld(true);
      const local = new THREE.Vector3(
        axis === 'x' ? L * 0.45 : 0,
        axis === 'y' ? L * 0.45 : 0,
        axis === 'z' ? L * 0.45 : 0
      );
      return group.localToWorld(local);
    },

    setHoveredAxis: (axis: GizmoAxis | null) => {
      if (hoveredAxis === axis) return;
      hoveredAxis = axis;

      (['x', 'y', 'z'] as GizmoAxis[]).forEach((ax) => {
        const isTarget = ax === axis;
        const meshes = axisMeshes[ax];
        meshes.forEach((mesh) => {
          if (mesh.userData?.type === 'arrow' || mesh.userData?.type === 'cube') {
            const s = isTarget ? 1.25 : 1.0;
            mesh.scale.set(s, s, s);
          }
        });
      });
    },

    dispose: () => {
      if (group.parent) {
        group.parent.remove(group);
      }
      disposables.forEach((item) => {
        try {
          item.dispose();
        } catch {}
      });
    },
  };
}
