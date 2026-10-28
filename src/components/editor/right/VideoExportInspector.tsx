import React from 'react';
import { VideoCameraIcon } from '../../icons';
import { VIDEO_PRESETS } from '../Stage';

export type VideoFormat = 'webm' | 'mp4';

interface VideoExportInspectorProps {
  isRecording: boolean;
  recordingLabel: string | null;
  format: VideoFormat;
  onFormatChange: (format: VideoFormat) => void;
  /** Recording duration in seconds, 5-20. */
  duration: number;
  onDurationChange: (duration: number) => void;
  /** 3-2-1 "get ready" countdown running before the capture actually starts. */
  countdownSeconds: number | null;
  onStart: (presetKey: string) => void;
  onStop: () => void;
}

/**
 * Right-panel version of the 360° video export controls (resolution
 * presets, start/stop). Clicking the video camera icon in the 3D viewport's
 * toolbar opens this panel instead of a floating dropdown — the actual
 * recording still happens inside Stage (it owns the live model-viewer
 * canvas and the MediaRecorder), triggered via the `onStart`/`onStop`
 * callbacks.
 */
export const VideoExportInspector: React.FC<VideoExportInspectorProps> = ({
  isRecording,
  recordingLabel,
  format,
  onFormatChange,
  duration,
  onDurationChange,
  countdownSeconds,
  onStart,
  onStop,
}) => {
  const isCountingDown = countdownSeconds !== null;
  const controlsDisabled = isRecording || isCountingDown;

  return (
    <div>
      <div className="rp-h" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div className="ic">
            <VideoCameraIcon size={14} />
          </div>
          <div>
            <h3>360° Video</h3>
            <div className="t">
              {isCountingDown
                ? `Starting in ${countdownSeconds}…`
                : isRecording
                ? `Recording ${recordingLabel || '…'}`
                : 'Resolution'}
            </div>
          </div>
        </div>
      </div>

      <div className="rp-b">
        {(isRecording || isCountingDown) && (
          <div className="grp">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: '8px',
                background: 'rgba(195, 60, 44, 0.1)',
                border: '1px solid rgba(195, 60, 44, 0.3)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    background: '#C33C2C',
                    animation: 'pulse 1s infinite',
                  }}
                />
                <span style={{ fontSize: '12px', fontWeight: 600, color: '#C33C2C' }}>
                  {isCountingDown ? `Starting in ${countdownSeconds}…` : `Recording ${recordingLabel}…`}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-sec"
                style={{ height: '24px', fontSize: '10.5px', padding: '0 8px' }}
                onClick={onStop}
              >
                {isCountingDown ? 'Cancel' : 'Stop'}
              </button>
            </div>
          </div>
        )}

        {/* Output Format */}
        <div className="grp">
          <div className="gh">Output Format</div>
          <div style={{ display: 'flex', gap: '4px' }}>
            {(['webm', 'mp4'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                disabled={controlsDisabled}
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
                  cursor: controlsDisabled ? 'not-allowed' : 'pointer',
                  opacity: controlsDisabled ? 0.6 : 1,
                  background: format === fmt ? 'var(--orange, #C05621)' : 'var(--sunken, #EFEBE3)',
                  color: format === fmt ? '#fff' : 'var(--ink-2, #57534A)',
                  transition: 'background 0.12s ease, color 0.12s ease',
                }}
              >
                {fmt}
              </button>
            ))}
          </div>
          <div className="hint" style={{ marginTop: '6px' }}>
            MP4 falls back to WebM automatically if this browser can't record it.
          </div>
        </div>

        {/* Duration */}
        <div className="grp">
          <div className="row" style={{ marginTop: '2px' }}>
            <span className="lbl" style={{ fontSize: '11px' }}>
              Duration
            </span>
            <span className="val" style={{ fontSize: '11px' }}>
              {duration}s
            </span>
          </div>
          <input
            type="range"
            min="5"
            max="20"
            step="1"
            value={duration}
            disabled={controlsDisabled}
            onChange={(e) => onDurationChange(Number(e.target.value))}
          />
          <div className="hint" style={{ marginTop: '6px' }}>
            The model spins exactly one full 360° turn over this many seconds.
          </div>
        </div>

        <div className="grp" style={{ borderBottom: 'none' }}>
          <div className="gh">Resolution</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {VIDEO_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                disabled={controlsDisabled}
                onClick={() => onStart(p.key)}
                className="prow"
                style={{
                  cursor: controlsDisabled ? 'not-allowed' : 'pointer',
                  opacity: controlsDisabled ? 0.5 : 1,
                }}
              >
                <span className="nm" style={{ fontSize: '12px' }}>
                  {p.label}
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
                  }}
                >
                  {p.width}×{p.height}
                </span>
              </button>
            ))}
          </div>
          <div className="hint" style={{ marginTop: '8px' }}>
            {duration}-second 360° turntable clip · {format.toUpperCase()}
          </div>
        </div>
      </div>
    </div>
  );
};
