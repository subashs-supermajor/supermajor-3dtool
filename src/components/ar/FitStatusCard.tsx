/**
 * Renders a FitResult. Green is reserved for status === 'fits'; every other
 * status uses red (conflict), amber (clearance) or neutral styling, so a
 * missing or unreliable measurement can never look like a success.
 */
import React from 'react';
import { CircleCheck, CircleHelp, TriangleAlert } from 'lucide-react';
import { ARStatusPill } from './ARChrome';
import type { FitResult, AxisKey } from '../../services/ar/fitCheck';
import type { ARProduct } from '../../services/ar/productCatalog';
import { formatCm } from '../../services/ar/dimensions';

/** Top-of-screen confirmation, only for a clean fit. */
export const FitBanner: React.FC<{ result: FitResult | null }> = ({ result }) =>
  result?.status === 'fits' ? (
    <ARStatusPill icon={CircleCheck} tone="ok" wide>
      {result.headline}
    </ARStatusPill>
  ) : null;

interface FitStatusCardProps {
  result: FitResult;
  product: ARProduct;
  /** A same-family product that cleanly fits this space, if the catalogue has one. */
  alternative: ARProduct | null;
  /** "Measure again" wording differs between live AR and typed measurements. */
  remeasureLabel: string;
  onAlternative: () => void;
  onRemeasure: () => void;
  onTryAnotherSpot: () => void;
  onDone: () => void;
}

const AXIS_NOUN: Record<AxisKey, string> = { width: 'wide', height: 'high', depth: 'deep', front: 'in front' };

export const FitStatusCard: React.FC<FitStatusCardProps> = ({
  result,
  product,
  alternative,
  remeasureLabel,
  onAlternative,
  onRemeasure,
  onTryAnotherSpot,
  onDone,
}) => {
  const demo = result.source === 'demo';

  if (result.status === 'fits') {
    return (
      <div className="arx-row-links" role="group" aria-label="Fit check actions">
        <button type="button" className="arx-link" onClick={onTryAnotherSpot}>
          Try another spot
        </button>
        <button type="button" className="arx-link" onClick={onDone}>
          Done
        </button>
      </div>
    );
  }

  if (result.status === 'uncertain') {
    return (
      <>
        <div className="arx-card" role="status" aria-live="polite">
          <CircleHelp size={20} strokeWidth={1.75} aria-hidden="true" style={{ flex: 'none', marginTop: 1 }} />
          <div>
            <p className="arx-card__title">{result.headline}</p>
            <p className="arx-card__body">{result.detail}</p>
          </div>
        </div>
        <button type="button" className="arx-cta arx-cta--light" onClick={onRemeasure}>
          {remeasureLabel}
        </button>
      </>
    );
  }

  const tone = result.status === 'no-fit' ? 'bad' : result.status === 'clearance' ? 'warn' : '';
  const worst = result.issues[0];
  return (
    <section className="arx-sheet" role="alertdialog" aria-labelledby="arx-fit-title" aria-describedby="arx-fit-body">
      <div className="arx-sheet__grab" aria-hidden="true" />
      <div className="arx-sheet__head">
        {result.status === 'unavailable' ? (
          <CircleHelp size={22} strokeWidth={1.75} aria-hidden="true" style={{ flex: 'none', marginTop: 1 }} />
        ) : (
          <TriangleAlert size={22} strokeWidth={1.75} className={`arx-tone-${tone}`} aria-hidden="true" style={{ flex: 'none', marginTop: 1 }} />
        )}
        <h2 className="arx-sheet__title" id="arx-fit-title">
          {result.headline}
        </h2>
      </div>
      <p className="arx-sheet__body" id="arx-fit-body">
        {result.detail}
      </p>
      {worst && worst.availableCm !== null && worst.axis !== 'front' && (
        <ul className="arx-sheet__facts" aria-label="Measurements">
          <li>
            Space <b>{formatCm(worst.availableCm)}</b> {AXIS_NOUN[worst.axis]}
          </li>
          <li>
            {product.name.split(' ')[0]} <b>{formatCm(worst.productCm)}</b>
          </li>
          {result.status === 'no-fit' && (
            <li>
              Over by <b className="arx-tone-bad">{formatCm(-(worst.spareCm ?? 0))}</b>
            </li>
          )}
          {demo && <li>Demo values</li>}
        </ul>
      )}
      <div className="arx-sheet__actions">
        {result.status === 'unavailable' ? (
          <button type="button" className="arx-cta" onClick={onRemeasure}>
            {remeasureLabel}
          </button>
        ) : (
          alternative && (
            <button type="button" className="arx-cta" onClick={onAlternative}>
              Show the {formatCm(alternative.dims.height)} model
            </button>
          )
        )}
        <button type="button" className="arx-link" onClick={onTryAnotherSpot}>
          Try another spot
        </button>
      </div>
      <p className="arx-footer">Powered by Super Major</p>
    </section>
  );
};
