import React from 'react';
import { BoxIcon, ArBoxIcon } from '../icons';
import type { ARMode } from '../../services/ar/arCapability';

interface ARModeToggleProps {
  /**
   * Which segment is shown as active/highlighted. `'3d'` highlights the 3D
   * segment; any AR value (`'webxr' | 'scene-viewer' | 'quick-look'`) highlights
   * the AR segment. Purely visual — whether a tap does anything is decided by
   * the handler the parent passes (pass a no-op for a dead segment).
   */
  mode: ARMode;
  /** Tapped the "3D" segment. */
  on3D: () => void;
  /** Tapped the "AR" segment. */
  onAR: () => void;
  className?: string;
}

/**
 * Segmented 3D / AR pill toggle, styled with this project's tokens (paper pill,
 * clay-orange accent on the active segment, the app's own line icons). Used on
 * the 3D viewer, the AR landing screen, and — via model-viewer's
 * `exit-webxr-ar-button` slot — inside a WebXR AR session. It is never injected
 * into Scene Viewer or Quick Look (those are separate OS surfaces).
 */
export const ARModeToggle: React.FC<ARModeToggleProps> = ({ mode, on3D, onAR, className }) => {
  const arActive = mode !== '3d';
  return (
    <div className={`mode-toggle${className ? ` ${className}` : ''}`} role="group" aria-label="View mode">
      <button
        type="button"
        className={`mode-toggle-seg ${arActive ? 'off' : 'on'}`}
        aria-pressed={!arActive}
        onClick={(e) => {
          // Stop the tap bubbling to model-viewer's WebXR overlay container,
          // which would otherwise also fire its default "exit AR" handler.
          e.stopPropagation();
          on3D();
        }}
        title="3D Viewer"
      >
        <BoxIcon size={18} strokeWidth={1.9} />
        <span>3D</span>
      </button>
      <button
        type="button"
        className={`mode-toggle-seg ${arActive ? 'on' : 'off'}`}
        aria-pressed={arActive}
        onClick={(e) => {
          e.stopPropagation();
          onAR();
        }}
        title={arActive ? 'Currently in AR' : 'View in AR'}
      >
        <ArBoxIcon size={18} strokeWidth={1.9} />
        <span>AR</span>
      </button>
    </div>
  );
};

/** @deprecated Use `ARModeToggle`. Kept as an alias during the rename. */
export const ModeToggle = ARModeToggle;
