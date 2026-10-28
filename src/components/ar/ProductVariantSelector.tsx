import React, { useRef } from 'react';
import type { ProductVariant } from '../../services/ar/productCatalog';

interface ProductVariantSelectorProps {
  variants: ProductVariant[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** Colour/finish swatches with the selected name above (radio-group semantics, arrow keys move). */
export const ProductVariantSelector: React.FC<ProductVariantSelectorProps> = ({ variants, selectedId, onSelect }) => {
  const rowRef = useRef<HTMLDivElement>(null);
  if (variants.length === 0) return null;
  const selected = variants.find((v) => v.id === selectedId) || variants[0];

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = variants.findIndex((v) => v.id === selected.id);
    const next = variants[(i + step + variants.length) % variants.length];
    onSelect(next.id);
    rowRef.current?.querySelector<HTMLButtonElement>(`[data-variant="${CSS.escape(next.id)}"]`)?.focus();
  };

  return (
    <div className="arx-variants">
      <span className="arx-variants__label" id="arx-variant-label">
        {selected.label}
      </span>
      <div className="arx-variants__row" role="radiogroup" aria-labelledby="arx-variant-label" ref={rowRef} onKeyDown={onKeyDown}>
        {variants.map((v) => {
          const checked = v.id === selected.id;
          return (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={v.label}
              title={v.label}
              tabIndex={checked ? 0 : -1}
              data-variant={v.id}
              className="arx-swatch"
              onClick={() => onSelect(v.id)}
            >
              <span className="arx-swatch__fill" style={{ background: v.hex }} />
            </button>
          );
        })}
      </div>
    </div>
  );
};
