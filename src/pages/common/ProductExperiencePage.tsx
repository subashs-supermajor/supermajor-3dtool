/**
 * End-user product experience: preview → "View in your room" (furniture) or
 * "Check the fit" (appliances).
 *
 *   /try/:productId          sample products (labelled Demo)
 *   /try/p/:pubId            any published Super Major project
 *       ?kind=appliance|furniture   override the inferred product type
 *       ?dims=60x66x186             spec-sheet W×D×H in cm (else the model's bounds are used)
 *       ?door=64                    door swing clearance in cm (appliances)
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Armchair, Ruler, Check } from 'lucide-react';
import { ProductPreview } from '../../components/ar/ProductPreview';
import { FurnitureXROverlay, FurnitureDemoView, useModelViewerAR } from '../../components/ar/FurniturePlacementController';
import { ApplianceXROverlay, ApplianceManualFit, useXRFitSession } from '../../components/ar/ApplianceFitChecker';
import { ARLaunchPrompt, ARPermissionFallback, ARUnsupportedDeviceFallback, UnsupportedReason } from '../../components/ar/ARFallbacks';
import { AR_INTENT_PARAM, clearArIntent } from '../../services/ar/shareUrl';
import { ARToast } from '../../components/ar/ARChrome';
import {
  ARProduct,
  getSampleProduct,
  getFamilyProducts,
  productFromPublishedProject,
  SAMPLE_PRODUCTS,
  ProductKind,
} from '../../services/ar/productCatalog';
import { getProceduralModelUrl } from '../../services/ar/proceduralModels';
import { openSceneViewer } from '../../services/ar/sceneViewer';
import {
  ProductDimensionsCm,
  computeTrueScale,
  metresToDimensions,
  parseDimensions,
} from '../../services/ar/dimensions';
import type { FitResult, SpaceMeasurement } from '../../services/ar/fitCheck';
import { savePlacement, isPlacementSaved } from '../../services/ar/savedPlacements';
import { fetchPublishedProject } from '../../services/publishService';
import { getARCapability, getARCapabilitySync } from '../../services/ar/arCapability';
import '../../styles/ar-experience.css';

type Screen = 'preview' | 'furniture-demo' | 'fit-xr' | 'fit-manual';
type Fallback = { kind: 'unsupported'; reason: UnsupportedReason } | { kind: 'permission' } | null;
/** Product with dims possibly still unknown (published model without stored size). */
type LoadedProduct = Omit<ARProduct, 'dims'> & { dims: ProductDimensionsCm | null };

const isBlobUrl = (u: string | null) => !!u && u.startsWith('blob:');

export const ProductExperiencePage: React.FC = () => {
  const { productId, pubId } = useParams<{ productId?: string; pubId?: string }>();
  const [search] = useSearchParams();
  const navigate = useNavigate();

  // ── Product ────────────────────────────────────────────────────────────────
  const [product, setProduct] = useState<LoadedProduct | null>(() => (productId ? getSampleProduct(productId) : null));
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'not-found'>(() =>
    productId ? (getSampleProduct(productId) ? 'ready' : 'not-found') : 'loading',
  );

  useEffect(() => {
    if (productId) {
      const p = getSampleProduct(productId);
      setProduct(p);
      setLoadState(p ? 'ready' : 'not-found');
      return;
    }
    if (!pubId) {
      setLoadState('not-found');
      return;
    }
    let cancelled = false;
    setLoadState('loading');
    const kindParam = search.get('kind');
    const door = Number(search.get('door'));
    fetchPublishedProject(pubId)
      .then((pub) => {
        if (cancelled) return;
        const p = productFromPublishedProject(pub, {
          kind: kindParam === 'appliance' || kindParam === 'furniture' ? (kindParam as ProductKind) : null,
          dims: parseDimensions(search.get('dims')),
          clearance: door > 0 ? { doorSwingCm: door } : undefined,
        });
        setProduct(p);
        setLoadState(p ? 'ready' : 'not-found');
      })
      .catch(() => !cancelled && setLoadState('not-found'));
    return () => {
      cancelled = true;
    };
  }, [productId, pubId, search]);

  // ── Variant (kept across preview / AR / fit screens) ───────────────────────
  const [variantId, setVariantId] = useState<string | null>(null);
  useEffect(() => {
    if (product && !product.variants.some((v) => v.id === variantId)) setVariantId(product.variants[0]?.id ?? null);
  }, [product, variantId]);
  const variant = product?.variants.find((v) => v.id === variantId) || product?.variants[0] || null;
  const cycleVariant = useCallback(() => {
    if (!product || product.variants.length < 2) return;
    const i = product.variants.findIndex((v) => v.id === variant?.id);
    setVariantId(product.variants[(i + 1) % product.variants.length].id);
  }, [product, variant]);

  // ── Model URL, true scale, measured dims ───────────────────────────────────
  const [proceduralUrl, setProceduralUrl] = useState<string | null>(null);
  const [modelError, setModelError] = useState<string | null>(null);
  useEffect(() => {
    setProceduralUrl(null);
    setModelError(null);
    if (!product?.model.procedural || !product.dims) return;
    let cancelled = false;
    getProceduralModelUrl(product.model.procedural, product.dims)
      .then((u) => !cancelled && setProceduralUrl(u))
      .catch(() => !cancelled && setModelError('This 3D model could not be prepared.'));
    return () => {
      cancelled = true;
    };
  }, [product]);
  const modelUrl = variant?.src || product?.model.src || proceduralUrl;

  const mvRef = useRef<HTMLElement>(null);
  const [modelScale, setModelScale] = useState(1);
  const scaleRef = useRef(1);
  scaleRef.current = modelScale;
  const [measuredDims, setMeasuredDims] = useState<ProductDimensionsCm | null>(null);
  const [modelLoaded, setModelLoaded] = useState(false);
  const [proportionMismatch, setProportionMismatch] = useState(false);
  const [modelKey, setModelKey] = useState(0);
  useEffect(() => {
    setModelScale(1);
    setMeasuredDims(null);
    setProportionMismatch(false);
  }, [product?.id]);

  const dims = product?.dims || measuredDims;
  const fullProduct: ARProduct | null = useMemo(() => (product && dims ? { ...product, dims } : null), [product, dims]);

  const onModelLoad = useCallback(
    (mv: any) => {
      const s = scaleRef.current || 1;
      const d = mv.getDimensions?.();
      if (d && d.x > 0 && d.y > 0 && d.z > 0 && product && !product.model.procedural) {
        const raw = { x: d.x / s, y: d.y / s, z: d.z / s };
        if (!product.dims) {
          // No stored size: the model's own bounds (metres) are the product size.
          setMeasuredDims(metresToDimensions(raw));
        } else if (product.dimsSource === 'spec') {
          const r = computeTrueScale(raw, product.dims);
          setModelScale(r.scale);
          setProportionMismatch(r.proportionMismatch);
        }
      }
      setModelKey((k) => k + 1);
      setModelLoaded(true);
    },
    [product],
  );
  // The bounding box changes after a rescale — recompute measurement anchors.
  useEffect(() => {
    const raf = requestAnimationFrame(() => setModelKey((k) => k + 1));
    return () => cancelAnimationFrame(raf);
  }, [modelScale]);

  // ── Capability, screens, fallbacks ─────────────────────────────────────────
  const [arCap, setArCap] = useState(() => getARCapabilitySync());
  useEffect(() => {
    let cancelled = false;
    getARCapability().then((c) => !cancelled && setArCap(c));
    return () => {
      cancelled = true;
    };
  }, []);

  const [screen, setScreen] = useState<Screen>('preview');
  // Opened from an AR QR code (?ar=1): offer AR as soon as the model is ready.
  const [arIntent, setArIntent] = useState(() => new URLSearchParams(window.location.search).get(AR_INTENT_PARAM) === '1');
  const [fallback, setFallback] = useState<Fallback>(null);
  const [manualReason, setManualReason] = useState<string | null>(null);

  const [toast, setToast] = useState<{ message: string | null; id: number }>({ message: null, id: 0 });
  const showToast = useCallback((message: string) => setToast((t) => ({ message, id: t.id + 1 })), []);

  const [added, setAdded] = useState(false);
  useEffect(() => {
    setAdded(!!product && isPlacementSaved(product.id, variant?.id ?? null));
  }, [product, variant]);

  const furnitureAR = useModelViewerAR(mvRef, !!modelUrl, () => setFallback({ kind: 'unsupported', reason: 'failed' }));

  const xr = useXRFitSession({
    dims,
    doorSwingCm: product?.clearance?.doorSwingCm ?? 0,
    variant,
    modelUrl,
  });

  // A live fit session ended (close button, system back) → back to the product.
  const wasXrActive = useRef(false);
  useEffect(() => {
    if (wasXrActive.current && !xr.active && screen === 'fit-xr') setScreen('preview');
    wasXrActive.current = xr.active;
  }, [xr.active, screen]);

  useEffect(() => {
    if (!xr.error) return;
    setFallback(xr.error.code === 'permission' ? { kind: 'permission' } : { kind: 'unsupported', reason: xr.error.code === 'no-overlay' ? 'no-overlay' : 'no-ar' });
  }, [xr.error]);

  const showLaunchPrompt = arIntent && modelLoaded && !!dims && screen === 'preview' && !fallback && !xr.active;

  // No page scrolling or rubber-banding behind full-screen AR screens.
  const fullScreen = screen !== 'preview' || !!fallback || xr.active || showLaunchPrompt;
  useEffect(() => {
    if (!fullScreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [fullScreen]);

  // ── Actions ────────────────────────────────────────────────────────────────
  const close = useCallback(() => {
    if (window.parent !== window) window.parent.postMessage({ type: 'supermajor:ar-close' }, '*');
    if (window.history.length > 1) navigate(-1);
  }, [navigate]);

  const backToPreview = useCallback(() => {
    setFallback(null);
    xr.setError(null);
    if (xr.active) xr.end();
    setScreen('preview');
  }, [xr]);

  const viewInRoom = () => {
    const mv = mvRef.current as any;
    // WebXR / Scene Viewer need https; iOS Quick Look also works over plain http.
    if (!window.isSecureContext && arCap.platform !== 'ios') {
      setFallback({ kind: 'unsupported', reason: 'needs-https' });
      return;
    }
    if (!mv?.canActivateAR) {
      setFallback({ kind: 'unsupported', reason: 'no-ar' });
      return;
    }
    // Android without in-page AR goes to Google Scene Viewer; heavy models use the
    // lighter AR copy made at publish time (the full file can crash the Google app).
    const arSrc = variant?.src ? variant.arSrc : product?.model.arSrc;
    if (arSrc && arCap.platform === 'android' && !arCap.webxrArSupported) {
      openSceneViewer(arSrc, { title: product?.name, wall: product?.placement === 'wall', fixedScale: true });
      return;
    }
    try {
      // model-viewer picks WebXR → Scene Viewer → Quick Look, all at true size (ar-scale="fixed").
      const p = mv.activateAR();
      p?.catch?.(() => setFallback({ kind: 'unsupported', reason: 'failed' }));
    } catch {
      setFallback({ kind: 'unsupported', reason: 'failed' });
    }
  };

  const openManualFit = (reason: string | null) => {
    setFallback(null);
    xr.setError(null);
    setManualReason(reason);
    setScreen('fit-manual');
  };

  const checkFit = () => {
    if (window.isSecureContext && arCap.webxrArSupported) {
      setFallback(null);
      setScreen('fit-xr');
      xr.start(); // synchronous — the WebXR session request needs this tap
    } else {
      openManualFit(
        arCap.webxrArSupported === null
          ? null
          : 'Live measuring needs Chrome on an ARCore-supported Android phone, so enter the size of the space instead.',
      );
    }
  };

  const add = useCallback(
    (fit?: { result: FitResult; measurement: SpaceMeasurement } | null) => {
      if (!product) return;
      const mode =
        screen === 'furniture-demo' ? 'demo' : screen === 'fit-manual' ? (fit?.measurement.source === 'demo' ? 'demo' : 'manual') : 'webxr';
      savePlacement({
        productId: product.id,
        productName: product.name,
        variantId: variant?.id ?? null,
        variantLabel: variant?.label ?? null,
        mode,
        fit: fit ? { status: fit.result.status, measurement: fit.measurement } : undefined,
      });
      setAdded(true);
      showToast(`Added to your room list · ${variant?.label || product.name}`);
    },
    [product, variant, screen, showToast],
  );

  const switchProduct = useCallback(
    (p: ARProduct) => {
      if (p.isSample) navigate(`/try/${p.id}`, { replace: true });
      else setProduct(p);
      showToast(`Showing the ${p.name}`);
    },
    [navigate, showToast],
  );

  // ── Render ─────────────────────────────────────────────────────────────────
  if (loadState === 'loading') {
    return (
      <main className="arx arx-preview">
        <div className="arx-preview__col" style={{ alignItems: 'center', justifyContent: 'center', gap: 12 }} role="status">
          <span className="arx-spinner" aria-hidden="true" />
          <span className="arx-meta">Loading product</span>
        </div>
      </main>
    );
  }

  if (loadState === 'not-found' || !product) {
    return (
      <main className="arx arx-preview">
        <div className="arx-preview__col" style={{ justifyContent: 'center', gap: 14 }}>
          <h1 className="arx-title">This product isn't available</h1>
          <p className="arx-meta">It may not be published yet. You can try one of the demo products:</p>
          {SAMPLE_PRODUCTS.filter((p) => p.id !== 'coldline-compact-fridge').map((p) => (
            <button key={p.id} type="button" className="arx-cta" onClick={() => navigate(`/try/${p.id}`)}>
              {p.name}
            </button>
          ))}
        </div>
      </main>
    );
  }

  const isFurniture = product.kind === 'furniture';
  const family = fullProduct ? getFamilyProducts(fullProduct) : [];
  const note =
    proportionMismatch
      ? "The 3D model's proportions differ slightly from the product sheet; measurements use the sheet."
      : product.dimsSource === 'model' && !product.isSample
        ? 'Size is taken from the 3D model.'
        : null;

  const fitCommon = fullProduct && {
    product: fullProduct,
    variant,
    family,
    added,
    toast,
    onCycleVariant: cycleVariant,
    onAdd: add,
    onSwitchProduct: switchProduct,
    onDone: backToPreview,
  };

  return (
    <div className="arx">
      <ProductPreview
        product={fullProduct || (product as ARProduct)}
        dims={dims}
        variant={variant}
        modelUrl={modelUrl}
        modelError={modelError}
        mvRef={mvRef}
        modelScale={modelScale}
        arModes={isFurniture ? (isBlobUrl(modelUrl) ? 'webxr quick-look' : 'webxr scene-viewer quick-look') : null}
        onVariantChange={setVariantId}
        onClose={close}
        onModelLoad={onModelLoad}
        note={note}
        covered={fullScreen}
        primary={
          isFurniture
            ? { label: 'View in your room', icon: Armchair, onClick: viewInRoom }
            : { label: 'Check the fit', icon: Ruler, onClick: checkFit }
        }
      >
        {isFurniture && fullProduct && (
          <FurnitureXROverlay
            product={fullProduct}
            dims={fullProduct.dims}
            variant={variant}
            mvRef={mvRef}
            modelKey={modelKey}
            ar={furnitureAR}
            added={added}
            toast={toast}
            onCycleVariant={cycleVariant}
            onAdd={() => add(null)}
          />
        )}
      </ProductPreview>

      {screen === 'preview' && !fallback && <ARToast message={toast.message} id={toast.id} icon={Check} />}

      {showLaunchPrompt && (
        <ARLaunchPrompt
          title={isFurniture ? `See the ${product.name} in your room` : `Check the ${product.name} fits`}
          label={isFurniture ? 'View in your room' : 'Check the fit'}
          badge={product.isSample ? 'Demo' : null}
          onLaunch={() => {
            setArIntent(false);
            clearArIntent();
            // Still inside the tap, so the browser allows the AR session to start.
            if (isFurniture) viewInRoom();
            else checkFit();
          }}
          onDismiss={() => {
            setArIntent(false);
            clearArIntent();
          }}
        />
      )}

      {/* DOM-overlay root for the appliance WebXR session; must exist before the tap. */}
      <div ref={xr.rootRef} className="arx arx-xr-root" hidden={!xr.active}>
        {xr.active && fitCommon && <ApplianceXROverlay {...fitCommon} xr={xr} onClose={backToPreview} />}
      </div>

      {screen === 'furniture-demo' && fullProduct && modelUrl && (
        <FurnitureDemoView
          product={fullProduct}
          dims={fullProduct.dims}
          variant={variant}
          modelUrl={modelUrl}
          modelScale={modelScale}
          added={added}
          toast={toast}
          onClose={backToPreview}
          onCycleVariant={cycleVariant}
          onAdd={() => add(null)}
        />
      )}

      {screen === 'fit-manual' && fitCommon && <ApplianceManualFit {...fitCommon} reason={manualReason} onClose={backToPreview} />}

      {fallback?.kind === 'permission' && (
        <ARPermissionFallback
          onClose={backToPreview}
          onRetry={checkFit}
          alternative={{ label: 'Enter measurements instead', onClick: () => openManualFit(null) }}
          badge={product.isSample ? 'Demo' : null}
        />
      )}
      {fallback?.kind === 'unsupported' && (
        <ARUnsupportedDeviceFallback
          reason={fallback.reason}
          onClose={backToPreview}
          badge={product.isSample ? 'Demo' : null}
          primary={
            isFurniture
              ? {
                  label: 'Try the camera demo',
                  onClick: () => {
                    setFallback(null);
                    setScreen('furniture-demo');
                  },
                }
              : { label: 'Enter measurements', onClick: () => openManualFit(null) }
          }
          secondary={{ label: 'Back to product', onClick: backToPreview }}
        />
      )}
    </div>
  );
};
