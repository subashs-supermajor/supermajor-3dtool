import { HotspotItem, SceneConfig } from '../types';

/**
 * Hotspots belong to the specific model/variant they were placed on. A hotspot
 * dropped on the "Bed" variant must never appear while the "Chair" or default
 * model is on screen — not in the 3D viewport, not in the left-panel hierarchy
 * list, and not in the published viewer.
 *
 * Older hotspots were stored without a `variantId` / `modelId`; those are treated
 * as belonging exclusively to the default (first) variant, which is where they
 * were originally placed.
 */

/** True when the given variant id refers to the project's default (first) variant. */
export const isDefaultVariant = (config: SceneConfig, variantId?: string): boolean => {
  const defaultVarId = config.variants?.[0]?.id || 'c1';
  const v = variantId ?? config.activeVariant;
  return !v || v === defaultVarId || v === 'c1' || v === 'default';
};

/**
 * Decide whether a single hotspot should be shown for the model/variant that is
 * currently active.
 *
 * The active variant is normally `config.activeVariant`, but viewers that track
 * the user's variant selection in their own state (the published page, the
 * shopper preview) must pass it explicitly as `activeVariantId` — otherwise the
 * scope stays frozen at whatever variant was active when the project was saved,
 * and switching swatches never changes which hotspots show.
 *
 * `modelId` is an extra cross-check so legacy `modelId`-scoped hotspots resolve
 * correctly.
 */
export const isHotspotInScope = (
  config: SceneConfig,
  hotspot: HotspotItem,
  modelId?: string,
  activeVariantId?: string
): boolean => {
  const activeVariant = activeVariantId ?? config.activeVariant;
  const viewingDefault = isDefaultVariant(config, activeVariant);
  const defaultVarId = config.variants?.[0]?.id || 'c1';

  if (hotspot.variantId) {
    if (hotspot.variantId === activeVariant) return true;
    if (
      viewingDefault &&
      (hotspot.variantId === defaultVarId ||
        hotspot.variantId === 'c1' ||
        hotspot.variantId === 'default')
    ) {
      return true;
    }
    return false;
  }

  if (hotspot.modelId) {
    return modelId ? hotspot.modelId === modelId : viewingDefault;
  }

  // Legacy hotspot with no scope — belongs to the default model/variant only.
  return viewingDefault;
};

/**
 * All hotspots that belong to the currently active model/variant. Pass
 * `includeHidden: false` (default is `true`) to also drop hotspots the user has
 * toggled off via the eye icon — the 3D viewport wants them gone, the left-panel
 * list wants to keep showing them struck through. Pass `activeVariantId` when the
 * caller tracks the active variant outside `config.activeVariant`.
 */
export const getScopedHotspots = (
  config: SceneConfig,
  modelId?: string,
  opts: { includeHidden?: boolean; activeVariantId?: string } = {}
): HotspotItem[] => {
  const includeHidden = opts.includeHidden ?? true;
  return (config.hotspots || []).filter((h) => {
    if (!includeHidden && h.visible === false) return false;
    return isHotspotInScope(config, h, modelId, opts.activeVariantId);
  });
};

export const parseCoordString = (coord?: string): [number, number, number] => {
  if (!coord) return [0, 0, 0];
  const parts = coord
    .replace(/[m\s]+/g, ' ')
    .trim()
    .split(' ')
    .map(Number);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
};

export const getHotspotRenderPosition = (
  h: HotspotItem,
  dims?: { x: number; y: number; z: number }
): string => {
  const [px, py, pz] = parseCoordString(h.position);
  const [nx, ny, nz] = parseCoordString(h.normal);
  const nl = Math.hypot(nx, ny, nz) || 1;
  const modelScale = dims ? Math.max(dims.x, dims.y, dims.z) : 1;
  const offset = Math.max(modelScale * 0.004, 0.0005);
  return `${px + (nx / nl) * offset}m ${py + (ny / nl) * offset}m ${pz + (nz / nl) * offset}m`;
};
