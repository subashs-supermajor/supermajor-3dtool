/**
 * Product dimension helpers shared by the AR placement and fit-check flows.
 *
 * Convention: product data is stored in centimetres (what customers read on a
 * spec sheet); the 3D world (three.js / model-viewer / WebXR) is in metres.
 * Every conversion goes through this module so the two never get mixed up.
 */

export interface ProductDimensionsCm {
  /** Left–right, as seen from the front. */
  width: number;
  /** Front–back. */
  depth: number;
  /** Floor–top. */
  height: number;
}

/** Axis-aligned size in metres, as returned by model-viewer's getDimensions(). */
export interface SizeMetres {
  x: number;
  y: number;
  z: number;
}

export const CM_PER_METRE = 100;

export const cmToMetres = (cm: number): number => cm / CM_PER_METRE;
export const metresToCm = (m: number): number => m * CM_PER_METRE;

/** Round to the nearest 0.1 cm to strip floating-point noise from unit conversion. */
export const roundCm = (cm: number): number => Math.round(cm * 10) / 10;

const isPositiveFinite = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n > 0;

export const isValidDimensions = (d: Partial<ProductDimensionsCm> | null | undefined): d is ProductDimensionsCm =>
  !!d && isPositiveFinite(d.width) && isPositiveFinite(d.depth) && isPositiveFinite(d.height);

/** "78 cm", "2.5 cm" — whole numbers drop the decimal. */
export const formatCm = (cm: number): string => {
  const r = roundCm(cm);
  return `${Number.isInteger(r) ? r : r.toFixed(1)} cm`;
};

const num = (cm: number): string => {
  const r = roundCm(cm);
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
};

/** "78 × 82 × 74 cm" (W × D × H). */
export const formatDimensions = (d: ProductDimensionsCm): string =>
  `${num(d.width)} × ${num(d.depth)} × ${num(d.height)} cm`;

/** "78 W × 82 D × 74 H cm" — the AR true-size label. */
export const formatTrueSize = (d: ProductDimensionsCm): string =>
  `${num(d.width)} W × ${num(d.depth)} D × ${num(d.height)} H cm`;

/** Product dimensions → world-space size in metres (x = width, y = height, z = depth). */
export const dimensionsToMetres = (d: ProductDimensionsCm): SizeMetres => ({
  x: cmToMetres(d.width),
  y: cmToMetres(d.height),
  z: cmToMetres(d.depth),
});

/** World-space size in metres → product dimensions in cm. */
export const metresToDimensions = (s: SizeMetres): ProductDimensionsCm => ({
  width: roundCm(metresToCm(s.x)),
  height: roundCm(metresToCm(s.y)),
  depth: roundCm(metresToCm(s.z)),
});

export interface TrueScaleResult {
  /** Uniform scale to apply to the model so it renders at the product's real size. */
  scale: number;
  /**
   * True when the model's proportions disagree with the spec sheet by more than
   * `tolerance` on some axis — a uniform scale can't make every axis true, so
   * the UI should not claim "true size" without caveat.
   */
  proportionMismatch: boolean;
}

/**
 * Uniform scale that maps a model's bounding box onto the product's real
 * dimensions. Uses the mean of the per-axis ratios, so a well-authored model
 * gets exactly 1 and a model exported in the wrong unit (e.g. cm read as m)
 * is corrected. Never stretches non-uniformly — that would distort the product.
 */
export const computeTrueScale = (
  modelSize: SizeMetres,
  dims: ProductDimensionsCm,
  tolerance = 0.05,
): TrueScaleResult => {
  const target = dimensionsToMetres(dims);
  const ratios = [target.x / modelSize.x, target.y / modelSize.y, target.z / modelSize.z].filter(
    (r) => Number.isFinite(r) && r > 0,
  );
  if (ratios.length === 0) return { scale: 1, proportionMismatch: true };
  const scale = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  const proportionMismatch = ratios.length < 3 || ratios.some((r) => Math.abs(r / scale - 1) > tolerance);
  return { scale, proportionMismatch };
};

/**
 * Parse "60x66x186" / "60×66×186" (W×D×H, cm) — used for URL overrides when a
 * published model has no stored dimensions.
 */
export const parseDimensions = (raw: string | null | undefined): ProductDimensionsCm | null => {
  if (!raw) return null;
  const parts = raw.split(/[x×*,]/i).map((p) => Number(p.trim()));
  if (parts.length !== 3) return null;
  const d = { width: parts[0], depth: parts[1], height: parts[2] };
  return isValidDimensions(d) ? d : null;
};
