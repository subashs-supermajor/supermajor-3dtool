import React from 'react';
import { EnvPreset } from '../../types';
import { CheckCircleIcon } from '../icons';

interface EnvSphereGridProps {
  envs: EnvPreset[];
  activeId: string;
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
export const EnvSphereGrid: React.FC<EnvSphereGridProps> = ({ envs, activeId, onSelect }) => {
  if (envs.length === 0) {
    return <div className="envsphere-empty">No environments in this category.</div>;
  }

  return (
    <div className="envsphere-grid">
      {envs.map((e) => {
        const isOn = e.id === activeId;
        return (
          <button
            key={e.id}
            type="button"
            className={`envsphere ${isOn ? 'on' : ''}`}
            aria-pressed={isOn}
            aria-label={e.n}
            title={e.credit ? `${e.n} — ${e.credit}` : e.n}
            onClick={() => onSelect(e.id)}
          >
            <span className="ball-wrap">
              <span
                className="ball"
                style={
                  e.thumb
                    ? { backgroundImage: `url("${e.thumb}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
                    : { background: e.b }
                }
              />
              {isOn && (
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
