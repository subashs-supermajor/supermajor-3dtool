import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { LightItem } from '../types';
import { getModelScene, queueModelViewerRender } from './animationEngine';
import { getThreeScene } from './explodeModel';
import { isNonModelMesh as isNonModelMeshShared } from './sceneMeshFilter';

let isRectUniformsInited = false;
function ensureRectUniforms() {
  if (!isRectUniformsInited) {
    try {
      RectAreaLightUniformsLib.init();
      isRectUniformsInited = true;
    } catch {}
  }
}

const CUSTOM_LIGHTS_GROUP_NAME = '__custom_lights_group__';

/**
 * Synchronizes Three.js point, spot, directional, and rectangle lights
 * with the active model-viewer Three.js scene so they are physically applied to the model.
 */
export function applyCustomLightsToScene(
  mv: any,
  lights: LightItem[] = [],
  selectedLightId?: string
) {
  if (!mv) return;

  const scene = getModelScene(mv) || getThreeScene(mv);
  if (!scene) return;

  // Find or create container group
  let group = scene.getObjectByName(CUSTOM_LIGHTS_GROUP_NAME) as THREE.Group | undefined;
  if (!group) {
    group = new THREE.Group();
    group.name = CUSTOM_LIGHTS_GROUP_NAME;
    scene.add(group);
  }

  // Clear existing lights and helper meshes in group
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    if ((child as any).geometry) {
      (child as any).geometry.dispose?.();
    }
    if ((child as any).material) {
      if (Array.isArray((child as any).material)) {
        (child as any).material.forEach((m: any) => m.dispose?.());
      } else {
        (child as any).material.dispose?.();
      }
    }
  }

  const customLights = lights.filter((l) =>
    ['point', 'spot', 'directional', 'rectangle'].includes(l.type)
  );

  if (customLights.length === 0) {
    queueModelViewerRender(mv);
    return;
  }

  ensureRectUniforms();

  // Flag model materials to recompile with dynamic lights when light count changes
  const lightKey = `${customLights.filter((l) => l.on).length}_${customLights.map((l) => `${l.id}:${l.on}`).join(',')}`;
  if ((scene as any).__lastCustomLightsKey !== lightKey) {
    (scene as any).__lastCustomLightsKey = lightKey;
    scene.traverse((obj: any) => {
      if (obj.isMesh && obj.material && !isNonModelMeshShared(obj)) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m: any) => {
          if (m) m.needsUpdate = true;
        });
      }
    });
  }

  customLights.forEach((l) => {
    if (!l.on) return;

    const colorHex = l.color || '#ffffff';
    const threeColor = new THREE.Color(colorHex);
    const pos = l.position || [1, 2, 1];
    const isSelected = selectedLightId === l.id;

    if (l.type === 'point') {
      const distance = l.distance !== undefined ? l.distance : 15;
      const decay = l.decay !== undefined ? l.decay : 2;
      const rawIntensity = l.intensity ?? 4;
      // In Three.js physically-correct lighting, scale intensity so point lights visibly illuminate models against HDR environment maps
      const intensity = rawIntensity * 25;

      const pl = new THREE.PointLight(
        threeColor,
        intensity,
        distance,
        decay
      );
      pl.position.set(pos[0], pos[1], pos[2]);
      if (l.castShadow) {
        pl.castShadow = true;
        pl.shadow.bias = -0.002;
      }
      pl.updateMatrixWorld(true);
      group!.add(pl);
    } else if (l.type === 'spot') {
      const angle = ((l.angle ?? 45) * Math.PI) / 180;
      const distance = l.distance !== undefined ? l.distance : 15;
      const decay = l.decay !== undefined ? l.decay : 2;
      const rawIntensity = l.intensity ?? 6;
      const intensity = rawIntensity * 25;

      const sl = new THREE.SpotLight(
        threeColor,
        intensity,
        distance,
        angle,
        l.penumbra ?? 0.25,
        decay
      );
      sl.position.set(pos[0], pos[1], pos[2]);
      const targetPos = l.target || [0, 0, 0];
      sl.target.position.set(targetPos[0], targetPos[1], targetPos[2]);
      if (l.castShadow) {
        sl.castShadow = true;
        sl.shadow.bias = -0.002;
      }
      sl.updateMatrixWorld(true);
      sl.target.updateMatrixWorld(true);
      group!.add(sl.target);
      group!.add(sl);
    } else if (l.type === 'directional') {
      const dl = new THREE.DirectionalLight(threeColor, l.intensity ?? 2);
      dl.position.set(pos[0], pos[1], pos[2]);
      const targetPos = l.target || [0, 0, 0];
      dl.target.position.set(targetPos[0], targetPos[1], targetPos[2]);
      group!.add(dl.target);
      group!.add(dl);
    } else if (l.type === 'rectangle') {
      const width = l.width ?? 1.5;
      const height = l.height ?? 1.0;
      const rl = new THREE.RectAreaLight(threeColor, l.intensity ?? 8, width, height);
      rl.position.set(pos[0], pos[1], pos[2]);
      rl.lookAt(0, 0, 0);
      group!.add(rl);
    }
  });

  group.updateMatrixWorld(true);
  queueModelViewerRender(mv);
}

export function removeCustomLightsFromScene(mv: any) {
  if (!mv) return;
  const scene = getModelScene(mv) || getThreeScene(mv);
  if (!scene) return;
  const group = scene.getObjectByName(CUSTOM_LIGHTS_GROUP_NAME);
  if (group) {
    scene.remove(group);
    queueModelViewerRender(mv);
  }
}
