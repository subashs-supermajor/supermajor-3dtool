import { MaterialOverride, SceneConfig } from '../types';
import { createTransformedTexture } from './textureTransform';
import { getThreeScene } from './explodeModel';
import { isNonModelMesh as isNonModelMeshShared } from './sceneMeshFilter';
import { queueModelViewerRender } from './animationEngine';

/**
 * Filter out non-model elements such as:
 * - shadow planes
 * - helpers
 * - grid
 * - highlights
 * - model-viewer's contact-shadow floor
 *
 * Always use the shared helper so that model-viewer's internal
 * non-model meshes are not accidentally modified.
 */
function isNonModelMesh(obj: any): boolean {
  if (!obj || !obj.isMesh) return true;
  return isNonModelMeshShared(obj);
}

/**
 * Force a Three.js material to render as a completely opaque, solid material.
 *
 * Thoroughly neutralizes all forms of transparency and transmission that can be
 * exported in GLB files (e.g. KHR_materials_transmission, KHR_materials_volume,
 * alphaMap, alphaTest, transparent=true, opacity < 1, abnormal blending modes).
 */
export function forceOpaqueThreeMaterial(material: any, isWireframe: boolean = false) {
  if (!material) return;

  // Never modify shadow or depth materials
  if (
    material.isShadowMaterial ||
    material.isMeshDepthMaterial ||
    material.type === 'ShadowMaterial'
  ) {
    return;
  }

  try {
    // 1. Transparency & Opacity
    material.transparent = false;
    material.opacity = 1.0;

    // 2. KHR_materials_transmission neutralization
    if ('transmission' in material) {
      material.transmission = 0;
    }
    if ('transmissionMap' in material && material.transmissionMap) {
      material.transmissionMap = null;
    }

    // 3. KHR_materials_volume & attenuation neutralization
    if ('thickness' in material) {
      material.thickness = 0;
    }
    if ('thicknessMap' in material && material.thicknessMap) {
      material.thicknessMap = null;
    }
    if ('attenuationDistance' in material) {
      material.attenuationDistance = Infinity;
    }

    // 4. Alpha testing & Alpha cutout neutralization
    if ('alphaTest' in material) {
      material.alphaTest = 0;
    }
    if ('alphaMap' in material && material.alphaMap) {
      material.alphaMap = null;
    }

    // 5. Depth buffer participation
    material.depthWrite = true;
    material.depthTest = true;

    // 6. Blending mode: NormalBlending (value 1 in Three.js)
    material.blending = 1;

    // 7. Wireframe mode
    material.wireframe = isWireframe;

    // 8. Flag Three.js to recompile shader / update WebGL state
    material.needsUpdate = true;
  } catch (err) {
    console.warn('[materialApply] Failed to force Three.js material opaque:', err);
  }
}

/**
 * Force a <model-viewer> facade material to render completely solid and opaque.
 *
 * Addresses the <model-viewer> layer:
 * - setAlphaMode('OPAQUE')
 * - setAlphaCutoff(0)
 * - setTransmissionFactor(0)
 * - setThicknessFactor(0)
 * - setAttenuationDistance(Infinity)
 * - setBaseColorFactor([r, g, b, 1.0]) (forcing alpha to 1.0 while preserving original RGB)
 */
export function forceOpaqueModelViewerMaterial(mat: any) {
  if (!mat || mat.isLoaded === false) return;

  try {
    // 1. Force alpha mode to OPAQUE
    if (typeof mat.setAlphaMode === 'function') {
      mat.setAlphaMode('OPAQUE');
    }

    // 2. Clear alpha cutoff
    if (typeof mat.setAlphaCutoff === 'function') {
      mat.setAlphaCutoff(0);
    }

    // 3. Reset transmission factor on model-viewer facade
    if (typeof mat.setTransmissionFactor === 'function') {
      mat.setTransmissionFactor(0);
    }

    // 4. Reset volume thickness & attenuation
    if (typeof mat.setThicknessFactor === 'function') {
      mat.setThicknessFactor(0);
    }
    if (typeof mat.setAttenuationDistance === 'function') {
      mat.setAttenuationDistance(Infinity);
    }

    // 5. Ensure baseColorFactor alpha is strictly 1.0
    if (mat.isLoaded !== false && mat.pbrMetallicRoughness) {
      const bcf = mat.pbrMetallicRoughness.baseColorFactor;
      if (Array.isArray(bcf) && bcf.length >= 3) {
        mat.pbrMetallicRoughness.setBaseColorFactor([
          bcf[0] ?? 1.0,
          bcf[1] ?? 1.0,
          bcf[2] ?? 1.0,
          1.0,
        ]);
      }
    }
  } catch (err) {
    console.warn('[materialApply] Failed to force model-viewer material opaque:', err);
  }
}

/**
 * Enforces opaque properties across all meshes and materials in the underlying Three.js scene.
 */
export function enforceThreeSceneOpaque(
  pmv: any,
  isWireframe: boolean = false,
  isXRay: boolean = false
) {
  try {
    const scene = getThreeScene(pmv);
    if (!scene || typeof scene.traverse !== 'function') return;

    scene.traverse((object: any) => {
      if (!object.isMesh || isNonModelMesh(object)) return;

      // Normal meshes should use default render order
      if (object.renderOrder > 0) {
        object.renderOrder = 0;
      }

      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];

      materials.forEach((material: any) => {
        if (!material) return;

        if (
          material.isShadowMaterial ||
          material.isMeshDepthMaterial ||
          material.type === 'ShadowMaterial'
        ) {
          return;
        }

        if (isXRay) {
          // X-Ray mode: intentional semi-transparency via opacity
          material.transparent = true;
          material.opacity = 0.35;
          if ('transmission' in material) {
            material.transmission = 0;
          }
          if ('transmissionMap' in material && material.transmissionMap) {
            material.transmissionMap = null;
          }
          material.depthWrite = false;
          material.depthTest = true;
          material.wireframe = isWireframe;
          material.needsUpdate = true;
        } else {
          // Normal mode: completely solid and opaque
          forceOpaqueThreeMaterial(material, isWireframe);
        }
      });
    });
  } catch (err) {
    console.warn('[materialApply] enforceThreeSceneOpaque error:', err);
  }
}

/**
 * Normalizes all materials in a <model-viewer> and its backing Three.js scene:
 *
 * Normal mode:
 * - Alpha mode forced to OPAQUE
 * - Base color alpha forced to 1
 * - Opacity forced to 1
 * - Transparency disabled
 * - Transmission completely disabled (GLB transmission reset to 0)
 * - Clearcoat/volume/thickness transparency effects disabled
 * - Depth writing enabled
 * - Depth testing enabled
 * - Normal blending (no accidental additive or custom blending)
 * - Alpha testing disabled (alphaTest = 0)
 *
 * X-Ray mode:
 * - Model is intentionally semi-transparent (opacity = 0.35, depthWrite = false)
 */
export function normalizeModelMaterials(
  pmv: any,
  sceneConfig?: SceneConfig,
  initialMaterialsMap?: Map<string, any>
) {
  if (!pmv) return;

  const isXRay = !!sceneConfig?.scene?.xray;
  const isWireframe = !!sceneConfig?.scene?.wireframe;

  // 1. Process <model-viewer> wrapper materials
  if (pmv.model?.materials && Array.isArray(pmv.model.materials)) {
    pmv.model.materials.forEach((mat: any) => {
      if (!mat || mat.isLoaded === false) return;

      if (isXRay) {
        try {
          mat.setAlphaMode?.('BLEND');
          mat.setTransmissionFactor?.(0);
        } catch {}
      } else {
        forceOpaqueModelViewerMaterial(mat);
      }
    });
  }

  // 2. Process Three.js backing scene
  enforceThreeSceneOpaque(pmv, isWireframe, isXRay);

  // 3. Mark model-viewer scene dirty for immediate repaint
  queueModelViewerRender(pmv);

  // Keep initialMaterialsMap referenced for type compatibility
  void initialMaterialsMap;
}

/**
 * Resets all model-viewer materials back to their baseline initial values
 * captured when the model was first loaded. Prevents material leaks between variants.
 */
export function resetModelMaterialsToInitial(
  pmv: any,
  initialMaterialsMap?: Map<string, any>
) {
  if (!pmv || !pmv.model?.materials || !initialMaterialsMap || initialMaterialsMap.size === 0) return;

  pmv.model.materials.forEach((mat: any, idx: number) => {
    try {
      const name = mat.name || `Material_${idx + 1}`;
      const initial = initialMaterialsMap.get(name);
      if (!initial || mat.isLoaded === false || !mat.pbrMetallicRoughness) return;

      if (initial.baseColorFactor) {
        mat.pbrMetallicRoughness.setBaseColorFactor([...initial.baseColorFactor]);
      }
      mat.pbrMetallicRoughness.setMetallicFactor(initial.metallicFactor ?? 0);
      mat.pbrMetallicRoughness.setRoughnessFactor(initial.roughnessFactor ?? 0.5);
      if (mat.pbrMetallicRoughness.baseColorTexture) {
        mat.pbrMetallicRoughness.baseColorTexture.setTexture(initial.texture ?? null);
      }
      mat.setAlphaMode?.(initial.alphaMode || 'OPAQUE');
      forceOpaqueModelViewerMaterial(mat);
    } catch (err) {
      // Ignore unloaded variant materials safely
    }
  });

  enforceThreeSceneOpaque(pmv, false, false);
  queueModelViewerRender(pmv);
}

/**
 * Apply PBR material settings to the model-viewer material and backing Three.js scene.
 *
 * Preserves custom color, textures, metalness, and roughness while ensuring
 * that the product remains completely solid and opaque in normal mode.
 */
export function applyPbrMaterialsToViewer(
  pmv: any,
  materialsList: MaterialOverride[] = [],
  initialMaterialsMap?: Map<string, any>
) {
  if (!pmv || !pmv.model?.materials || pmv.model.materials.length === 0) return;

  // Reset to initial baseline first if map provided so removed/unspecified overrides don't leak
  if (initialMaterialsMap && initialMaterialsMap.size > 0) {
    resetModelMaterialsToInitial(pmv, initialMaterialsMap);
  }

  if (!materialsList || materialsList.length === 0) return;

  materialsList.forEach((mOverride) => {
    if (!mOverride || !mOverride.name) return;

    const hasCustomSettings =
      mOverride.baseColor !== undefined ||
      mOverride.metalness !== undefined ||
      mOverride.roughness !== undefined ||
      mOverride.alphaMode !== undefined ||
      mOverride.textureUrl !== undefined ||
      mOverride.opacity !== undefined;

    if (!hasCustomSettings) return;

    const targetMats = pmv.model.materials.filter(
      (item: any) =>
        item.name === mOverride.name ||
        item.name === mOverride.id
    );

    targetMats.forEach((mat: any) => {
      try {
        if (!mat || mat.isLoaded === false || !mat.pbrMetallicRoughness) return;
        // Base Color: force alpha = 1.0 to prevent transparency
        if (mOverride.baseColor) {
          const hex = mOverride.baseColor.replace('#', '');
          if (hex.length === 6) {
            const r = parseInt(hex.substring(0, 2), 16) / 255;
            const g = parseInt(hex.substring(2, 4), 16) / 255;
            const b = parseInt(hex.substring(4, 6), 16) / 255;
            mat.pbrMetallicRoughness.setBaseColorFactor([r, g, b, 1.0]);
          }
        } else if (mat.pbrMetallicRoughness.baseColorFactor) {
          const prev = mat.pbrMetallicRoughness.baseColorFactor;
          mat.pbrMetallicRoughness.setBaseColorFactor([
            prev[0] ?? 1,
            prev[1] ?? 1,
            prev[2] ?? 1,
            1.0,
          ]);
        }

        // Metallic
        if (mOverride.metalness !== undefined) {
          mat.pbrMetallicRoughness.setMetallicFactor(mOverride.metalness);
        }

        // Roughness
        if (mOverride.roughness !== undefined) {
          mat.pbrMetallicRoughness.setRoughnessFactor(mOverride.roughness);
        }

        // Force model-viewer facade opaque
        forceOpaqueModelViewerMaterial(mat);

        // Texture
        if (mOverride.textureUrl) {
          const rotation = mOverride.textureRotation || 0;
          const scale = mOverride.textureScale || 1;

          createTransformedTexture(mOverride.textureUrl, rotation, scale)
            .then((transformedUrl) => pmv.createTexture(transformedUrl))
            .then((texture: any) => {
              if (texture && mat.pbrMetallicRoughness.baseColorTexture) {
                mat.pbrMetallicRoughness.baseColorTexture.setTexture(texture);
              }
            })
            .catch(() => {});
        }
      } catch (err) {
        console.warn('[materialApply] PBR material apply error:', err);
      }
    });
  });

  // Ensure underlying Three.js materials remain solid and opaque
  enforceThreeSceneOpaque(pmv, false, false);
  queueModelViewerRender(pmv);
}

/**
 * Apply a variant color to a specific model-viewer material and backing Three.js scene.
 *
 * Guarantees that variant updates always maintain solid opacity and reset transmission.
 */
export function applyVariantColor(
  pmv: any,
  hexColor?: string,
  targetMaterialName?: string
) {
  if (!pmv || !hexColor) return;

  const cleanHex = hexColor.replace('#', '');
  if (cleanHex.length !== 6) return;

  const r = parseInt(cleanHex.substring(0, 2), 16) / 255;
  const g = parseInt(cleanHex.substring(2, 4), 16) / 255;
  const b = parseInt(cleanHex.substring(4, 6), 16) / 255;

  if (pmv.model?.materials && pmv.model.materials.length > 0) {
    if (targetMaterialName) {
      const mat = pmv.model.materials.find(
        (m: any) =>
          m.name === targetMaterialName ||
          m.id === targetMaterialName
      );

      try {
        if (mat?.isLoaded !== false && mat?.pbrMetallicRoughness) {
          mat.pbrMetallicRoughness.setBaseColorFactor([r, g, b, 1.0]);
          forceOpaqueModelViewerMaterial(mat);
        }
      } catch {}
    } else if (pmv.model.materials.length === 1) {
      const mat = pmv.model.materials[0];
      try {
        if (mat?.isLoaded !== false && mat?.pbrMetallicRoughness) {
          mat.pbrMetallicRoughness.setBaseColorFactor([r, g, b, 1.0]);
          forceOpaqueModelViewerMaterial(mat);
        }
      } catch {}
    }
  }

  // Force Three.js materials opaque and repaint immediately
  enforceThreeSceneOpaque(pmv, false, false);
  queueModelViewerRender(pmv);
}