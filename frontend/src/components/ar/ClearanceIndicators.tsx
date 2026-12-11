/**
 * Clearance labels ("6 cm", "3 cm", "+4 cm", "Door needs 64 cm in front") and
 * the front-elevation schematic used when the space was measured manually.
 *
 * Label content is derived only from the FitResult, so the WebXR view and the
 * schematic always show the same numbers.
 */
import React, { useId } from 'react';
import { TriangleAlert } from 'lucide-react';
import type { AnchorName } from '../../services/ar/xrFitSession';
import type { FitResult, SpaceMeasurement } from '../../services/ar/fitCheck';
import type { ARProduct, ProductVariant } from '../../services/ar/productCatalog';
import { formatCm } from '../../services/ar/dimensions';

export interface ClearanceLabelSpec {
  id: string;
  anchor: AnchorName;
  text: string;
  tone: 'ok' | 'bad' | 'neutral' | 'glass';
  ariaLabel: string;
}

export const getClearanceLabels = (result: FitResult | null, product: ARProduct, doorOn: boolean): ClearanceLabelSpec[] => {
  const labels: ClearanceLabelSpec[] = [];
  // An unreliable reading is 'uncertain' with no axis issues: its numbers would imply precision we don't have.
  const unreliable = result?.status === 'uncertain' && result.issues.length === 0;
  if (result && result.status !== 'unavailable' && !unreliable) {
    const { axes } = result;
    const tone = result.status === 'fits' ? 'ok' : 'neutral';
    if (axes.height.status === 'conflict') {
      const over = -(axes.height.spareCm ?? 0);
      labels.push({ id: 'overflow', anchor: 'overflow', text: `+${formatCm(over)}`, tone: 'bad', ariaLabel: `${formatCm(over)} too tall` });
    } else if (result.spareAboveCm !== null && result.spareAboveCm >= 0) {
      labels.push({ id: 'top', anchor: 'top', text: formatCm(result.spareAboveCm), tone, ariaLabel: `${formatCm(result.spareAboveCm)} spare above` });
    }
    if (axes.width.status === 'conflict') {
      const each = -(axes.width.spareCm ?? 0) / 2;
      for (const side of ['left', 'right'] as const) {
        labels.push({ id: side, anchor: side, text: `+${formatCm(each)}`, tone: 'bad', ariaLabel: `${formatCm(each)} too wide on the ${side}` });
      }
    } else if (result.spareEachSideCm !== null && result.spareEachSideCm >= 0) {
      for (const side of ['left', 'right'] as const) {
        labels.push({ id: side, anchor: side, text: formatCm(result.spareEachSideCm), tone, ariaLabel: `${formatCm(result.spareEachSideCm)} spare on the ${side}` });
      }
    }
  }
  const door = product.clearance?.doorSwingCm;
  if (doorOn && door) {
    labels.push({ id: 'door', anchor: 'door', text: `Door needs ${formatCm(door)} in front`, tone: 'glass', ariaLabel: `The door needs ${formatCm(door)} of free floor in front` });
  }
  return labels;
};

export const ClearanceLabel = React.forwardRef<HTMLSpanElement, { spec: ClearanceLabelSpec; className?: string; style?: React.CSSProperties }>(
  ({ spec, className = '', style }, ref) => (
    <span
      ref={ref}
      className={`arx-dim-label ${spec.tone === 'ok' ? 'arx-dim-label--ok' : spec.tone === 'bad' ? 'arx-dim-label--bad' : spec.tone === 'glass' ? 'arx-dim-label--glass' : ''} ${className}`}
      style={style}
      role="note"
      aria-label={spec.ariaLabel}
    >
      {spec.tone === 'bad' && <TriangleAlert size={13} strokeWidth={2} aria-hidden="true" />}
      {spec.text}
    </span>
  ),
);
ClearanceLabel.displayName = 'ClearanceLabel';

/** XR mode: labels are positioned every frame by the XR session via `register`. */
export const ClearanceIndicators: React.FC<{
  labels: ClearanceLabelSpec[];
  register: (id: string, el: HTMLElement | null, anchor: AnchorName) => void;
}> = ({ labels, register }) => (
  <>
    {labels.map((l) => (
      <ClearanceLabel key={l.id} spec={l} className="arx-xr-label" ref={(el) => register(l.id, el, l.anchor)} />
    ))}
  </>
);

// ── Front-elevation schematic (manual / demo measurements) ───────────────────

interface FitSchematicProps {
  product: ARProduct;
  variant: ProductVariant | null;
  space: SpaceMeasurement | null;
  result: FitResult | null;
  doorOn: boolean;
  /** Tallest the drawing may be (CSS length) — the rest of the screen holds the result UI. */
  maxHeight: string;
}

const MARGIN = 16;
const FLOOR = 8;

/**
 * Drawn in centimetres (the SVG viewBox is the room), so proportions are
 * exact: the gaps you see are the gaps that were measured.
 */
export const FitSchematic: React.FC<FitSchematicProps> = ({ product, variant, space, result, doorOn, maxHeight }) => {
  const uid = useId().replace(/:/g, '');
  const p = product.dims;
  const ow = space?.widthCm && space.widthCm > 0 ? space.widthCm : null;
  const oh = space?.heightCm && space.heightCm > 0 ? space.heightCm : null;
  const openW = ow ?? p.width + 6;
  const openH = oh ?? p.height + 6;
  const half = Math.max(openW, p.width) / 2 + MARGIN;
  const top = Math.max(openH, p.height) + MARGIN;
  const vbW = half * 2;
  const vbH = top + FLOOR;
  const X = (x: number) => x + half; // x is centred on the opening
  const Y = (y: number) => top - y; // y is height above the floor

  const status = result?.status;
  const outline = status === 'fits' ? '#2f9e57' : status === 'no-fit' ? '#d8402f' : '#ffffff';
  const dashed = status !== 'fits' && status !== 'no-fit';
  const heightOver = result?.axes.height.status === 'conflict' ? -(result.axes.height.spareCm ?? 0) : 0;
  const widthOverEach = result?.axes.width.status === 'conflict' ? -(result.axes.width.spareCm ?? 0) / 2 : 0;
  const body = variant?.hex || '#b9bdc1';

  const pct = (x: number, y: number): React.CSSProperties => ({ left: `${(X(x) / vbW) * 100}%`, top: `${(Y(y) / vbH) * 100}%` });
  const labelY = p.height * 0.55;
  const gapEach = Math.max(0, (openW - p.width) / 2);
  const anchors: Record<AnchorName, React.CSSProperties> = {
    top: pct(0, p.height <= openH ? (p.height + openH) / 2 : openH),
    left: pct(-openW / 2 + gapEach / 2, labelY),
    right: pct(openW / 2 - gapEach / 2, labelY),
    overflow: pct(p.width / 2, Math.max(p.height, openH)),
    door: pct(0, -FLOOR / 2),
    model: pct(0, p.height / 2),
  };
  const labels = getClearanceLabels(result, product, doorOn);

  return (
    <figure
      className="arx-schematic"
      aria-label="Front view of the space and the appliance, drawn to scale"
      // Height-led sizing keeps the exact aspect ratio, so % label positions stay on the drawing.
      style={{ aspectRatio: `${vbW} / ${vbH}`, height: `min(${maxHeight}, calc(min(100vw - 32px, 360px) * ${(vbH / vbW).toFixed(4)}))` }}
    >
      <svg viewBox={`0 0 ${vbW} ${vbH}`} role="img" aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-body`} x1="0" x2="1">
            <stop offset="0" stopColor={body} stopOpacity="0.92" />
            <stop offset="0.5" stopColor={body} />
            <stop offset="1" stopColor={body} stopOpacity="0.8" />
          </linearGradient>
          <pattern id={`${uid}-stripes`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="4" height="4" fill="rgba(216,64,47,0.25)" />
            <rect width="1.6" height="4" fill="#d8402f" />
          </pattern>
        </defs>
        {/* Cabinets around the opening */}
        <rect x={0} y={0} width={vbW} height={Y(openH)} fill="#e8e1d2" />
        <rect x={0} y={Y(openH)} width={X(-openW / 2)} height={openH} fill="#e3dccc" />
        <rect x={X(openW / 2)} y={Y(openH)} width={vbW - X(openW / 2)} height={openH} fill="#e3dccc" />
        <rect x={X(-openW / 2)} y={Y(openH)} width={openW} height={openH} fill="#cbc2b0" />
        <line x1={0} x2={vbW} y1={Y(openH)} y2={Y(openH)} stroke="#d2c9b7" strokeWidth={0.6} />
        {/* Floor */}
        <rect x={0} y={Y(0)} width={vbW} height={FLOOR} fill="#8a6a4a" />

        {/* Spare space tint + outline of the opening */}
        {status === 'fits' && <rect x={X(-openW / 2)} y={Y(openH)} width={openW} height={openH} fill="rgba(47,158,87,0.55)" />}

        {/* Appliance front */}
        <g>
          <rect x={X(-p.width / 2)} y={Y(p.height)} width={p.width} height={p.height} rx={1.2} fill={`url(#${uid}-body)`} stroke="rgba(0,0,0,0.25)" strokeWidth={0.4} />
          <line x1={X(-p.width / 2)} x2={X(p.width / 2)} y1={Y(p.height * 0.62)} y2={Y(p.height * 0.62)} stroke="rgba(0,0,0,0.45)" strokeWidth={0.5} />
          <rect x={X(-p.width * 0.14)} y={Y(p.height - 3)} width={p.width * 0.28} height={1.4} rx={0.5} fill="#1d1e20" />
          <rect x={X(-p.width * 0.14)} y={Y(p.height * 0.62 - 3)} width={p.width * 0.28} height={1.4} rx={0.5} fill="#1d1e20" />
        </g>

        {heightOver > 0 && <rect x={X(-p.width / 2)} y={Y(p.height)} width={p.width} height={heightOver} fill={`url(#${uid}-stripes)`} />}
        {widthOverEach > 0 &&
          [-1, 1].map((s) => (
            <rect
              key={s}
              x={s < 0 ? X(-p.width / 2) : X(openW / 2)}
              y={Y(Math.min(p.height, openH))}
              width={widthOverEach}
              height={Math.min(p.height, openH)}
              fill={`url(#${uid}-stripes)`}
            />
          ))}

        {status === 'no-fit' ? (
          <rect x={X(-p.width / 2)} y={Y(p.height)} width={p.width} height={p.height} fill="none" stroke={outline} strokeWidth={0.9} />
        ) : (
          <rect
            x={X(-openW / 2)}
            y={Y(openH)}
            width={openW}
            height={openH}
            fill="none"
            stroke={outline}
            strokeWidth={dashed ? 0.7 : 1.4}
            strokeDasharray={dashed ? '2.5 2' : undefined}
          />
        )}

        {doorOn && product.clearance?.doorSwingCm && (
          <path
            d={`M ${X(-p.width / 2)} ${Y(0) + 1} Q ${X(0)} ${Y(0) + FLOOR * 1.6} ${X(p.width / 2)} ${Y(0) + 1}`}
            fill="none"
            stroke="#fff"
            strokeWidth={0.6}
            strokeDasharray="1.6 1.4"
          />
        )}
      </svg>
      {labels.map((l) => (
        <ClearanceLabel key={l.id} spec={l} className="arx-schematic__label" style={anchors[l.anchor]} />
      ))}
    </figure>
  );
};
