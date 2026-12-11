/**
 * Furniture "View in your room".
 *
 *  - Real AR reuses the existing model-viewer stack: activateAR() cascades
 *    WebXR → Scene Viewer → Quick Look. In WebXR, model-viewer does floor
 *    detection, placement, drag-to-move and twist-to-turn; `ar-scale="fixed"`
 *    keeps the model at true size. `FurnitureXROverlay` is our UI, rendered as
 *    model-viewer children so it shows in the WebXR DOM overlay.
 *  - `FurnitureDemoView` is the fallback for devices without AR: a camera
 *    preview with the same controls, clearly labelled Demo and "not to scale",
 *    because without world tracking we cannot honestly show true size.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, Ruler, ShoppingBag, Check, RotateCw } from 'lucide-react';
import {
  ARTopBar,
  ARInstructionOverlay,
  ARStatusPill,
  ARPlacementControls,
  ARPoweredBy,
  ARToast,
  CloseButton,
} from './ARChrome';
import { ARMeasurementOverlay } from './ARMeasurementOverlay';
import { ARCameraView, useCameraStream } from './ARCameraView';
import { ARPermissionFallback } from './ARFallbacks';
import type { ARProduct, ProductVariant } from '../../services/ar/productCatalog';
import { ProductDimensionsCm, formatTrueSize } from '../../services/ar/dimensions';
import { applyVariantColor } from '../../utils/materialApply';

// ── model-viewer AR session state ────────────────────────────────────────────

export type MVArStatus = 'not-presenting' | 'session-started' | 'object-placed' | 'failed';

export interface FurnitureARState {
  status: MVArStatus;
  tracking: boolean;
}

/** Mirrors model-viewer's `ar-status` / `ar-tracking` events into React state. */
export const useModelViewerAR = (mvRef: React.RefObject<HTMLElement>, mounted: boolean, onFailed: () => void) => {
  const [state, setState] = useState<FurnitureARState>({ status: 'not-presenting', tracking: true });
  const failedRef = useRef(onFailed);
  failedRef.current = onFailed;

  useEffect(() => {
    const mv = mvRef.current;
    if (!mv) return;
    const onStatus = (e: any) => {
      const status = e.detail?.status as MVArStatus;
      setState((s) => ({ ...s, status, tracking: status === 'session-started' ? true : s.tracking }));
      if (status === 'failed') failedRef.current();
    };
    const onTracking = (e: any) => setState((s) => ({ ...s, tracking: e.detail?.status !== 'not-tracking' }));
    mv.addEventListener('ar-status', onStatus);
    mv.addEventListener('ar-tracking', onTracking);
    return () => {
      mv.removeEventListener('ar-status', onStatus);
      mv.removeEventListener('ar-tracking', onTracking);
    };
  }, [mvRef, mounted]);

  return state;
};

// ── Shared furniture controls ────────────────────────────────────────────────

interface FurnitureControlsProps {
  variant: ProductVariant | null;
  sizeOn: boolean;
  added: boolean;
  onToggleSize: () => void;
  onCycleVariant: () => void;
  onAdd: () => void;
  canCycle: boolean;
}

const FurnitureControls: React.FC<FurnitureControlsProps> = ({ variant, sizeOn, added, onToggleSize, onCycleVariant, onAdd, canCycle }) => (
  <ARPlacementControls
    left={{
      icon: Ruler,
      label: 'Size',
      ariaLabel: sizeOn ? 'Hide measurements' : 'Show measurements',
      pressed: sizeOn,
      onClick: onToggleSize,
    }}
    centre={{
      colour: variant?.hex || '#efece6',
      ariaLabel: canCycle ? `Finish: ${variant?.label}. Tap for the next finish` : `Finish: ${variant?.label || 'default'}`,
      onClick: onCycleVariant,
      disabled: !canCycle,
    }}
    right={{
      icon: added ? Check : ShoppingBag,
      label: added ? 'Added' : 'Add',
      ariaLabel: added ? 'Added to your room list' : 'Add to your room list',
      onClick: onAdd,
    }}
  />
);

// ── WebXR overlay (rendered inside <model-viewer>) ───────────────────────────

interface FurnitureXROverlayProps {
  product: ARProduct;
  dims: ProductDimensionsCm;
  variant: ProductVariant | null;
  mvRef: React.RefObject<HTMLElement>;
  modelKey: string | number;
  ar: FurnitureARState;
  added: boolean;
  toast: { message: string | null; id: number };
  onCycleVariant: () => void;
  onAdd: () => void;
}

export const FurnitureXROverlay: React.FC<FurnitureXROverlayProps> = ({
  product,
  dims,
  variant,
  mvRef,
  modelKey,
  ar,
  added,
  toast,
  onCycleVariant,
  onAdd,
}) => {
  const [sizeOn, setSizeOn] = useState(false);
  const placed = ar.status === 'object-placed';
  useEffect(() => {
    if (ar.status === 'not-presenting') setSizeOn(false);
  }, [ar.status]);

  let status: React.ReactNode;
  if (!placed) {
    status = (
      <>
        <ARInstructionOverlay title="Move your phone slowly across the floor" />
        <ARStatusPill busy wide>
          Finding the floor
        </ARStatusPill>
      </>
    );
  } else if (!ar.tracking) {
    status = <ARStatusPill wide>Tracking lost. Move your phone slowly.</ARStatusPill>;
  } else if (sizeOn) {
    status = (
      <ARStatusPill icon={Lock} wide>
        True size · {formatTrueSize(dims)}
      </ARStatusPill>
    );
  } else {
    status = <ARStatusPill wide>Drag to move. Twist to turn.</ARStatusPill>;
  }

  return (
    <>
      {/* model-viewer ends the WebXR session when anything in this slot is clicked. */}
      <CloseButton slot="exit-webxr-ar-button" className="arx-xr-exit" label="Close AR" />
      <div className="arx arx-xr-overlay">
        <ARTopBar hideClose badge={product.isSample ? 'Demo' : null} />
        {ar.status !== 'not-presenting' && <ARToast message={toast.message} id={toast.id} />}
        <div className="arx-bottom">
          {status}
          {placed && (
            <FurnitureControls
              variant={variant}
              sizeOn={sizeOn}
              added={added}
              canCycle={product.variants.length > 1}
              onToggleSize={() => setSizeOn((v) => !v)}
              onCycleVariant={onCycleVariant}
              onAdd={onAdd}
            />
          )}
          <ARPoweredBy />
        </div>
      </div>
      <ARMeasurementOverlay mvRef={mvRef} dims={dims} visible={placed && sizeOn} modelKey={modelKey} />
    </>
  );
};

// ── Demo preview for devices without AR ──────────────────────────────────────

interface FurnitureDemoViewProps {
  product: ARProduct;
  dims: ProductDimensionsCm;
  variant: ProductVariant | null;
  modelUrl: string;
  modelScale: number;
  added: boolean;
  toast: { message: string | null; id: number };
  onClose: () => void;
  onCycleVariant: () => void;
  onAdd: () => void;
}

type Pt = { x: number; y: number };

export const FurnitureDemoView: React.FC<FurnitureDemoViewProps> = ({
  product,
  dims,
  variant,
  modelUrl,
  modelScale,
  added,
  toast,
  onClose,
  onCycleVariant,
  onAdd,
}) => {
  const [useCamera, setUseCamera] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const camera = useCameraStream(useCamera, attempt);
  // Some browsers (Firefox) never answer if the permission prompt is dismissed.
  const [cameraSlow, setCameraSlow] = useState(false);
  useEffect(() => {
    if (camera.state !== 'requesting') {
      setCameraSlow(false);
      return;
    }
    const t = window.setTimeout(() => setCameraSlow(true), 6000);
    return () => window.clearTimeout(t);
  }, [camera.state]);
  const mvRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [modelKey, setModelKey] = useState(0);
  const [placedAt, setPlacedAt] = useState<Pt | null>(null);
  const [yaw, setYaw] = useState(30);
  const [sizeOn, setSizeOn] = useState(false);
  const pointers = useRef(new Map<number, Pt>());
  const gesture = useRef<{ moved: boolean; angle: number | null }>({ moved: false, angle: null });

  useEffect(() => {
    const mv = mvRef.current as any;
    if (!mv) return;
    const onLoad = () => setModelKey((k) => k + 1);
    mv.addEventListener('load', onLoad);
    return () => mv.removeEventListener('load', onLoad);
  }, []);

  useEffect(() => {
    const mv = mvRef.current as any;
    if (mv?.loaded && variant && !variant.src) applyVariantColor(mv, variant.hex, variant.materialName);
  }, [variant, modelKey]);

  const twistAngle = () => {
    const [a, b] = [...pointers.current.values()];
    return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    gesture.current = { moved: false, angle: pointers.current.size === 2 ? twistAngle() : null };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const next = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, next);
    if (Math.hypot(next.x - prev.x, next.y - prev.y) > 2) gesture.current.moved = true;
    if (!placedAt) return;
    if (pointers.current.size === 2) {
      const angle = twistAngle();
      if (gesture.current.angle !== null) setYaw((y) => y + (angle - gesture.current.angle!));
      gesture.current.angle = angle;
    } else if (pointers.current.size === 1) {
      setPlacedAt((p) => (p ? { x: p.x + next.x - prev.x, y: p.y + next.y - prev.y } : p));
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) gesture.current.angle = null;
    if (!placedAt && !gesture.current.moved && stageRef.current) {
      const r = stageRef.current.getBoundingClientRect();
      setPlacedAt({ x: e.clientX - r.left, y: e.clientY - r.top });
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 30 : 10;
    const moves: Record<string, Pt> = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } };
    if (moves[e.key] && placedAt) {
      e.preventDefault();
      setPlacedAt({ x: placedAt.x + moves[e.key].x, y: placedAt.y + moves[e.key].y });
    } else if (e.key === 'q' || e.key === 'e') {
      setYaw((y) => y + (e.key === 'e' ? 15 : -15));
    } else if ((e.key === 'Enter' || e.key === ' ') && !placedAt && stageRef.current) {
      e.preventDefault();
      const r = stageRef.current.getBoundingClientRect();
      setPlacedAt({ x: r.width / 2, y: r.height * 0.62 });
    }
  };

  const centre = useCallback(() => {
    const r = stageRef.current?.getBoundingClientRect();
    if (r) setPlacedAt({ x: r.width / 2, y: r.height * 0.62 });
  }, []);

  if (camera.state === 'denied') {
    return (
      <ARPermissionFallback
        onClose={onClose}
        onRetry={() => setAttempt((a) => a + 1)}
        alternative={{ label: 'Continue without camera', onClick: () => setUseCamera(false) }}
        badge="Demo"
      />
    );
  }

  let status: React.ReactNode;
  if (camera.state === 'requesting') {
    status = (
      <>
        <ARStatusPill busy wide>Waiting for camera access</ARStatusPill>
        {cameraSlow && (
          <>
            <ARInstructionOverlay title="Choose Allow when your browser asks to use the camera" sub="If you dismissed the question, the camera stays off. You can carry on without it." />
            <button type="button" className="arx-cta arx-cta--light" onClick={() => setUseCamera(false)}>
              Continue without camera
            </button>
          </>
        )}
      </>
    );
  } else if (!placedAt) {
    status = (
      <ARInstructionOverlay
        title="Tap the floor where it goes"
        sub="Demo preview: your camera isn't tracked here, so the chair isn't shown to scale."
      />
    );
  } else if (sizeOn) {
    status = <ARStatusPill wide>Product size · {formatTrueSize(dims)}</ARStatusPill>;
  } else {
    status = <ARStatusPill wide>Drag to move. Twist to turn.</ARStatusPill>;
  }

  return (
    <div className="arx arx-ar" role="dialog" aria-modal="true" aria-label={`${product.name} demo preview`}>
      <ARCameraView stream={camera.stream} />
      <div
        ref={stageRef}
        className="arx-demo-stage"
        tabIndex={0}
        aria-label={placedAt ? `${product.name} placed. Arrow keys move it, Q and E turn it.` : 'Press Enter to place the item'}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={(e) => placedAt && setYaw((y) => y + e.deltaY * 0.15)}
        onKeyDown={onKeyDown}
      >
        {!placedAt && camera.state !== 'requesting' && <div className="arx-place-marker" aria-hidden="true" />}
        <div className={`arx-demo-model ${placedAt ? 'is-placed' : ''}`} style={placedAt ? { left: placedAt.x, top: placedAt.y } : { left: '50%', top: '62%' }}>
          <model-viewer
            ref={mvRef}
            src={modelUrl}
            alt={`${product.name}${variant ? `, ${variant.label}` : ''}`}
            loading="eager"
            interaction-prompt="none"
            camera-orbit={`${-yaw}deg 72deg 135%`}
            interpolation-decay="40"
            shadow-intensity="1.1"
            shadow-softness="0.7"
            environment-image="neutral"
            tone-mapping="neutral"
            scale={`${modelScale} ${modelScale} ${modelScale}`}
          >
            <div slot="progress-bar" hidden />
            <ARMeasurementOverlay mvRef={mvRef} dims={dims} visible={!!placedAt && sizeOn} modelKey={modelKey} />
          </model-viewer>
        </div>
      </div>
      <ARTopBar onClose={onClose} badge="Demo" />
      <ARToast message={toast.message} id={toast.id} />
      <div className="arx-bottom">
        {status}
        {placedAt && (
          <>
            <FurnitureControls
              variant={variant}
              sizeOn={sizeOn}
              added={added}
              canCycle={product.variants.length > 1}
              onToggleSize={() => setSizeOn((v) => !v)}
              onCycleVariant={onCycleVariant}
              onAdd={onAdd}
            />
            <div className="arx-row-links">
              <button type="button" className="arx-link" onClick={() => setYaw((y) => y + 45)} aria-label="Turn 45 degrees">
                <RotateCw size={14} strokeWidth={1.9} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
                Turn
              </button>
              <button type="button" className="arx-link" onClick={centre}>
                Re-centre
              </button>
            </div>
          </>
        )}
        <ARPoweredBy />
      </div>
    </div>
  );
};
