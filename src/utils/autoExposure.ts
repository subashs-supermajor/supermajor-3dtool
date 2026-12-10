import { getModelScene } from './animationEngine';
import { getThreeScene } from './explodeModel';

const textureLumCache = new WeakMap<object, number>();

function sampleTextureLuminance(tex: any): number | null {
  if (!tex || typeof tex !== 'object') return null;
  if (textureLumCache.has(tex)) {
    return textureLumCache.get(tex)!;
  }

  const img = tex.image || tex.source?.data;
  if (!img) return null;

  try {
    const w = img.width || img.videoWidth || 0;
    const h = img.height || img.videoHeight || 0;
    if (w > 0 && h > 0 && typeof document !== 'undefined') {
      const size = 16;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        let sum = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3] / 255;
          if (a < 0.05) continue;
          const r = data[i] / 255;
          const g = data[i + 1] / 255;
          const b = data[i + 2] / 255;
          sum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
          count++;
        }
        if (count > 0) {
          const lum = sum / count;
          textureLumCache.set(tex, lum);
          return lum;
        }
      }
    }
  } catch {
    // Cross-origin or unreadable texture; fall back to material color.
  }
  return null;
}

function linearToSrgb(c: number): number {
  if (c <= 0.0031308) return c * 12.92;
  return 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

/**
 * Computes a per-model exposure multiplier in [0.5, 1.0] from the loaded
 * model's material colors, textures, metalness, and emissive intensity.
 *
 * Dark/metallic models keep 1.0 (full DEFAULT_EXPOSURE), while bright/high-albedo
 * or emissive models are automatically scaled down so they don't bleach when
 * the panel's Exposure slider is at its default 1.00.
 */
export function computeAutoExposureScale(mv: any): number {
  if (!mv) return 1;
  const root = getModelScene(mv) || getThreeScene(mv);
  if (!root || typeof root.traverse !== 'function') return 1;

  let weightedLum = 0;
  let weightedEmissive = 0;
  let totalWeight = 0;

  try {
    root.traverse((obj: any) => {
      if (!obj || !obj.isMesh || obj.visible === false) return;
      const name = (obj.name || '').toLowerCase();
      if (
        name === '__supermajor_3d_grid__' ||
        obj.__supermajor_3d_grid__ ||
        name === '__material_highlight__' ||
        obj.__isMaterialHighlight
      ) {
        return;
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      if (!mats.length) return;

      let weight = 1;
      try {
        const pos = obj.geometry?.attributes?.position;
        if (pos && typeof pos.count === 'number' && pos.count > 0) {
          weight = Math.max(1, Math.sqrt(pos.count));
        }
      } catch {}

      for (const mat of mats) {
        if (!mat) continue;
        let colorLum = 0.5;
        if (mat.color && typeof mat.color.r === 'number') {
          const r = linearToSrgb(Math.min(1, Math.max(0, mat.color.r)));
          const g = linearToSrgb(Math.min(1, Math.max(0, mat.color.g)));
          const b = linearToSrgb(Math.min(1, Math.max(0, mat.color.b)));
          colorLum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        }

        const texLum = sampleTextureLuminance(mat.map);
        const effectiveAlbedo = texLum !== null ? colorLum * texLum : colorLum;

        const metalness = typeof mat.metalness === 'number' ? mat.metalness : 0;
        const roughness = typeof mat.roughness === 'number' ? mat.roughness : 0.5;
        // High-roughness dielectrics reflect diffuse light broadly and bleach fastest.
        const diffuseFactor = (1 - metalness * 0.55) * (0.7 + 0.3 * roughness);

        let emissiveLum = 0;
        if (mat.emissive && typeof mat.emissive.r === 'number') {
          const ei = typeof mat.emissiveIntensity === 'number' ? mat.emissiveIntensity : 1;
          const er = linearToSrgb(Math.min(1, Math.max(0, mat.emissive.r)));
          const eg = linearToSrgb(Math.min(1, Math.max(0, mat.emissive.g)));
          const eb = linearToSrgb(Math.min(1, Math.max(0, mat.emissive.b)));
          emissiveLum = (0.2126 * er + 0.7152 * eg + 0.0722 * eb) * ei;
        }

        weightedLum += effectiveAlbedo * diffuseFactor * weight;
        weightedEmissive += emissiveLum * weight;
        totalWeight += weight;
      }
    });
  } catch {
    return 1;
  }

  if (totalWeight <= 0) return 1;

  const avgLum = weightedLum / totalWeight;
  const avgEmissive = weightedEmissive / totalWeight;

  let scale = 1.0;
  if (avgLum > 0.30) {
    scale -= Math.min(0.48, (avgLum - 0.30) * 0.92);
  }
  if (avgEmissive > 0.12) {
    scale -= Math.min(0.20, (avgEmissive - 0.12) * 0.45);
  }

  return Math.max(0.5, Math.min(1.0, Number(scale.toFixed(3))));
}
