import React from 'react';
import { EnvPreset } from '../../types';
import { CheckCircleIcon } from '../icons';

interface EnvSphereGridProps {
  envs: EnvPreset[];
  activeId: string;
  loadingId?: string | null;
  onSelect: (id: string) => void;
}

/**
 * Renders environment presets as glossy preview spheres (rather than flat
 * swatches) so the Environment library reads like a real HDRI picker. Each
 * preset's existing radial-gradient (`b`) already approximates a lit sphere
 * highlight, so it's reused as-is here — only the shape and finishing
 * touches (rim shading, selected ring + checkmark) are new. No caption is
 * shown under each sphere — the name is still available as a hover tooltip
 * and to screen readers via `aria-label`.
 */
export const EnvSphereGrid: React.FC<EnvSphereGridProps> = ({ envs, activeId, loadingId, onSelect }) => {
  if (envs.length === 0) {
    return <div className="envsphere-empty">No environments in this category.</div>;
  }

  return (
    <div className="envsphere-grid">
      {envs.map((e) => {
        const isOn = e.id === activeId;
        const isLoading = e.id === loadingId;
        return (
          <button
            key={e.id}
            type="button"
            className={`envsphere ${isOn ? 'on' : ''} ${isLoading ? 'loading' : ''}`}
            aria-pressed={isOn}
            aria-busy={isLoading}
            aria-label={e.n}
            title={e.credit ? `${e.n} — ${e.credit}` : e.n}
            onClick={() => onSelect(e.id)}
          >
            <span className="ball-wrap">
              {/* Photo thumbnails load only when scrolled into view; if one
                  fails, the preset's gradient underneath stays visible. */}
              {e.thumb && (
                <img
                  className="ball-img"
                  src={e.thumb}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  style={{ background: e.b }}
                  onError={(ev) => {
                    (ev.currentTarget as HTMLImageElement).style.visibility = 'hidden';
                  }}
                />
              )}
              <span className="ball" style={e.thumb ? { background: 'transparent' } : { background: e.b }} />
              {isLoading && (
                <svg className="env-progress-ring" viewBox="0 0 80 80" aria-hidden="true">
                  <circle className="env-progress-track" cx="40" cy="40" r="38" />
                  <circle className="env-progress-fill" cx="40" cy="40" r="38" />
                </svg>
              )}
              {isOn && !isLoading && (
                <span className="check">
                  <CheckCircleIcon size={13} />
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
};
