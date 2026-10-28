import React from 'react';
import { ScreenshotIcon } from '../../icons';
import { SCREENSHOT_PRESETS } from '../Stage';

export type ScreenshotFormat = 'png' | 'webp' | 'jpg' | 'jpeg' | 'svg';

interface ScreenshotInspectorProps {
  format: ScreenshotFormat;
  onFormatChange: (format: ScreenshotFormat) => void;
  transparent: boolean;
  onTransparentChange: (transparent: boolean) => void;
  isCapturing: boolean;
  capturingPresetName: string | null;
  onCapture: (presetKey: string) => void;
}

/**
 * Right-panel version of the screenshot export controls (format, resolution
 * presets, transparent background). Clicking the camera icon in the 3D
 * viewport's toolbar now opens this panel instead of a floating dropdown —
 * the actual GPU capture still happens inside Stage (it owns the live
 * model-viewer/Three.js pipeline), triggered via the `onCapture` callback.
 */
export const ScreenshotInspector: React.FC<ScreenshotInspectorProps> = ({
  format,
  onFormatChange,
  transparent,
  onTransparentChange,
  isCapturing,
  capturingPresetName,
  onCapture,
}) => {
  const isJpegFormat = format === 'jpg' || format === 'jpeg';

  return (
    <div>
      <div className="rp-h" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div className="ic">
            <ScreenshotIcon size={14} />
          </div>
          <div>
            <h3>Snap</h3>
            <div className="t">{isCapturing ? `Rendering ${capturingPresetName || '…'}` : 'Resolution & format'}</div>
          </div>
        </div>
      </div>

      <div className="rp-b">
        {/* Output Format */}
        <div className="grp">
          <div className="gh">Output Format</div>
          <div style={{ display: 'flex', gap: '4px' }}>
            {(['png', 'webp', 'jpg', 'jpeg', 'svg'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => onFormatChange(fmt)}
                title={`Save as .${fmt}`}
                style={{
                  flex: 1,
                  padding: '6px 0',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  letterSpacing: '.02em',
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                  background: format === fmt ? 'var(--orange, #C05621)' : 'var(--sunken, #EFEBE3)',
                  color: format === fmt ? '#fff' : 'var(--ink-2, #57534A)',
                  transition: 'background 0.12s ease, color 0.12s ease',
                }}
              >
                {fmt}
              </button>
            ))}
          </div>
        </div>

        {/* Resolution Presets */}
        <div className="grp">
          <div className="gh">Resolution</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {SCREENSHOT_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                disabled={isCapturing}
                onClick={() => onCapture(p.key)}
                className="prow"
                style={{
                  cursor: isCapturing ? 'not-allowed' : 'pointer',
                  opacity: isCapturing ? 0.6 : 1,
                }}
              >
                <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', flex: 1, minWidth: 0 }}>
                  <span className="nm" style={{ fontSize: '12px' }}>
                    {p.name}
                  </span>
                  <span
                    style={{
                      fontSize: '10px',
                      color: 'var(--ink-3)',
                      marginTop: '1px',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      maxWidth: '100%',
                    }}
                  >
                    {p.desc}
                  </span>
                </span>
                <span
                  className="val"
                  style={{
                    fontFamily: 'Space Mono, monospace',
                    fontSize: '10px',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    background: 'var(--sunken, #EFEBE3)',
                    color: 'var(--ink-2)',
                    whiteSpace: 'nowrap',
                    marginLeft: '8px',
                  }}
                >
                  {p.badge}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Transparent Background */}
        <div className="grp" style={{ borderBottom: 'none' }}>
          <div className="prow" style={{ cursor: 'default' }}>
            <span className="nm" style={{ fontSize: '12px', opacity: isJpegFormat ? 0.5 : 1 }}>
              Transparent background
              {isJpegFormat && (
                <span style={{ fontSize: '10px', color: 'var(--ink-3)', display: 'block', marginTop: '1px' }}>
                  Not supported for JPG/JPEG
                </span>
              )}
            </span>
            <button
              type="button"
              className={`tg ${transparent ? 'on' : ''}`}
              role="switch"
              aria-checked={transparent}
              disabled={isJpegFormat}
              style={isJpegFormat ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}
              title={isJpegFormat ? 'JPEG has no transparency support' : 'Toggle transparent background'}
              onClick={() => onTransparentChange(!transparent)}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
