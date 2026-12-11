/**
 * Run with: npm run test:ar   (Node's built-in runner, no extra dependencies)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateFit,
  findFittingAlternative,
  measurementFromCorners,
  type FitProduct,
  type SpaceMeasurement,
} from './fitCheck.ts';
import {
  cmToMetres,
  metresToCm,
  formatDimensions,
  formatTrueSize,
  computeTrueScale,
  parseDimensions,
  dimensionsToMetres,
  isValidDimensions,
} from './dimensions.ts';

const fridge: FitProduct = {
  id: 'coldline-186',
  dims: { width: 60, depth: 66, height: 186 },
  clearance: { sideCm: 1, topCm: 2, backCm: 2, doorSwingCm: 64 },
};
const compact: FitProduct = {
  id: 'coldline-176',
  dims: { width: 60, depth: 66, height: 176 },
  clearance: fridge.clearance,
};

const manual = (over: Partial<SpaceMeasurement>): SpaceMeasurement => ({
  widthCm: 66,
  heightCm: 192,
  source: 'manual',
  uncertaintyCm: 0.5,
  reliable: true,
  ...over,
});

// ── Dimensions ───────────────────────────────────────────────────────────────

test('cm ↔ metre conversion round-trips', () => {
  assert.equal(cmToMetres(186), 1.86);
  assert.equal(metresToCm(0.78), 78);
  assert.deepEqual(dimensionsToMetres({ width: 78, depth: 82, height: 74 }), { x: 0.78, y: 0.74, z: 0.82 });
});

test('dimension labels use W × D × H order', () => {
  const chair = { width: 78, depth: 82, height: 74 };
  assert.equal(formatDimensions(chair), '78 × 82 × 74 cm');
  assert.equal(formatTrueSize(chair), '78 W × 82 D × 74 H cm');
  assert.equal(formatDimensions({ width: 60.25, depth: 66, height: 186 }), '60.3 × 66 × 186 cm');
});

test('true scale is 1 for a correctly-authored model', () => {
  const r = computeTrueScale({ x: 0.78, y: 0.74, z: 0.82 }, { width: 78, depth: 82, height: 74 });
  assert.ok(Math.abs(r.scale - 1) < 1e-9);
  assert.equal(r.proportionMismatch, false);
});

test('true scale corrects a model exported in centimetres', () => {
  const r = computeTrueScale({ x: 60, y: 186, z: 66 }, { width: 60, depth: 66, height: 186 });
  assert.ok(Math.abs(r.scale - 0.01) < 1e-9);
  assert.equal(r.proportionMismatch, false);
});

test('true scale flags a model whose proportions disagree with the spec', () => {
  const r = computeTrueScale({ x: 0.6, y: 1.5, z: 0.66 }, { width: 60, depth: 66, height: 186 });
  assert.equal(r.proportionMismatch, true);
});

test('dimension parsing and validation', () => {
  assert.deepEqual(parseDimensions('60x66x186'), { width: 60, depth: 66, height: 186 });
  assert.deepEqual(parseDimensions('78 × 82 × 74'), { width: 78, depth: 82, height: 74 });
  assert.equal(parseDimensions('60x66'), null);
  assert.equal(parseDimensions('60x-1x186'), null);
  assert.equal(isValidDimensions({ width: 1, depth: 1, height: NaN }), false);
});

// ── Fit verdicts ─────────────────────────────────────────────────────────────

test('a space that fits reports spare per side and above', () => {
  const r = evaluateFit(fridge, manual({}));
  assert.equal(r.status, 'fits');
  assert.equal(r.spareEachSideCm, 3);
  assert.equal(r.spareAboveCm, 6);
  assert.equal(r.headline, 'It fits · 3 cm spare each side');
  assert.deepEqual(r.unchecked.sort(), ['depth', 'front']);
});

test('a space 4 cm too short is "Too tall by 4 cm"', () => {
  const r = evaluateFit(fridge, manual({ heightCm: 182 }));
  assert.equal(r.status, 'no-fit');
  assert.equal(r.headline, 'Too tall by 4 cm');
  assert.equal(r.axes.height.spareCm, -4);
  assert.match(r.detail, /182 cm high/);
  assert.match(r.detail, /186 cm model/);
});

test('a space that is too narrow reports the excess width', () => {
  const r = evaluateFit(fridge, manual({ widthCm: 58 }));
  assert.equal(r.status, 'no-fit');
  assert.equal(r.headline, 'Too wide by 2 cm');
  assert.equal(r.issues[0].axis, 'width');
});

test('a measured depth that is too shallow reports a depth conflict', () => {
  const r = evaluateFit(fridge, manual({ depthCm: 60 }));
  assert.equal(r.status, 'no-fit');
  assert.equal(r.headline, 'Too deep by 6 cm');
});

test('multiple conflicts put the worst first and mention the rest', () => {
  const r = evaluateFit(fridge, manual({ widthCm: 59, heightCm: 180 }));
  assert.equal(r.headline, 'Too tall by 6 cm');
  assert.equal(r.issues.length, 2);
  assert.match(r.detail, /too wide by 1 cm/);
});

test('missing or invalid measurements never succeed', () => {
  for (const bad of [{ widthCm: null }, { heightCm: null }, { widthCm: NaN }, { heightCm: 0 }, { widthCm: -5 }]) {
    const r = evaluateFit(fridge, manual(bad));
    assert.equal(r.status, 'unavailable', JSON.stringify(bad));
  }
});

test('unreliable measurements are uncertain, even when the numbers would fit', () => {
  const r = evaluateFit(fridge, manual({ reliable: false, unreliableReason: 'Tracking was lost.' }));
  assert.equal(r.status, 'uncertain');
  assert.equal(r.detail, 'Tracking was lost.');
});

test('spare space within the measurement error is uncertain, not a fit', () => {
  const r = evaluateFit(fridge, manual({ heightCm: 188, source: 'ar', uncertaintyCm: 2 }));
  assert.equal(r.status, 'uncertain');
  assert.equal(r.headline, 'About 2 cm spare above: measure to be sure');
});

test('the same space with an exact measurement fits', () => {
  const r = evaluateFit(fridge, manual({ heightCm: 188, uncertaintyCm: 0 }));
  assert.equal(r.status, 'fits');
});

test('insufficient ventilation clearance is reported separately from a physical conflict', () => {
  const r = evaluateFit(fridge, manual({ widthCm: 61, uncertaintyCm: 0 }));
  assert.equal(r.status, 'clearance');
  assert.match(r.detail, /1 cm each side/);
});

test('door swing clearance is checked when the front space is measured', () => {
  assert.equal(evaluateFit(fridge, manual({ frontCm: 50 })).status, 'clearance');
  assert.match(evaluateFit(fridge, manual({ frontCm: 50 })).detail, /64 cm in front/);
  assert.equal(evaluateFit(fridge, manual({ frontCm: 70 })).status, 'fits');
});

test('repositioning and re-measuring updates the verdict', () => {
  const first = evaluateFit(fridge, manual({ heightCm: 182 }));
  const second = evaluateFit(fridge, manual({ heightCm: 195 }));
  assert.equal(first.status, 'no-fit');
  assert.equal(second.status, 'fits');
});

// ── Alternatives ─────────────────────────────────────────────────────────────

test('suggests a shorter model only when it cleanly fits', () => {
  assert.equal(findFittingAlternative(fridge, [fridge, compact], manual({ heightCm: 182 }))?.id, 'coldline-176');
  // 176 + 2 cm top clearance needs 178: a 177 cm space has no fitting alternative.
  assert.equal(findFittingAlternative(fridge, [fridge, compact], manual({ heightCm: 177, uncertaintyCm: 0 })), null);
  // Too narrow for every model in the family.
  assert.equal(findFittingAlternative(fridge, [fridge, compact], manual({ widthCm: 55 })), null);
});

// ── AR corner measurement ────────────────────────────────────────────────────

test('corner taps produce width and height in cm', () => {
  const m = measurementFromCorners(0, { x: 0, y: 1.92, z: 0 }, { x: 0.66, y: 1.92, z: 0 });
  assert.equal(m.widthCm, 66);
  assert.equal(m.heightCm, 192);
  assert.equal(m.reliable, true);
  assert.equal(m.source, 'ar');
});

test('width ignores height difference and uses floor offset', () => {
  const m = measurementFromCorners(-1.4, { x: 0, y: 0.5, z: 0 }, { x: 0.36, y: 0.5, z: 0.48 });
  assert.equal(m.widthCm, 60);
  assert.equal(m.heightCm, 190);
});

test('non-level corners are rejected as unreliable', () => {
  const m = measurementFromCorners(0, { x: 0, y: 1.92, z: 0 }, { x: 0.66, y: 1.85, z: 0 });
  assert.equal(m.reliable, false);
  assert.equal(evaluateFit(fridge, m).status, 'uncertain');
});

test('implausible geometry is rejected as unreliable', () => {
  assert.equal(measurementFromCorners(0, { x: 0, y: 1.9, z: 0 }, { x: 0.05, y: 1.9, z: 0 }).reliable, false);
  assert.equal(measurementFromCorners(0, { x: 0, y: 0.1, z: 0 }, { x: 0.6, y: 0.1, z: 0 }).reliable, false);
});
