/**
 * Light product page: details, interactive 3D model, finishes and the primary
 * AR call to action. The <model-viewer> here is also the element that enters
 * WebXR for furniture, so the AR overlay is passed in as `children` and ends
 * up in model-viewer's DOM-overlay slot.
 */
import React, { useEffect, useMemo, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { CloseButton, ARPoweredBy, ICON } from './ARChrome';
import { ProductVariantSelector } from './ProductVariantSelector';
import type { ARProduct, ProductVariant } from '../../services/ar/productCatalog';
import { ProductDimensionsCm, formatDimensions } from '../../services/ar/dimensions';
import { applyVariantColor } from '../../utils/materialApply';
import { SHARED_ORBIT_CONFIG } from '../../constants/orbitConfig';

interface ProductPreviewProps {
  product: ARProduct;
  /** Null while dimensions are still being read from the model. */
  dims: ProductDimensionsCm | null;
  variant: ProductVariant | null;
  modelUrl: string | null;
  modelError?: string | null;
  mvRef: React.RefObject<HTMLElement>;
  /** Uniform scale that brings the model to its true size (1 for well-authored models). */
  modelScale: number;
  /** model-viewer ar-modes, or null to disable model-viewer AR on this element. */
  arModes: string | null;
  onVariantChange: (id: string) => void;
  onClose: () => void;
  onModelLoad?: (mv: any) => void;
  primary: { label: string; icon: LucideIcon; onClick: () => void; disabled?: boolean };
  /** Small line under the CTA, e.g. why AR is limited on this device. */
  note?: string | null;
  /** A full-screen AR screen is covering the page: take it out of focus and the a11y tree. */
  covered?: boolean;
  children?: React.ReactNode;
}

export const ProductPreview: React.FC<ProductPreviewProps> = ({
  product,
  dims,
  variant,
  modelUrl,
  modelError,
  mvRef,
  modelScale,
  arModes,
  onVariantChange,
  onClose,
  onModelLoad,
  primary,
  note,
  covered,
  children,
}) => {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loaded = !!modelUrl && loadedSrc === modelUrl;
  const coarsePointer = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches, []);

  useEffect(() => {
    const mv = mvRef.current as any;
    if (!mv) return;
    const onLoad = () => {
      setLoadError(null);
      setLoadedSrc(mv.src);
      onModelLoad?.(mv);
    };
    const onError = () => setLoadError('This 3D model could not be loaded.');
    mv.addEventListener('load', onLoad);
    mv.addEventListener('error', onError);
    return () => {
      mv.removeEventListener('load', onLoad);
      mv.removeEventListener('error', onError);
    };
    // The element only mounts once a model URL exists.
  }, [mvRef, onModelLoad, !!modelUrl]);

  // Tint the model for colour variants; model-swap variants change `modelUrl` instead.
  useEffect(() => {
    const mv = mvRef.current as any;
    if (loaded && mv && variant && !variant.src) applyVariantColor(mv, variant.hex, variant.materialName);
  }, [loaded, variant, mvRef]);

  const error = modelError || loadError;
  const PrimaryIcon = primary.icon;

  return (
    <main className="arx-preview" aria-hidden={covered || undefined} {...(covered ? { inert: '' } : {})}>
      <div className="arx-preview__col">
        <CloseButton tone="light" onClick={onClose} label="Close" className="arx-preview__close" />

        <header className="arx-preview__head">
          <p className="arx-eyebrow">{product.category}</p>
          <h1 className="arx-title">{product.name}</h1>
          <p className="arx-meta">
            {[product.isSample ? 'Demo' : null, dims ? formatDimensions(dims) : 'Measuring size…'].filter(Boolean).join(' · ')}
          </p>
        </header>

        <section className="arx-preview__stage" aria-label={`3D view of ${product.name}`}>
          <div className="arx-preview__ground" aria-hidden="true" />
          {modelUrl && (
            <model-viewer
              ref={mvRef}
              src={modelUrl}
              alt={`${product.name}${variant ? `, ${variant.label}` : ''}`}
              loading="eager"
              camera-controls
              disable-pan
              touch-action="none"
              interaction-prompt="none"
              orbit-sensitivity={SHARED_ORBIT_CONFIG.orbitSensitivity.toString()}
              interpolation-decay={SHARED_ORBIT_CONFIG.interpolationDecay.toString()}
              camera-orbit="32deg 76deg auto"
              min-camera-orbit="auto 25deg auto"
              max-camera-orbit="auto 92deg auto"
              shadow-intensity="1"
              shadow-softness="0.9"
              environment-image="neutral"
              tone-mapping="neutral"
              exposure="1"
              scale={`${modelScale} ${modelScale} ${modelScale}`}
              {...(arModes ? { ar: true, 'ar-modes': arModes, 'ar-scale': 'fixed', 'ar-placement': product.placement } : {})}
              style={{ opacity: loaded ? 1 : 0, transition: 'opacity 0.3s ease' }}
            >
              {/* Suppress model-viewer's default AR button; our CTA launches AR. */}
              <button slot="ar-button" hidden aria-hidden="true" tabIndex={-1} />
              {/* Our own loading state replaces model-viewer's grey progress bar. */}
              <div slot="progress-bar" hidden />

              {children}
            </model-viewer>
          )}
          {(!loaded || error) && (
            <div className="arx-preview__status" role="status">
              {error ? (
                <span>{error}</span>
              ) : (
                <>
                  <span className="arx-spinner" aria-hidden="true" />
                  <span>Loading</span>
                </>
              )}
            </div>
          )}
        </section>

        <p className="arx-hint">{coarsePointer ? 'Drag to turn. Pinch to zoom.' : 'Drag to turn. Scroll to zoom.'}</p>

        <ProductVariantSelector variants={product.variants} selectedId={variant?.id ?? null} onSelect={onVariantChange} />

        {note && <p className="arx-note">{note}</p>}

        <button type="button" className="arx-cta" onClick={primary.onClick} disabled={primary.disabled || !loaded || !dims}>
          <PrimaryIcon {...ICON} aria-hidden="true" />
          {primary.label}
        </button>
        <ARPoweredBy tone="light" />
      </div>
    </main>
  );
};
