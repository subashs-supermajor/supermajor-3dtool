import * as THREE from 'three';
import { isNonModelMesh as isNonModelMeshShared } from './sceneMeshFilter';

/**
 * Standard exploded view displacement multiplier.
 * maxDisplacement = maxModelDimension * EXPLODE_DISTANCE_FACTOR.
 */
export const EXPLODE_DISTANCE_FACTOR = 0.75;

/**
 * State captured once per mesh when the model is loaded.
 * All subsequent slider updates and animation frames operate
 * strictly relative to originalPosition with zero cumulative drift.
 */
export interface PartExplodeState {
  originalPosition: THREE.Vector3;
  localDirection: THREE.Vector3;
  worldDirection: THREE.Vector3;
  bounds: THREE.Box3;
  center: THREE.Vector3;
  size: THREE.Vector3;
  scaleFactor: number;
  groupName?: string;
}

export interface ModelViewerExplodeCache {
  scene: any;
  sceneUuid: string;
  meshCount: number;
  maxModelDimension: number;
  modelCenter: THREE.Vector3;
  parts: Map<any, PartExplodeState>;
}

// Per-viewer and per-scene caches to guarantee isolation across remounts,
// model replacements, and variant switches.
const viewerExplodeCache = new WeakMap<any, ModelViewerExplodeCache>();
const sceneExplodeCache = new WeakMap<any, ModelViewerExplodeCache>();

/**
 * Robustly inspects a <model-viewer> DOM element or Three.js container
 * to extract its active Three.js Scene or Model root.
 */
export function getThreeScene(modelViewer: any): any | null {
  if (!modelViewer) return null;

  if (modelViewer.scene?.isScene || modelViewer.scene?.children) {
    return modelViewer.scene;
  }

  const symbols = Object.getOwnPropertySymbols(modelViewer);
  for (const sym of symbols) {
    try {
      const val = modelViewer[sym];
      if (val && typeof val === 'object') {
        if (val.isScene || val.isObject3D) {
          return val;
        }
        if (val.scene && (val.scene.isScene || val.scene.children)) {
          return val.scene;
        }
        if (val.model && (val.model.scene || val.model.children)) {
          return val.model.scene || val.model;
        }
        if (val.currentGLTF && val.currentGLTF.scene) {
          return val.currentGLTF.scene;
        }
        if (val.target && val.target.scene) {
          return val.target.scene;
        }
      }
    } catch {}
  }

  return null;
}

/**
 * Filter out technical helper objects, shadow planes, ground planes,
 * highlight overlays, and debug geometry so they do not participate in explosion.
 */
const EXCLUDE_NAME_PATTERNS = [
  'shadow',
  'ground',
  'grid',
  'floor',
  'helper',
  'highlight',
  'debug',
  'gizmo',
  'collision',
  'hitbox',
  'boundingbox',
];

function isHelperOrEnvironmentMesh(mesh: any): boolean {
  if (!mesh || !mesh.isMesh || !mesh.geometry) return true;

  // Catches model-viewer's unnamed contact-shadow floor/blur plane via
  // userData.noHit and camera-parentage — the name/material checks below
  // alone miss it (see sceneMeshFilter.ts for why).
  if (isNonModelMeshShared(mesh)) return true;

  const objName = (mesh.name || '').toLowerCase();

  // Highlight overlays & internal tool helpers
  if (
    mesh.__isMaterialHighlight ||
    objName === '__material_highlight__' ||
    objName === '__supermajor_3d_grid__' ||
    objName.startsWith('__')
  ) {
    return true;
  }

  // Shadow materials & depth materials
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  if (mats.some((m: any) => m && (m.isShadowMaterial || m.type === 'ShadowMaterial' || m.isMeshDepthMaterial))) {
    return true;
  }

  // Specific helper name patterns
  for (const pattern of EXCLUDE_NAME_PATTERNS) {
    if (objName.includes(pattern)) {
      return true;
    }
  }

  // Ground / floor plane geometry
  const geoType = (mesh.geometry.type || '').toLowerCase();
  if (
    geoType.includes('plane') &&
    (objName.includes('floor') || objName.includes('ground') || objName.includes('shadow') || objName.includes('base_plane'))
  ) {
    return true;
  }

  // Check if mesh has valid geometry with vertices
  const positionAttr = mesh.geometry.attributes?.position;
  if (!positionAttr || positionAttr.count === 0) {
    return true;
  }

  return false;
}

/**
 * Collect all renderable model meshes while excluding technical helpers.
 */
function collectModelMeshes(scene: any): any[] {
  const meshes: any[] = [];
  scene.traverse?.((obj: any) => {
    if (obj.isMesh && !isHelperOrEnvironmentMesh(obj)) {
      meshes.push(obj);
    }
  });
  return meshes;
}

/**
 * Conservatively identifies logical part groups/sub-assemblies in the hierarchy.
 * Returns a map of mesh -> group ancestor node (if part of a valid sub-assembly).
 */
function identifyPartGroups(meshes: any[], scene: any): Map<any, any> {
  const meshToGroup = new Map<any, any>();
  if (meshes.length <= 2) return meshToGroup;

  // Count how many meshes descend from each ancestor node
  const ancestorMeshCounts = new Map<any, number>();
  for (const mesh of meshes) {
    let curr = mesh.parent;
    while (curr && curr !== scene) {
      ancestorMeshCounts.set(curr, (ancestorMeshCounts.get(curr) || 0) + 1);
      curr = curr.parent;
    }
  }

  // An ancestor is a meaningful logical group if:
  // 1. It contains >= 2 meshes (forms a sub-assembly)
  // 2. It contains <= 75% of the total meshes (not the entire model root)
  const maxGroupMeshCount = Math.floor(meshes.length * 0.75);

  for (const mesh of meshes) {
    let candidateGroup: any = null;
    let curr = mesh.parent;
    while (curr && curr !== scene) {
      const count = ancestorMeshCounts.get(curr) || 0;
      if (count >= 2 && count <= maxGroupMeshCount) {
        // Pick the highest valid component ancestor below scene root
        candidateGroup = curr;
      }
      curr = curr.parent;
    }

    if (candidateGroup) {
      meshToGroup.set(mesh, candidateGroup);
    }
  }

  return meshToGroup;
}

/**
 * Deterministic fallback direction generator using a Fibonacci sphere (golden spiral).
 * Produces uniform, stable, repeatable outward 3D directions without using Math.random().
 */
function getDeterministicFallbackDirection(index: number, total: number): THREE.Vector3 {
  if (total <= 1) return new THREE.Vector3(0, 1, 0);

  const phi = (1 + Math.sqrt(5)) / 2; // Golden ratio ~1.6180339887
  const y = 1 - (index / (total - 1)) * 2; // From +1 down to -1
  const radius = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = 2 * Math.PI * (index / phi);
  const x = Math.cos(theta) * radius;
  const z = Math.sin(theta) * radius;

  return new THREE.Vector3(x, y, z).normalize();
}

/**
 * Builds the complete explode cache for a loaded model scene.
 * Computed ONCE when a model is loaded or variant changes.
 */
function buildExplodeCache(scene: any): ModelViewerExplodeCache | null {
  const meshes = collectModelMeshes(scene);
  if (meshes.length === 0) return null;

  // Ensure world transformation matrices are fully synchronized
  scene.updateMatrixWorld?.(true);

  // 1. Calculate world-space bounding boxes and centers for all product meshes
  const meshWorldBoxes = new Map<any, THREE.Box3>();
  const meshWorldCenters = new Map<any, THREE.Vector3>();
  const modelBox = new THREE.Box3();

  for (const mesh of meshes) {
    mesh.geometry?.computeBoundingBox?.();
    const box = new THREE.Box3().setFromObject(mesh);
    if (!box.isEmpty() && Number.isFinite(box.min.x)) {
      meshWorldBoxes.set(mesh, box);
      const center = box.getCenter(new THREE.Vector3());
      meshWorldCenters.set(mesh, center);
      modelBox.union(box);
    }
  }

  if (modelBox.isEmpty() || !Number.isFinite(modelBox.min.x)) {
    return null;
  }

  const modelCenter = modelBox.getCenter(new THREE.Vector3());
  const modelSize = modelBox.getSize(new THREE.Vector3());
  const maxModelDimension = Math.max(modelSize.x, modelSize.y, modelSize.z);

  if (!Number.isFinite(maxModelDimension) || maxModelDimension < 1e-4) {
    return null;
  }

  const parts = new Map<any, PartExplodeState>();

  // Edge case: single-mesh model. Leave scaleFactor = 0 so slider doesn't displace the entire model.
  if (meshes.length <= 1) {
    const mesh = meshes[0];
    const box = meshWorldBoxes.get(mesh) || modelBox;
    const center = meshWorldCenters.get(mesh) || modelCenter;
    const size = box.getSize(new THREE.Vector3());

    parts.set(mesh, {
      originalPosition: mesh.position.clone(),
      localDirection: new THREE.Vector3(0, 0, 0),
      worldDirection: new THREE.Vector3(0, 0, 0),
      bounds: box,
      center,
      size,
      scaleFactor: 0,
      groupName: undefined,
    });

    return {
      scene,
      sceneUuid: scene.uuid || '',
      meshCount: meshes.length,
      maxModelDimension,
      modelCenter,
      parts,
    };
  }

  // 2. Identify logical sub-assemblies (groups)
  const meshToGroup = identifyPartGroups(meshes, scene);
  const groupBounds = new Map<any, THREE.Box3>();
  const groupCenters = new Map<any, THREE.Vector3>();
  const groupDirections = new Map<any, THREE.Vector3>();

  for (const [mesh, groupNode] of meshToGroup.entries()) {
    const box = meshWorldBoxes.get(mesh);
    if (!box) continue;
    if (!groupBounds.has(groupNode)) {
      groupBounds.set(groupNode, new THREE.Box3());
    }
    groupBounds.get(groupNode)!.union(box);
  }

  for (const [groupNode, gBox] of groupBounds.entries()) {
    const gCenter = gBox.getCenter(new THREE.Vector3());
    groupCenters.set(groupNode, gCenter);
    const gDir = new THREE.Vector3().subVectors(gCenter, modelCenter);
    if (gDir.lengthSq() >= 1e-4) {
      groupDirections.set(groupNode, gDir.normalize());
    }
  }

  // 3. Stable sort for deterministic fallback indexing (by name + uuid or id)
  const fallbackMeshes: any[] = [];

  // 4. Calculate world and local explosion directions per mesh
  for (let i = 0; i < meshes.length; i++) {
    const mesh = meshes[i];
    const origLocalPos = mesh.position.clone();
    const origWorldPos = new THREE.Vector3();
    mesh.getWorldPosition(origWorldPos);

    const box = meshWorldBoxes.get(mesh) || new THREE.Box3().setFromObject(mesh);
    const center = meshWorldCenters.get(mesh) || box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());

    // Hierarchy of direction determination:
    // Priority 1: World-space geometry bounding box center relative to model center
    let worldDir = new THREE.Vector3().subVectors(center, modelCenter);

    // If part of a logical group with a valid outward direction, use group direction
    const groupNode = meshToGroup.get(mesh);
    if (groupNode && groupDirections.has(groupNode)) {
      worldDir = groupDirections.get(groupNode)!.clone();
    }

    // Priority 2: Check dominant axis / bounding box extents if center coincides with model centroid
    if (worldDir.lengthSq() < 1e-4) {
      const xDiff = (box.max.x - modelCenter.x) + (box.min.x - modelCenter.x);
      const yDiff = (box.max.y - modelCenter.y) + (box.min.y - modelCenter.y);
      const zDiff = (box.max.z - modelCenter.z) + (box.min.z - modelCenter.z);

      if (Math.abs(xDiff) > 1e-4 || Math.abs(yDiff) > 1e-4 || Math.abs(zDiff) > 1e-4) {
        worldDir.set(xDiff, yDiff, zDiff);
      }
    }

    // If still near zero, queue for deterministic Fibonacci sphere fallback
    if (worldDir.lengthSq() < 1e-4) {
      fallbackMeshes.push(mesh);
      worldDir = new THREE.Vector3(0, 0, 0); // Will be assigned in fallback pass
    } else {
      worldDir.normalize();
    }

    // Part-aware displacement scaling: prevent tiny parts (screws, pins) from separating excessively far.
    // If part of a logical group, use the group's overall dimensions so all parts in the assembly move together!
    const effectiveBox = (groupNode && groupBounds.has(groupNode)) ? groupBounds.get(groupNode)! : box;
    const effectiveSize = effectiveBox.getSize(new THREE.Vector3());
    const partDim = Math.max(effectiveSize.x, effectiveSize.y, effectiveSize.z);
    const ratio = partDim / maxModelDimension;
    const scaleFactor = ratio < 0.15 ? 0.5 + 0.5 * Math.max(0, ratio / 0.15) : 1.0;

    parts.set(mesh, {
      originalPosition: origLocalPos,
      localDirection: new THREE.Vector3(),
      worldDirection: worldDir,
      bounds: box,
      center,
      size,
      scaleFactor,
      groupName: groupNode?.name,
    });
  }

  // Resolve deterministic fallbacks if any meshes coincided with model center
  if (fallbackMeshes.length > 0) {
    // Sort stable by name or uuid
    fallbackMeshes.sort((a, b) => {
      const keyA = (a.name || '') + '_' + (a.uuid || a.id || '');
      const keyB = (b.name || '') + '_' + (b.uuid || b.id || '');
      return keyA.localeCompare(keyB);
    });

    for (let fIdx = 0; fIdx < fallbackMeshes.length; fIdx++) {
      const mesh = fallbackMeshes[fIdx];
      const part = parts.get(mesh);
      if (part) {
        part.worldDirection = getDeterministicFallbackDirection(fIdx, fallbackMeshes.length);
      }
    }
  }

  // 5. Convert world explosion directions into mesh parent local space
  // This takes into account parent rotations, translations, and non-uniform/uniform scale,
  // preventing parent scale from compounding the displacement!
  for (const mesh of meshes) {
    const part = parts.get(mesh);
    if (!part) continue;

    const origLocalPos = part.originalPosition;
    const origWorldPos = new THREE.Vector3();
    mesh.getWorldPosition(origWorldPos);

    // Calculate the target world position for 1.0 unit world displacement
    const unitWorldTarget = origWorldPos.clone().add(part.worldDirection);

    // Convert target world position into parent local coordinate space
    const parent = mesh.parent;
    let unitLocalTarget: THREE.Vector3;
    if (parent) {
      parent.updateMatrixWorld?.(true);
      unitLocalTarget = parent.worldToLocal(unitWorldTarget.clone());
    } else {
      unitLocalTarget = unitWorldTarget.clone();
    }

    // localDirection is the delta vector in parent local coordinates per 1 unit world displacement
    part.localDirection = unitLocalTarget.sub(origLocalPos);
  }

  return {
    scene,
    sceneUuid: scene.uuid || '',
    meshCount: meshes.length,
    maxModelDimension,
    modelCenter,
    parts,
  };
}

/**
 * Retrieves the explode cache for the current model, or rebuilds it if
 * the model or scene has changed/reloaded.
 */
function getOrInitExplodeCache(modelViewer: any, scene: any): ModelViewerExplodeCache | null {
  let cache = viewerExplodeCache.get(modelViewer) || sceneExplodeCache.get(scene);

  // Check if existing cache is valid for this exact scene instance
  if (cache) {
    const isSameScene = cache.scene === scene && cache.sceneUuid === (scene.uuid || '');
    if (isSameScene) {
      // Verify that the cached meshes are still present in the scene
      let valid = true;
      for (const [mesh] of cache.parts) {
        if (!mesh.parent) {
          valid = false;
          break;
        }
      }
      if (valid) return cache;
    }
  }

  // Model reloaded, remounted, or variant changed: compute fresh explode state
  cache = buildExplodeCache(scene);
  if (cache) {
    viewerExplodeCache.set(modelViewer, cache);
    sceneExplodeCache.set(scene, cache);
  }

  return cache;
}

/**
 * Restores all model parts to their exact pre-exploded state (0%).
 */
export function resetModelExplode(modelViewer: any) {
  if (!modelViewer) return;
  const scene = getThreeScene(modelViewer);
  if (!scene) return;

  const cache = viewerExplodeCache.get(modelViewer) || sceneExplodeCache.get(scene);
  if (!cache) return;

  for (const [mesh, state] of cache.parts) {
    mesh.position.copy(state.originalPosition);
    if (mesh.matrixWorldNeedsUpdate !== undefined) {
      mesh.matrixWorldNeedsUpdate = true;
    }
  }

  if (typeof modelViewer.jumpCameraToGoal === 'function') {
    modelViewer.jumpCameraToGoal();
  }
}

/**
 * Clears cached explode data for a model-viewer element.
 */
export function clearExplodeCache(modelViewer?: any) {
  if (!modelViewer) return;
  viewerExplodeCache.delete(modelViewer);
  const scene = getThreeScene(modelViewer);
  if (scene) {
    sceneExplodeCache.delete(scene);
  }
}

/**
 * Applies percentage-based exploded view displacement to the 3D model.
 *
 * @param modelViewer - <model-viewer> DOM element or container
 * @param explodePercent - Explosion percentage from 0 (original model) to 100 (maximum separation)
 */
export function applyModelExplode(modelViewer: any, explodePercent: number) {
  if (!modelViewer) return;

  const scene = getThreeScene(modelViewer);
  if (!scene) return;

  const cache = getOrInitExplodeCache(modelViewer, scene);
  if (!cache || cache.parts.size === 0) return;

  const factor = Math.max(0, Math.min(100, explodePercent || 0)) / 100;
  const maxDisplacement = cache.maxModelDimension * EXPLODE_DISTANCE_FACTOR;

  // Position each part strictly relative to originalPosition without accumulating delta
  for (const [mesh, state] of cache.parts) {
    if (factor === 0 || state.scaleFactor === 0) {
      mesh.position.set(state.originalPosition.x, state.originalPosition.y, state.originalPosition.z);
    } else {
      const dist = factor * maxDisplacement * state.scaleFactor;
      mesh.position.set(
        state.originalPosition.x + state.localDirection.x * dist,
        state.originalPosition.y + state.localDirection.y * dist,
        state.originalPosition.z + state.localDirection.z * dist
      );
    }

    if (mesh.matrixWorldNeedsUpdate !== undefined) {
      mesh.matrixWorldNeedsUpdate = true;
    }
  }

  scene.updateMatrixWorld?.(true);

  // Queue a render frame in <model-viewer> without snapping the camera
  try {
    const sym = Object.getOwnPropertySymbols(modelViewer).find((s) => s.description === 'scene');
    const ms = sym ? modelViewer[sym] : null;
    if (ms && typeof ms.queueRender === 'function') {
      ms.queueRender();
    } else if (ms) {
      ms.isDirty = true;
    } else if (typeof modelViewer.requestUpdate === 'function') {
      modelViewer.requestUpdate();
    }
  } catch {
    if (typeof modelViewer.requestUpdate === 'function') {
      modelViewer.requestUpdate();
    }
  }
}
