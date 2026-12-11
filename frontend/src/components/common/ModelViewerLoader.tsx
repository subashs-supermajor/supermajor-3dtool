import React from 'react';
import { BoxIcon, ChevronLeftIcon } from '../icons';

export type ModelLoadingStage =
  | 'loading_project'
  | 'loading_model'
  | 'preparing_scene'
  | 'ready'
  | 'error';

interface ModelViewerLoaderProps {
  loadingStage: ModelLoadingStage;
  progress?: number;
  modelName?: string;
  error?: string | null;
  onRetry?: () => void;
  isVariant?: boolean;
  isArMode?: boolean;
  onBackTo3D?: () => void;
  /**
   * 'product': the published product page's quiet style (published-product.css).
   * 'editor': the same quiet layout for the editor's 3D area (global.css, .mvl).
   */
  appearance?: 'card' | 'product' | 'editor';
  /** Optional status line shown under the title, e.g. "Slow connection — still loading…". */
  note?: string | null;
}

export const ModelViewerLoader: React.FC<ModelViewerLoaderProps> = ({
  loadingStage,
  progress = 0,
  modelName,
  error,
  onRetry,
  isVariant = false,
  isArMode = false,
  onBackTo3D,
  appearance = 'card',
  note,
}) => {
  if (loadingStage === 'ready') return null;

  const isError = loadingStage === 'error' || Boolean(error);
  const title = isError
    ? 'Unable to Load 3D Model'
    : isVariant
    ? 'Switching Model Variant…'
    : isArMode
    ? 'Setting up AR…'
    : loadingStage === 'preparing_scene'
    ? 'Preparing 3D View…'
    : 'Loading…';

  const subtitle = isError
    ? error || 'The 3D model asset could not be loaded. Please check your connection and try again.'
    : modelName === undefined
    ? 'High-fidelity 3D Asset'
    : modelName;

  if (appearance === 'product' || appearance === 'editor') {
    const pct = Math.min(100, Math.round(progress));
    const b = appearance === 'product' ? 'pubp-loading' : 'mvl';
    const subText = note && !isError ? note : subtitle;
    return (
      <div id="model-viewer-loader-overlay" className={`${b} ${b}--stage`} role={isError ? 'alert' : 'status'} aria-live="polite">
        {!isError && <span className={`${b}__spinner`} aria-hidden="true" />}
        <p className={`${b}__title`}>{title}</p>
        {subText && <p className={`${b}__text`}>{subText}</p>}
        {!isError && (
          <span className={`${b}__bar`} aria-hidden="true">
            <span style={progress > 0 ? { width: `${Math.max(pct, 8)}%`, animation: 'none', left: 0 } : undefined} />
          </span>
        )}
        {/* Counts all the way to 100% (shown while the scene is being prepared). */}
        {!isError && progress > 0 && <p className={`${b}__pct`}>{pct}%</p>}
        {isError && onRetry && (
          <button
            type="button"
            className={appearance === 'product' ? 'pubp-sheet__btn pubp-sheet__btn--primary pubp-loading__retry' : 'mvl__retry'}
            onClick={onRetry}
          >
            Try again
          </button>
        )}
        {isArMode && onBackTo3D && (
          <button type="button" className={`${b}__link`} onClick={onBackTo3D}>
            <ChevronLeftIcon size={14} />
            <span>Switch to 3D Viewer</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      id="model-viewer-loader-overlay"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 50,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.98) 0%, rgba(246,245,241,0.95) 100%)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        padding: '24px',
        animation: 'fadeIn 0.2s ease',
        pointerEvents: 'auto',
      }}
    >
      <div
        style={{
          maxWidth: '380px',
          width: '100%',
          background: '#ffffff',
          borderRadius: '24px',
          padding: '36px 28px',
          textAlign: 'center',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.08), 0 1px 3px rgba(0, 0, 0, 0.04)',
          border: '1px solid rgba(0, 0, 0, 0.07)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          position: 'relative',
        }}
      >
        {/* Icon / Spinning Indicator */}
        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '20px',
            background: isError
              ? 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)'
              : 'linear-gradient(135deg, #fef0ea 0%, #fde4d8 100%)',
            color: isError ? '#ef4444' : 'var(--orange, #e55b2a)',
            display: 'grid',
            placeItems: 'center',
            marginBottom: '20px',
            position: 'relative',
            boxShadow: isError
              ? '0 4px 16px rgba(239, 68, 68, 0.15)'
              : '0 4px 16px rgba(229, 91, 42, 0.18)',
          }}
        >
          {!isError && (
            <div
              style={{
                position: 'absolute',
                inset: '-4px',
                borderRadius: '24px',
                border: '2.5px solid rgba(229, 91, 42, 0.2)',
                borderTopColor: 'var(--orange, #e55b2a)',
                animation: 'spin 0.85s linear infinite',
              }}
            />
          )}
          <BoxIcon size={30} />
        </div>

        {/* Title */}
        <h3
          style={{
            fontSize: '18px',
            fontWeight: 600,
            margin: '0 0 6px 0',
            color: isError ? '#b91c1c' : '#1c1b18',
            letterSpacing: '-0.01em',
          }}
        >
          {title}
        </h3>

        {/* Subtitle / Model info */}
        <p
          style={{
            fontSize: '13px',
            color: 'var(--ink-2, #6b6860)',
            margin: '0 0 20px 0',
            lineHeight: 1.45,
            maxWidth: '300px',
          }}
        >
          {subtitle}
        </p>

        {/* Progress Bar (when downloading or preparing) */}
        {!isError && (
          <div style={{ width: '100%', marginBottom: '14px' }}>
            <div
              style={{
                width: '100%',
                height: '6px',
                background: 'rgba(0, 0, 0, 0.06)',
                borderRadius: '999px',
                overflow: 'hidden',
                position: 'relative',
              }}
            >
              {progress > 0 ? (
                <div
                  style={{
                    height: '100%',
                    width: `${Math.min(100, Math.max(progress, 12))}%`,
                    background: 'linear-gradient(90deg, #e55b2a, #ff7a45)',
                    borderRadius: '999px',
                    transition: 'width 0.22s ease-out',
                  }}
                />
              ) : (
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    width: '45%',
                    background: 'linear-gradient(90deg, #e55b2a, #ff7a45)',
                    borderRadius: '999px',
                    animation: 'loaderShimmer 1.3s ease-in-out infinite',
                  }}
                />
              )}
            </div>

            <div
              style={{
                marginTop: '10px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '11.5px',
                fontWeight: 500,
                color: 'var(--ink-2, #8b8880)',
              }}
            >
              <span>
                {progress > 0 && progress < 100
                  ? `Downloading 3D asset…`
                  : loadingStage === 'preparing_scene'
                  ? 'Configuring materials & scene…'
                  : isVariant
                  ? 'Rendering variant…'
                  : 'Preparing 3D view…'}
              </span>
              {progress > 0 && (
                <span style={{ fontWeight: 600, color: '#e55b2a' }}>{Math.min(100, Math.round(progress))}%</span>
              )}
            </div>
          </div>
        )}

        {/* Error Retry Action */}
        {isError && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            style={{
              marginTop: '8px',
              padding: '10px 24px',
              borderRadius: '12px',
              background: 'var(--orange, #e55b2a)',
              color: '#ffffff',
              border: 'none',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(229, 91, 42, 0.3)',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease',
            }}
          >
            Retry Loading
          </button>
        )}

        {/* Back to 3D Viewer option in AR mode */}
        {isArMode && onBackTo3D && (
          <button
            type="button"
            onClick={onBackTo3D}
            style={{
              marginTop: '16px',
              background: 'transparent',
              border: 'none',
              color: 'var(--ink-2, #6b6860)',
              fontSize: '12.5px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              cursor: 'pointer',
              padding: '6px 12px',
              borderRadius: '8px',
            }}
          >
            <ChevronLeftIcon size={14} />
            <span>Switch to 3D Viewer</span>
          </button>
        )}
      </div>

      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes loaderShimmer {
          0% { left: -45%; width: 45%; }
          50% { left: 35%; width: 55%; }
          100% { left: 100%; width: 35%; }
        }
      `}</style>
    </div>
  );
};
