/**
 * "Add" action for the AR experience.
 *
 * The platform has no cart or customer scene, so Add records the item — with
 * its chosen variant and the placement / fit state — in the visitor's own
 * browser, and announces it to an embedding host page via postMessage so a
 * retailer integration can hook it into its own basket or room planner:
 *
 *   window.addEventListener('message', (e) => {
 *     if (e.data?.type === 'supermajor:ar-add') { ... e.data.item ... }
 *   });
 */
import type { FitStatus, SpaceMeasurement } from './fitCheck';

export interface SavedPlacement {
  productId: string;
  productName: string;
  variantId: string | null;
  variantLabel: string | null;
  mode: 'webxr' | 'quick-look' | 'scene-viewer' | 'manual' | 'demo';
  /** Appliance flow only. */
  fit?: { status: FitStatus; measurement: SpaceMeasurement };
  savedAt: string;
}

const KEY = 'sm_ar_saved_placements';
export const AR_ADD_MESSAGE = 'supermajor:ar-add';

export const getSavedPlacements = (): SavedPlacement[] => {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/** Saves (replacing any earlier entry for the same product) and notifies the host page. */
export const savePlacement = (item: Omit<SavedPlacement, 'savedAt'>): SavedPlacement => {
  const entry: SavedPlacement = { ...item, savedAt: new Date().toISOString() };
  try {
    const rest = getSavedPlacements().filter((p) => p.productId !== item.productId);
    localStorage.setItem(KEY, JSON.stringify([entry, ...rest].slice(0, 50)));
  } catch {
    /* storage unavailable (private mode) — the host notification still goes out */
  }
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: AR_ADD_MESSAGE, item: entry }, '*');
    }
  } catch {
    /* cross-origin parent without a listener */
  }
  return entry;
};

export const isPlacementSaved = (productId: string, variantId: string | null): boolean =>
  getSavedPlacements().some((p) => p.productId === productId && p.variantId === variantId);
