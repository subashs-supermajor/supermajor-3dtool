import React, { useState } from 'react';
import { useViewportSize } from './useViewportSize';
import { ScreenshotIcon } from '../../icons';
import {
  SNAP_FORMATS,
  SNAP_RATIOS,
  SNAP_SIZES,
  snapSize,
  type SnapFormat,
  type SnapRatio,
  type SnapSize,
} from '../../../utils/exportSizes';

export type ScreenshotFormat = SnapFormat;

interface ScreenshotInspectorProps {
  format: ScreenshotFormat;
  onFormatChange: (format: ScreenshotFormat) => void;
  transparent: boolean;
  onTransparentChange: (transparent: boolean) => void;
  isCapturing: boolean;
  capturingPresetName: string | null;
  onCapture: (size: SnapSize, ratio: SnapRatio) => void;
  ratio: SnapRatio;
  onRatioChange: (ratio: SnapRatio) => void;
}

/**
 * Right-panel Snap controls: format, size and ratio, then Save. The GPU
 * capture itself happens inside Stage, triggered via `onCapture`.
 */
export const ScreenshotInspector: React.FC<ScreenshotInspectorProps> = ({
  format,
  onFormatChange,
  transparent,
  onTransparentChange,
  isCapturing,
  capturingPresetName,
  onCapture,
  ratio,
  onRatioChange,
}) => {
  const [size, setSize] = useState<SnapSize>('2x');
  const vp = useViewportSize();
  const out = snapSize(size, ratio, vp.w, vp.h);
  const noAlpha = format === 'jpg';
  const fmtLabel = format === 'jpg' ? 'JPG' : format.toUpperCase();

  return (
    <div>
      <div className="rp-h">
        <div className="ic">
          <ScreenshotIcon size={14} />
        </div>
        <div>
          <h3>Snap</h3>
          <div className="t">Save an image of the view</div>
        </div>
      </div>

      <div className="rp-b">
        <div className="grp">
          <label className="xp-field">
            <span>Format</span>
            <select value={format} disabled={isCapturing} onChange={(e) => onFormatChange(e.target.value as SnapFormat)}>
              {SNAP_FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>

          <label className="xp-field">
            <span>Size</span>
            <select value={size} disabled={isCapturing} onChange={(e) => setSize(e.target.value as SnapSize)}>
              {SNAP_SIZES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>

          <label className="xp-field">
            <span>Ratio</span>
            <select value={ratio} disabled={isCapturing} onChange={(e) => onRatioChange(e.target.value as SnapRatio)}>
              {SNAP_RATIOS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grp">
          <div className="xp-toggle">
            <div>
              <div className="lbl">Transparent background</div>
              <div className="hint">{noAlpha ? 'Not available for JPG' : 'Only the model, no backdrop'}</div>
            </div>
            <button
              type="button"
              className={`tg ${transparent && !noAlpha ? 'on' : ''}`}
              role="switch"
              aria-checked={transparent && !noAlpha}
              aria-label="Transparent background"
              disabled={noAlpha || isCapturing}
              style={noAlpha ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}
              onClick={() => onTransparentChange(!transparent)}
            />
          </div>
        </div>

        <div className="xp-foot">
          <div className="xp-sum">
            <span>
              {out.width} × {out.height}
            </span>
            <span>{fmtLabel}</span>
          </div>
          <button type="button" className="xp-cta" disabled={isCapturing} onClick={() => onCapture(size, ratio)}>
            {isCapturing ? (
              <>
                <span className="xp-spin" aria-hidden="true" />
                Rendering {capturingPresetName || '…'}
              </>
            ) : (
              <>
                <ScreenshotIcon size={14} />
                Save {fmtLabel}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
