import React, { useState } from 'react';
import { VideoCameraIcon } from '../../icons';
import { EditableSliderValue } from '../../common/EditableSliderValue';
import { useViewportSize } from './useViewportSize';
import {
  VIDEO_FORMATS,
  VIDEO_RATIOS,
  VIDEO_RESOLUTIONS,
  videoSize,
  type VideoFormat,
  type VideoRatio,
} from '../../../utils/exportSizes';

export type { VideoFormat };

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
  onStart: (resolutionKey: string, ratio: VideoRatio) => void;
  onStop: () => void;
  ratio: VideoRatio;
  onRatioChange: (ratio: VideoRatio) => void;
}

/**
 * Right-panel 360° video export controls: format, resolution, ratio and
 * length, then Record. The recording itself happens inside Stage, triggered
 * via `onStart`/`onStop`.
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
  ratio,
  onRatioChange,
}) => {
  const [resKey, setResKey] = useState('1080p');
  const isCountingDown = countdownSeconds !== null;
  const busy = isRecording || isCountingDown;
  const vp = useViewportSize();
  const out = videoSize(resKey, ratio, vp.w, vp.h);

  return (
    <div>
      <div className="rp-h">
        <div className="ic">
          <VideoCameraIcon size={14} />
        </div>
        <div>
          <h3>360° Video</h3>
          <div className="t">A full turn of the model</div>
        </div>
      </div>

      <div className="rp-b">
        <div className="grp">
          <label className="xp-field">
            <span>Format</span>
            <select value={format} disabled={busy} onChange={(e) => onFormatChange(e.target.value as VideoFormat)}>
              {VIDEO_FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>

          <label className="xp-field">
            <span>Resolution</span>
            <select value={resKey} disabled={busy} onChange={(e) => setResKey(e.target.value)}>
              {VIDEO_RESOLUTIONS.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>

          <label className="xp-field">
            <span>Ratio</span>
            <select value={ratio} disabled={busy} onChange={(e) => onRatioChange(e.target.value as VideoRatio)}>
              {VIDEO_RATIOS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grp">
          <div className="row">
            <span className="gh" style={{ margin: 0 }}>
              Length
            </span>
            <EditableSliderValue
              ariaLabel="Video length value"
              value={duration}
              min={5}
              max={20}
              step={1}
              suffix="s"
              disabled={busy}
              onChange={onDurationChange}
            />
          </div>
          <input
            type="range"
            min="5"
            max="20"
            step="1"
            value={duration}
            disabled={busy}
            aria-label="Video length in seconds"
            onChange={(e) => onDurationChange(Number(e.target.value))}
          />
          <div className="xp-note">The model turns once, slower for longer videos.</div>
        </div>

        <div className="xp-foot">
          {busy ? (
            <div className="xp-live" role="status" aria-live="polite">
              <span className="xp-live__dot" aria-hidden="true" />
              <span className="xp-live__text">
                {isCountingDown ? `Starting in ${countdownSeconds}…` : `Recording ${recordingLabel || ''}…`}
              </span>
              <button type="button" onClick={onStop}>
                {isCountingDown ? 'Cancel' : 'Stop'}
              </button>
            </div>
          ) : (
            <>
              <div className="xp-sum">
                <span>
                  {out.width} × {out.height}
                </span>
                <span>
                  {format.toUpperCase()} · {duration}s
                </span>
              </div>
              <button type="button" className="xp-cta" onClick={() => onStart(resKey, ratio)}>
                <VideoCameraIcon size={14} />
                Record video
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
