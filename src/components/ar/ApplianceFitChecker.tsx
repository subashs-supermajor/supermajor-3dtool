/**
 * Appliance "Check the fit".
 *
 *  - Live AR (WebXR + hit-test): `useXRFitSession` owns an XRFitSession;
 *    `ApplianceXROverlay` is the UI rendered into the session's DOM overlay.
 *    The opening is measured from real hit-test points.
 *  - Manual (no WebXR): `ApplianceManualFit` takes tape-measured numbers and
 *    shows a to-scale schematic. Sample products add Demo presets, labelled
 *    as such, to walk through every verdict.
 *
 * Both paths feed the same pure evaluateFit() — no fit logic lives in the UI.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { getShareableArUrl } from '../../services/ar/shareUrl';
import { CircleCheck, DoorOpen, ShoppingBag, Check, Crosshair, Ruler } from 'lucide-react';
import {
  ARTopBar,
  ARInstructionOverlay,
  ARStatusPill,
  ARPlacementControls,
  ARPoweredBy,
  ARToast,
  ICON,
} from './ARChrome';
import { ClearanceIndicators, FitSchematic, getClearanceLabels } from './ClearanceIndicators';
import { FitBanner, FitStatusCard } from './FitStatusCard';
import {
  XRFitSession,
  XRFitUnavailableError,
  FitXRState,
  VerdictTone,
} from '../../services/ar/xrFitSession';
import {
  evaluateFit,
  findFittingAlternative,
  measurementFromCorners,
  FitResult,
  PointMetres,
  SpaceMeasurement,
} from '../../services/ar/fitCheck';
import type { ARProduct, ProductVariant } from '../../services/ar/productCatalog';
import type { ProductDimensionsCm } from '../../services/ar/dimensions';

// ── Live AR session hook ─────────────────────────────────────────────────────

type Corners = { floorY: number; topLeft: PointMetres; topRight: PointMetres };

interface UseXRFitSessionArgs {
  dims: ProductDimensionsCm | null;
  doorSwingCm: number;
  variant: ProductVariant | null;
  modelUrl: string | null;
}

export const useXRFitSession = ({ dims, doorSwingCm, variant, modelUrl }: UseXRFitSessionArgs) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<XRFitSession | null>(null);
  const [active, setActive] = useState(false);
  const [state, setState] = useState<FitXRState | null>(null);
  const [corners, setCorners] = useState<Corners | null>(null);
  const [error, setError] = useState<XRFitUnavailableError | null>(null);
  const [modelError, setModelError] = useState<string | null>(null);
  /** Bumped whenever the session's product size changes, so verdict graphics redraw. */
  const [dimsVersion, setDimsVersion] = useState(0);

  /** Call synchronously inside the tap handler — WebXR needs the user gesture. */
  const start = useCallback(() => {
    const root = rootRef.current;
    if (!root || !dims || sessionRef.current) return;
    setError(null);
    setModelError(null);
    setCorners(null);
    setState({ phase: 'starting', reticleVisible: false, reticleOnFloor: false, cornerCount: 0, tracking: true });
    setActive(true);
    const s = new XRFitSession(root, dims, {
      onState: setState,
      onMeasured: setCorners,
      onEnd: () => {
        if (sessionRef.current === s) sessionRef.current = null;
        setActive(false);
        setState(null);
      },
    });
    sessionRef.current = s;
    s.setDoorSwing(doorSwingCm);
    s.start().catch((err) => {
      if (sessionRef.current === s) sessionRef.current = null;
      setActive(false);
      setState(null);
      setError(err instanceof XRFitUnavailableError ? err : new XRFitUnavailableError('failed', String(err?.message || err)));
    });
  }, [dims, doorSwingCm]);

  const end = useCallback(() => {
    sessionRef.current?.end();
  }, []);

  const started = active && state !== null && state.phase !== 'starting';

  // (Re)load the model whenever the product or a model-swap variant changes.
  useEffect(() => {
    const s = sessionRef.current;
    if (!started || !s || !modelUrl || !dims) return;
    s.setDimensions(dims);
    s.setDoorSwing(doorSwingCm);
    setDimsVersion((v) => v + 1);
    s.loadModel(modelUrl, variant && !variant.src ? { hex: variant.hex, materialName: variant.materialName } : undefined).catch(() =>
      setModelError('The 3D model could not be loaded into AR.'),
    );
    // `variant` is deliberately not a dependency: tint changes are applied below without reloading.
  }, [started, modelUrl, dims, doorSwingCm]);

  useEffect(() => {
    if (started && variant && !variant.src) sessionRef.current?.setTint(variant.hex, variant.materialName);
  }, [started, variant]);

  useEffect(() => () => void sessionRef.current?.end(), []);

  return { rootRef, sessionRef, active, state, corners, setCorners, error, setError, modelError, dimsVersion, start, end };
};

export type XRFitController = ReturnType<typeof useXRFitSession>;

// ── Shared appliance controls ────────────────────────────────────────────────

interface ApplianceControlsProps {
  product: ARProduct;
  variant: ProductVariant | null;
  doorOn: boolean;
  added: boolean;
  onToggleDoor: () => void;
  onCycleVariant: () => void;
  onAdd: () => void;
}

const ApplianceControls: React.FC<ApplianceControlsProps> = ({ product, variant, doorOn, added, onToggleDoor, onCycleVariant, onAdd }) => {
  const door = product.clearance?.doorSwingCm;
  return (
    <ARPlacementControls
      left={{
        icon: DoorOpen,
        label: 'Door',
        ariaLabel: door ? (doorOn ? 'Hide door clearance' : 'Show door clearance') : 'No door clearance data for this model',
        pressed: doorOn,
        onClick: onToggleDoor,
        disabled: !door,
      }}
      centre={{
        colour: variant?.hex || '#b9bdc1',
        ariaLabel: product.variants.length > 1 ? `Finish: ${variant?.label}. Tap for the next finish` : `Finish: ${variant?.label || 'default'}`,
        onClick: onCycleVariant,
        disabled: product.variants.length < 2,
      }}
      right={{
        icon: added ? Check : ShoppingBag,
        label: added ? 'Added' : 'Add',
        ariaLabel: added ? 'Added to your room list' : 'Add to your room list',
        onClick: onAdd,
      }}
    />
  );
};

const toneFor = (r: FitResult | null): VerdictTone => (r?.status === 'fits' ? 'ok' : r?.status === 'no-fit' ? 'bad' : 'neutral');

interface CommonFitProps {
  product: ARProduct;
  variant: ProductVariant | null;
  /** Same-family products, for "Show the 176 cm model". */
  family: ARProduct[];
  added: boolean;
  toast: { message: string | null; id: number };
  onCycleVariant: () => void;
  onAdd: (fit: { result: FitResult; measurement: SpaceMeasurement } | null) => void;
  onSwitchProduct: (p: ARProduct) => void;
  onClose: () => void;
  onDone: () => void;
}

// ── Live AR overlay ──────────────────────────────────────────────────────────

export const ApplianceXROverlay: React.FC<CommonFitProps & { xr: XRFitController }> = ({
  product,
  variant,
  family,
  added,
  toast,
  xr,
  onCycleVariant,
  onAdd,
  onSwitchProduct,
  onClose,
  onDone,
}) => {
  const [doorOn, setDoorOn] = useState(false);
  const s = xr.sessionRef.current;
  const st = xr.state;

  const measurement = useMemo(
    () => (xr.corners ? measurementFromCorners(xr.corners.floorY, xr.corners.topLeft, xr.corners.topRight) : null),
    [xr.corners],
  );
  const result = useMemo(() => (measurement ? evaluateFit(product, measurement) : null), [product, measurement]);
  const alternative = useMemo(
    () => (result?.status === 'no-fit' && measurement ? findFittingAlternative(product, family, measurement) : null),
    [result, product, family, measurement],
  );

  useEffect(() => {
    if (!s || !result) return;
    const h = result.axes.height.status === 'conflict' ? -(result.axes.height.spareCm ?? 0) : 0;
    const w = result.axes.width.status === 'conflict' ? -(result.axes.width.spareCm ?? 0) : 0;
    s.showVerdict(toneFor(result), { height: h, width: w });
  }, [s, result, xr.dimsVersion]);

  useEffect(() => {
    s?.setDoorVisible(doorOn);
  }, [s, doorOn]);

  const register = useCallback((id: string, el: HTMLElement | null, anchor: any) => s?.registerLabel(id, el, anchor), [s]);
  const labels = getClearanceLabels(st?.phase === 'measured' ? result : null, product, doorOn && !!st && st.phase !== 'scanning' && st.phase !== 'aim');

  const remeasure = () => {
    xr.setCorners(null);
    s?.startMeasuring();
  };
  const anotherSpot = () => {
    xr.setCorners(null);
    s?.reposition();
  };

  const phase = st?.phase ?? 'starting';
  let bottom: React.ReactNode = null;
  let showControls = false;

  if (xr.modelError) {
    bottom = <ARStatusPill wide>{xr.modelError}</ARStatusPill>;
  } else if (phase === 'starting') {
    bottom = <ARStatusPill busy wide>Starting AR</ARStatusPill>;
  } else if (st && !st.tracking && phase !== 'measured') {
    bottom = <ARStatusPill wide>Tracking lost. Move your phone slowly.</ARStatusPill>;
  } else if (phase === 'scanning') {
    bottom = (
      <>
        <ARInstructionOverlay title="Move your phone slowly across the floor" />
        <ARStatusPill busy wide>
          Finding the floor
        </ARStatusPill>
      </>
    );
  } else if (phase === 'aim') {
    bottom = (
      <>
        <ARInstructionOverlay align="left" title="Tap the floor where it goes" sub="Aim at the floor in front of the opening." />
        <ARStatusPill icon={st?.reticleOnFloor ? CircleCheck : undefined} wide>
          {st?.reticleOnFloor ? 'Floor found' : 'Point at the floor'}
        </ARStatusPill>
      </>
    );
  } else if (phase === 'placed') {
    showControls = true;
    bottom = (
      <>
        <ARInstructionOverlay align="left" title="Now measure the space" sub="You'll tap the top-left, then the top-right corner of the opening." />
        <button type="button" className="arx-cta arx-cta--light" onClick={remeasure}>
          <Ruler {...ICON} aria-hidden="true" />
          Tap the cabinet edges to measure
        </button>
      </>
    );
  } else if (phase === 'measuring') {
    bottom = (
      <>
        <ARInstructionOverlay
          align="left"
          title={st?.cornerCount ? 'Now tap the top-right corner' : 'Tap the top-left corner of the opening'}
          sub="Line the circle up with the underside of the cabinet, right at the edge."
        />
        <ARStatusPill icon={Crosshair} wide>
          {st?.reticleVisible ? 'Edge found: tap to mark it' : 'Move closer to the edge'}
        </ARStatusPill>
        <div className="arx-row-links">
          {!!st?.cornerCount && (
            <button type="button" className="arx-link" onClick={() => s?.undoCorner()}>
              Undo
            </button>
          )}
          <button type="button" className="arx-link" onClick={anotherSpot}>
            Move the appliance
          </button>
        </div>
      </>
    );
  } else if (phase === 'measured' && result && measurement) {
    showControls = result.status === 'fits';
    bottom = (
      <FitStatusCard
        result={result}
        product={product}
        alternative={alternative}
        remeasureLabel="Tap the cabinet edges to measure"
        onAlternative={() => alternative && onSwitchProduct(alternative)}
        onRemeasure={remeasure}
        onTryAnotherSpot={anotherSpot}
        onDone={onDone}
      />
    );
  }

  const sheet = phase === 'measured' && result && result.status !== 'fits' && result.status !== 'uncertain';

  return (
    <>
      <ARTopBar onClose={onClose} badge={product.isSample ? 'Demo' : null} />
      <div className="arx-top-status">
        <FitBanner result={phase === 'measured' ? result : null} />
      </div>
      <ARToast message={toast.message} id={toast.id} />
      {phase === 'measuring' && <div className="arx-crosshair" aria-hidden="true" />}
      <ClearanceIndicators labels={labels} register={register} />
      <div className="arx-bottom">
        {bottom}
        {showControls && (
          <ApplianceControls
            product={product}
            variant={variant}
            doorOn={doorOn}
            added={added}
            onToggleDoor={() => setDoorOn((v) => !v)}
            onCycleVariant={onCycleVariant}
            onAdd={() => onAdd(result && measurement ? { result, measurement } : null)}
          />
        )}
        {!sheet && <ARPoweredBy />}
      </div>
    </>
  );
};

// ── Manual / demo measurement ────────────────────────────────────────────────

type Fields = { width: string; height: string; depth: string; front: string };
const EMPTY: Fields = { width: '', height: '', depth: '', front: '' };

const toNum = (s: string): number | null => {
  if (!s.trim()) return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

interface DemoPreset {
  id: string;
  label: string;
  build: (d: ProductDimensionsCm) => { fields: Fields; reliable?: boolean; reason?: string };
}

/** Demo presets for the sample products — each is labelled Demo in the result. */
const DEMO_PRESETS: DemoPreset[] = [
  { id: 'fits', label: 'Fits', build: (d) => ({ fields: { ...EMPTY, width: String(d.width + 6), height: String(d.height + 6) } }) },
  { id: 'short', label: '4 cm too short', build: (d) => ({ fields: { ...EMPTY, width: String(d.width + 6), height: String(d.height - 4) } }) },
  { id: 'narrow', label: 'Too narrow', build: (d) => ({ fields: { ...EMPTY, width: String(d.width - 2), height: String(d.height + 6) } }) },
  {
    id: 'unreliable',
    label: 'Unreliable reading',
    build: (d) => ({
      fields: { ...EMPTY, width: String(d.width + 6), height: String(d.height + 6) },
      reliable: false,
      reason: 'Demo: the reading jumped while measuring. Measure the opening again to be sure.',
    }),
  },
  { id: 'missing', label: 'No measurement', build: () => ({ fields: { ...EMPTY } }) },
];

export const ApplianceManualFit: React.FC<CommonFitProps & { reason: string | null }> = ({
  product,
  variant,
  family,
  added,
  toast,
  reason,
  onCycleVariant,
  onAdd,
  onSwitchProduct,
  onClose,
  onDone,
}) => {
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [preset, setPreset] = useState<string | null>(null);
  const [measurement, setMeasurement] = useState<SpaceMeasurement | null>(null);
  const [doorOn, setDoorOn] = useState(false);
  const door = product.clearance?.doorSwingCm;

  const result = useMemo(() => (measurement ? evaluateFit(product, measurement) : null), [product, measurement]);
  const alternative = useMemo(
    () => (result?.status === 'no-fit' && measurement ? findFittingAlternative(product, family, measurement) : null),
    [result, product, family, measurement],
  );

  const submit = (f: Fields, source: SpaceMeasurement['source'], reliable = true, unreliableReason?: string) => {
    setMeasurement({
      widthCm: toNum(f.width),
      heightCm: toNum(f.height),
      depthCm: toNum(f.depth),
      frontCm: toNum(f.front),
      source,
      // A careful tape measurement is good to about half a centimetre.
      uncertaintyCm: source === 'manual' ? 0.5 : 0,
      reliable,
      unreliableReason,
    });
  };

  const runPreset = (p: DemoPreset) => {
    const built = p.build(product.dims);
    setPreset(p.id);
    setFields(built.fields);
    submit(built.fields, 'demo', built.reliable ?? true, built.reason);
  };

  const edit = () => setMeasurement(null);
  const field = (key: keyof Fields, label: string, optional?: boolean) => (
    <label className="arx-field">
      <span>
        {label}
        {optional ? ' (optional)' : ''}
      </span>
      <span className="arx-field__box">
        <input
          inputMode="decimal"
          autoComplete="off"
          value={fields[key]}
          onChange={(e) => {
            setPreset(null);
            setFields((f) => ({ ...f, [key]: e.target.value }));
          }}
          aria-describedby="arx-measure-help"
        />
        <span className="arx-field__unit">cm</span>
      </span>
    </label>
  );

  const desktop = useMemo(() => !window.matchMedia?.('(pointer: coarse)').matches, []);
  const share = useMemo(() => getShareableArUrl(), []);
  const badge = product.isSample ? 'Demo' : 'Manual';
  const sheet = result && result.status !== 'fits' && result.status !== 'uncertain';
  // Room left under the drawing for the result UI (sheet > controls > uncertain card).
  const reservePx = sheet ? 360 : result?.status === 'fits' ? 270 : 250;

  return (
    <div className="arx arx-ar" role="dialog" aria-modal="true" aria-label={`Check the fit: ${product.name}`}>
      <div className="arx-ar__backdrop" aria-hidden="true" />
      <ARTopBar onClose={onClose} badge={badge} />
      <div className="arx-top-status">
        <FitBanner result={result} />
      </div>
      <ARToast message={toast.message} id={toast.id} />

      <div
        className="arx-fit-scroll"
        style={result ? { paddingTop: 'calc(118px + var(--arx-safe-top))', paddingBottom: `calc(${reservePx}px + var(--arx-safe-bottom))` } : undefined}
      >
        {!result ? (
          <form
            className="arx-form"
            onSubmit={(e) => {
              e.preventDefault();
              submit(fields, preset ? 'demo' : 'manual');
            }}
          >
            <p className="arx-form__title">Measure the space</p>
            <p className="arx-form__sub" id="arx-measure-help">
              {reason ? `${reason} ` : ''}Measure the opening at its narrowest point: wall to wall, and floor to the underside of the cabinet.
            </p>
            {field('width', 'Width')}
            {field('height', 'Height')}
            {field('depth', 'Depth', true)}
            {door ? field('front', 'Space in front', true) : <span />}
            {product.isSample && (
              <div className="arx-chips" role="group" aria-label="Demo spaces">
                {DEMO_PRESETS.map((p) => (
                  <button key={p.id} type="button" className="arx-chip" aria-pressed={preset === p.id} onClick={() => runPreset(p)}>
                    {p.label}
                  </button>
                ))}
              </div>
            )}
            <button type="submit" className="arx-cta arx-cta--light">
              Check the fit
            </button>
            {desktop && (
              <div className="arx-handoff">
                <div className="arx-fallback__qr">
                  <QRCodeSVG value={share.url} size={72} level="M" aria-label="QR code to measure live on your phone" />
                </div>
                <span>
                  Have an Android phone? Scan to measure the space live with AR.
                  {share.unreachable && ' (This link points at localhost: run npm run dev:mobile so your phone can open it.)'}
                  {share.insecure && ' (Use the https link: AR is blocked on plain http.)'}
                </span>
              </div>
            )}
          </form>
        ) : (
          <>
            <FitSchematic
              product={product}
              variant={variant}
              space={measurement}
              result={result}
              // The Door toggle is only on screen for a clean fit, so the overlay follows it.
              doorOn={doorOn && result.status === 'fits'}
              maxHeight={`max(200px, calc(var(--arx-vh, 100vh) - ${reservePx + 150}px))`}
            />
            {result.status === 'fits' && <ARInstructionOverlay align="left" title={result.detail} sub={measurement?.source === 'demo' ? 'Demo values.' : undefined} />}
          </>
        )}
      </div>

      <div className="arx-bottom">
        {result && measurement && (
          <>
            {result.status === 'fits' && (
              <ApplianceControls
                product={product}
                variant={variant}
                doorOn={doorOn}
                added={added}
                onToggleDoor={() => setDoorOn((v) => !v)}
                onCycleVariant={onCycleVariant}
                onAdd={() => onAdd({ result, measurement })}
              />
            )}
            <FitStatusCard
              result={result}
              product={product}
              alternative={alternative}
              remeasureLabel="Change measurements"
              onAlternative={() => alternative && onSwitchProduct(alternative)}
              onRemeasure={edit}
              onTryAnotherSpot={edit}
              onDone={onDone}
            />
          </>
        )}
        {!sheet && <ARPoweredBy />}
      </div>
    </div>
  );
};
