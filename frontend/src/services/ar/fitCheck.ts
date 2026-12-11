/**
 * Appliance space-fit evaluation.
 *
 * Pure functions only — no DOM, no three.js — so every rule here is covered by
 * unit tests (fitCheck.test.ts). The UI and the WebXR measuring session feed
 * measurements in and render whatever comes out; neither makes fit decisions.
 *
 * Safety rule: a "fits" verdict requires a reliable width AND height
 * measurement, and every checked axis must clear the product by more than the
 * measurement's uncertainty. Anything less is "uncertain" or "unavailable",
 * never a success.
 */
import type { ProductDimensionsCm } from './dimensions';

export type MeasurementSource = 'ar' | 'manual' | 'demo';

export interface SpaceMeasurement {
  /** Opening width (cm). Required for a verdict. */
  widthCm: number | null;
  /** Opening height, floor to underside of the cabinet (cm). Required for a verdict. */
  heightCm: number | null;
  /** Opening depth (cm). Checked when present; reported as unchecked otherwise. */
  depthCm?: number | null;
  /** Free floor in front of the opening, for the door swing (cm). Optional. */
  frontCm?: number | null;
  source: MeasurementSource;
  /** ± accuracy of each value (cm). 0 = exact. */
  uncertaintyCm: number;
  /** False when the measuring step itself flagged the reading as untrustworthy. */
  reliable: boolean;
  unreliableReason?: string;
}

/** Manufacturer-required free space around the appliance (cm). */
export interface ClearanceSpec {
  /** Each side. */
  sideCm?: number;
  topCm?: number;
  backCm?: number;
  /** Floor needed in front to open the door. */
  doorSwingCm?: number;
}

export interface FitProduct {
  id: string;
  dims: ProductDimensionsCm;
  clearance?: ClearanceSpec;
}

export type AxisKey = 'width' | 'height' | 'depth' | 'front';
export type AxisStatus = 'ok' | 'conflict' | 'clearance' | 'uncertain' | 'unchecked';

export interface AxisCheck {
  axis: AxisKey;
  availableCm: number | null;
  productCm: number;
  /** Total clearance required along this axis (both sides for width). */
  requiredClearanceCm: number;
  /** available − product. Negative = physically doesn't fit. */
  spareCm: number | null;
  /** spare − required clearance. */
  marginCm: number | null;
  status: AxisStatus;
}

export type FitStatus = 'fits' | 'no-fit' | 'clearance' | 'uncertain' | 'unavailable';

export interface FitResult {
  status: FitStatus;
  axes: Record<AxisKey, AxisCheck>;
  /** Axes that stop a clean "fits", worst first. */
  issues: AxisCheck[];
  /** Axes that had no measurement (depth / front are optional). */
  unchecked: AxisKey[];
  /** Width spare split evenly, assuming the appliance is centred. */
  spareEachSideCm: number | null;
  spareAboveCm: number | null;
  headline: string;
  detail: string;
  source: MeasurementSource;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;
const fmt = (cm: number): string => {
  const r = round1(cm);
  return `${Number.isInteger(r) ? r : r.toFixed(1)} cm`;
};

const validOrNull = (n: number | null | undefined): number | null =>
  typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null;

export const checkAxis = (
  axis: AxisKey,
  available: number | null,
  productCm: number,
  requiredClearanceCm: number,
  uncertaintyCm: number,
): AxisCheck => {
  const base = { axis, availableCm: available, productCm, requiredClearanceCm };
  if (available === null) {
    return { ...base, spareCm: null, marginCm: null, status: 'unchecked' };
  }
  const u = Math.max(0, uncertaintyCm);
  const spare = round1(available - productCm);
  const margin = round1(spare - requiredClearanceCm);
  let status: AxisStatus;
  if (axis !== 'front' && spare < -u) status = 'conflict';
  // Within the error bars of zero: could go either way, so don't promise a fit.
  else if (axis !== 'front' && u > 0 && spare <= u) status = 'uncertain';
  else if (margin < -u) status = 'clearance';
  else if (u > 0 && requiredClearanceCm > 0 && Math.abs(margin) <= u) status = 'uncertain';
  else status = 'ok';
  return { ...base, spareCm: spare, marginCm: margin, status };
};

const AXIS_WORD: Record<AxisKey, { too: string; dim: string }> = {
  width: { too: 'Too wide', dim: 'wide' },
  height: { too: 'Too tall', dim: 'high' },
  depth: { too: 'Too deep', dim: 'deep' },
  front: { too: 'Door blocked', dim: 'clear in front' },
};

const conflictDetail = (a: AxisCheck): string => {
  const avail = fmt(a.availableCm ?? 0);
  const prod = fmt(a.productCm);
  if (a.axis === 'height') return `This space is ${avail} high. The ${prod} model won't go under the cabinet.`;
  if (a.axis === 'width') return `This space is ${avail} wide. The ${prod} wide model won't slide in.`;
  return `This space is ${avail} deep. The ${prod} deep model would stick out past the opening.`;
};

const clearanceDetail = (a: AxisCheck): string => {
  const avail = a.axis === 'front' ? fmt(a.availableCm ?? 0) : fmt(Math.max(0, a.spareCm ?? 0));
  const need = fmt(a.requiredClearanceCm);
  switch (a.axis) {
    case 'width':
      return `It needs ${fmt(a.requiredClearanceCm / 2)} each side for air flow; this space leaves ${fmt(Math.max(0, (a.spareCm ?? 0) / 2))}.`;
    case 'height':
      return `It needs ${need} above for air flow; this space leaves ${avail}.`;
    case 'depth':
      return `It needs ${need} behind for air flow; this space leaves ${avail}.`;
    case 'front':
      return `The door needs ${need} in front to open; there's ${avail}.`;
  }
};

const uncertainHeadline = (a: AxisCheck): string => {
  const spare = a.spareCm ?? 0;
  if (spare <= 0) return 'Very tight: measure to be sure';
  if (a.axis === 'width') return `About ${fmt(spare / 2)} spare each side: measure to be sure`;
  if (a.axis === 'height') return `About ${fmt(spare)} spare above: measure to be sure`;
  if (a.axis === 'front') return `Door space is borderline: measure to be sure`;
  return `About ${fmt(spare)} spare behind: measure to be sure`;
};

export const evaluateFit = (product: FitProduct, space: SpaceMeasurement): FitResult => {
  const c = product.clearance || {};
  const u = space.uncertaintyCm;
  const width = validOrNull(space.widthCm);
  const height = validOrNull(space.heightCm);
  const axes: Record<AxisKey, AxisCheck> = {
    width: checkAxis('width', width, product.dims.width, 2 * (c.sideCm ?? 0), u),
    height: checkAxis('height', height, product.dims.height, c.topCm ?? 0, u),
    depth: checkAxis('depth', validOrNull(space.depthCm), product.dims.depth, c.backCm ?? 0, u),
    front: checkAxis('front', c.doorSwingCm ? validOrNull(space.frontCm) : null, 0, c.doorSwingCm ?? 0, u),
  };
  const unchecked = (Object.keys(axes) as AxisKey[]).filter((k) => axes[k].status === 'unchecked');
  const spareEachSideCm = axes.width.spareCm !== null ? round1(axes.width.spareCm / 2) : null;
  const spareAboveCm = axes.height.spareCm;
  const common = { axes, unchecked, spareEachSideCm, spareAboveCm, source: space.source };

  if (width === null || height === null) {
    return {
      ...common,
      status: 'unavailable',
      issues: [],
      headline: "We couldn't measure this space",
      detail: 'Both the width and the height of the opening are needed. Measure them with a tape and enter them, or try measuring again.',
    };
  }

  if (!space.reliable) {
    return {
      ...common,
      status: 'uncertain',
      issues: [],
      headline: 'Measurement not reliable',
      detail: space.unreliableReason || 'The reading was unsteady. Measure the opening again to be sure.',
    };
  }

  const all = Object.values(axes);
  const conflicts = all
    .filter((a) => a.status === 'conflict')
    .sort((a, b) => (a.spareCm ?? 0) - (b.spareCm ?? 0));
  if (conflicts.length > 0) {
    const worst = conflicts[0];
    const extra = conflicts.slice(1).map((a) => `${AXIS_WORD[a.axis].too.toLowerCase()} by ${fmt(-(a.spareCm ?? 0))}`);
    return {
      ...common,
      status: 'no-fit',
      issues: conflicts,
      headline: `${AXIS_WORD[worst.axis].too} by ${fmt(-(worst.spareCm ?? 0))}`,
      detail: conflictDetail(worst) + (extra.length ? ` It's also ${extra.join(' and ')}.` : ''),
    };
  }

  const uncertain = all.filter((a) => a.status === 'uncertain').sort((a, b) => (a.marginCm ?? 0) - (b.marginCm ?? 0));
  if (uncertain.length > 0) {
    return {
      ...common,
      status: 'uncertain',
      issues: uncertain,
      headline: uncertainHeadline(uncertain[0]),
      detail: `That's within the ±${fmt(u)} accuracy of this measurement. Check the opening with a tape measure before you order.`,
    };
  }

  const clearance = all.filter((a) => a.status === 'clearance').sort((a, b) => (a.marginCm ?? 0) - (b.marginCm ?? 0));
  if (clearance.length > 0) {
    return {
      ...common,
      status: 'clearance',
      issues: clearance,
      headline: clearance[0].axis === 'front' ? 'Fits, but the door needs more room' : 'Fits, but needs more air gap',
      detail: clearance.map(clearanceDetail).join(' '),
    };
  }

  const parts: string[] = [];
  if (spareEachSideCm !== null && spareEachSideCm > 0) parts.push(`${fmt(spareEachSideCm)} spare each side`);
  else if (spareAboveCm !== null && spareAboveCm > 0) parts.push(`${fmt(spareAboveCm)} spare above`);
  const notes: string[] = [];
  if (spareAboveCm !== null) notes.push(`${fmt(spareAboveCm)} above`);
  if (spareEachSideCm !== null) notes.push(`${fmt(spareEachSideCm)} each side`);
  if (axes.depth.spareCm !== null) notes.push(`${fmt(axes.depth.spareCm)} behind`);
  return {
    ...common,
    status: 'fits',
    issues: [],
    headline: parts.length ? `It fits · ${parts[0]}` : 'It fits',
    detail:
      `Spare space: ${notes.join(', ')}.` +
      (unchecked.includes('depth') ? ' Depth wasn’t measured.' : ''),
  };
};

/**
 * A different model from the same catalogue that fits this space — only
 * offered on a clean "fits" verdict, and the largest such model wins (closest
 * to what the customer originally chose).
 */
export const findFittingAlternative = <T extends FitProduct>(
  current: FitProduct,
  candidates: T[],
  space: SpaceMeasurement,
): T | null => {
  const volume = (p: FitProduct) => p.dims.width * p.dims.depth * p.dims.height;
  const fitting = candidates
    .filter((p) => p.id !== current.id && evaluateFit(p, space).status === 'fits')
    .sort((a, b) => volume(b) - volume(a));
  return fitting[0] || null;
};

export interface PointMetres {
  x: number;
  y: number;
  z: number;
}

export interface CornerMeasureOptions {
  /** Accuracy of a single hit-test point (cm). ARCore is typically ~1–2 cm at arm's length. */
  pointUncertaintyCm?: number;
  /** Max height difference between the two top corners before the reading is rejected (cm). */
  maxLevelErrorCm?: number;
}

/**
 * Build a space measurement from the floor height and the two top corners of
 * an opening, all in world metres (WebXR "local" space, y up). Width is the
 * horizontal distance between the corners; height is their mean height above
 * the floor. Implausible geometry is reported as unreliable rather than
 * silently passed through.
 */
export const measurementFromCorners = (
  floorY: number,
  topLeft: PointMetres,
  topRight: PointMetres,
  opts: CornerMeasureOptions = {},
): SpaceMeasurement => {
  const pointU = opts.pointUncertaintyCm ?? 2;
  const maxLevel = opts.maxLevelErrorCm ?? 4;
  const widthCm = round1(Math.hypot(topRight.x - topLeft.x, topRight.z - topLeft.z) * 100);
  const heightCm = round1(((topLeft.y + topRight.y) / 2 - floorY) * 100);
  const levelErrCm = Math.abs(topLeft.y - topRight.y) * 100;
  const uncertaintyCm = round1(pointU + levelErrCm / 2);

  let unreliableReason: string | undefined;
  if (levelErrCm > maxLevel) {
    unreliableReason = "The two corners aren't level. Tap the top corners of the opening again.";
  } else if (widthCm < 20 || widthCm > 300) {
    unreliableReason = "That width doesn't look right. Tap the top-left and top-right corners of the opening.";
  } else if (heightCm < 30 || heightCm > 300) {
    unreliableReason = "That height doesn't look right. Make sure the floor was found first, then tap the top corners.";
  }

  return {
    widthCm,
    heightCm,
    depthCm: null,
    frontCm: null,
    source: 'ar',
    uncertaintyCm,
    reliable: !unreliableReason,
    unreliableReason,
  };
};
