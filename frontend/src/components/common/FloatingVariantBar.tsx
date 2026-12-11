import React from 'react';

/**
 * Shape already produced by PublishedModelPage's `availableOptions` memo.
 * Kept here (rather than re-exported from the page) so this component has
 * no dependency on PublishedModelPage internals — it only needs this data
 * shape and a handful of callbacks/labels.
 */
export interface VariantOption {
  id: string;
  label: string;
  hex?: string;
  customImage?: string;
  thumbnail?: string;
  image?: string;
  src?: string;
  isColorSwatch?: boolean;
}

export interface FloatingVariantBarAction {
  /** Visible button text, e.g. "View in AR" or "3D". */
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  /** Screen-reader label; falls back to `label` when omitted. */
  ariaLabel?: string;
  background: string;
  color?: string;
  boxShadow?: string;
}

export interface FloatingVariantBarProps {
  id?: string;
  className?: string;
  variants: VariantOption[];
  activeVariantId: string;
  onSelectVariant: (id: string) => void;
  /**
   * When true, clicking a color-swatch variant also imperatively re-tints the
   * live <model-viewer> immediately (`applyVariantColor`), instead of waiting
   * for the surrounding page's own effect to pick up the state change on its
   * next render. Used by the AR-facing bars so an in-session color change
   * feels instant; the ordinary 3D-viewer bar leaves this to its own effect.
   */
  onColorSwatchSelect?: (variant: VariantOption) => void;
  /** Swatches only render once there are at least this many options. */
  minVariantsToShowSwatches?: number;
  /** Trailing action button (e.g. "View in AR" / "3D"). Omit for a swatches-only pill. */
  action?: FloatingVariantBarAction;
  bottom?: string;
  zIndex?: number;
  animateIn?: boolean;
}

export function FloatingVariantBar({
  id,
  className = 'floating-variant-bar',
  variants,
  activeVariantId,
  onSelectVariant,
  onColorSwatchSelect,
  minVariantsToShowSwatches = 1,
  action,
  bottom = 'max(20px, calc(env(safe-area-inset-bottom, 0px) + 16px))',
  zIndex = 25,
  animateIn = false,
}: FloatingVariantBarProps) {
  const showSwatches = variants && variants.length >= minVariantsToShowSwatches;

  return (
    <div
      id={id}
      className={className}
      style={{
        position: 'absolute',
        bottom,
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        alignItems: 'center',
        background: 'rgba(255, 255, 255, 0.96)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        padding: action ? '5px 8px 5px 12px' : '5px 10px',
        minHeight: '48px',
        borderRadius: '9999px',
        boxShadow: '0 8px 28px rgba(0, 0, 0, 0.14), 0 2px 6px rgba(0, 0, 0, 0.05)',
        border: '1px solid rgba(0, 0, 0, 0.08)',
        zIndex,
        gap: '8px',
        maxWidth: 'min(480px, calc(100vw - 32px))',
        boxSizing: 'border-box',
        whiteSpace: 'nowrap',
        pointerEvents: 'auto',
        ...(animateIn ? { animation: 'fadeIn 0.25s ease' } : {}),
      }}
    >
      {showSwatches && (
        <div
          className="floating-variant-bar-scroll"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            overflowX: 'auto',
            overflowY: 'hidden',
            flex: '1 1 auto',
            minWidth: 0,
            scrollbarWidth: 'none',
            WebkitOverflowScrolling: 'touch',
            padding: '3px 2px',
          }}
        >
          {variants.map((v) => {
            const isSelected = activeVariantId === v.id || (activeVariantId === '' && v.id === variants[0]?.id);
            const vImg = v.customImage || v.thumbnail || v.image;
            return (
              <button
                key={v.id}
                type="button"
                className="floating-variant-btn"
                aria-label={v.label || 'Variant'}
                aria-pressed={isSelected}
                title={v.label}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: vImg
                    ? `#ffffff url("${vImg}") center/contain no-repeat`
                    : (v.hex || '#1c1b18'),
                  backgroundColor: '#ffffff',
                  border: isSelected ? 'none' : '1px solid rgba(0, 0, 0, 0.12)',
                  cursor: 'pointer',
                  boxShadow: isSelected
                    ? '0 0 0 2px #ffffff, 0 0 0 3.5px var(--orange, #e55b2a), 0 2px 8px rgba(229, 91, 42, 0.35)'
                    : '0 1px 4px rgba(0, 0, 0, 0.12)',
                  margin: isSelected ? '0 3px' : '0 2px',
                  transition: 'all 0.15s ease',
                  padding: 0,
                  flexShrink: 0,
                  overflow: 'hidden',
                }}
                onClick={() => {
                  onSelectVariant(v.id);
                  if (v.isColorSwatch) {
                    onColorSwatchSelect?.(v);
                  }
                }}
              />
            );
          })}
        </div>
      )}

      {showSwatches && action && (
        <span
          className="floating-variant-divider"
          style={{
            width: '1px',
            height: '20px',
            background: 'rgba(0, 0, 0, 0.14)',
            margin: '0 3px',
            flexShrink: 0,
          }}
        />
      )}

      {action && (
        <button
          type="button"
          className="floating-variant-action-btn"
          aria-label={action.ariaLabel || action.label}
          onClick={action.onClick}
          style={{
            background: action.background,
            color: action.color || '#ffffff',
            border: 'none',
            borderRadius: '9999px',
            padding: '7px 14px',
            fontSize: '12.5px',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            whiteSpace: 'nowrap',
            flexShrink: 0,
            boxShadow: action.boxShadow || '0 4px 14px rgba(229, 91, 42, 0.35)',
            transition: 'all 0.15s ease',
          }}
        >
          <span style={{ display: 'inline-flex', flexShrink: 0 }}>{action.icon}</span>
          <span style={{ whiteSpace: 'nowrap' }}>{action.label}</span>
        </button>
      )}
    </div>
  );
}
