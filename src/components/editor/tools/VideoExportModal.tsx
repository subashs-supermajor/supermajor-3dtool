import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ModelItem, SceneConfig, CustomAnimationClip } from '../../../types';
import {
  PlayIcon,
  PauseIcon,
  RotateCwIcon,
  CloseIcon,
  DownloadIcon,
  CheckCircleIcon,
  CameraIcon,
  SparklesIcon,
} from '../../icons';
import { useStore, ENVS } from '../../../state/store';
import {
  VideoExportManager,
  VideoExportOptions,
  VideoExportProgress,
  VideoExportResult,
  AnimationManager,
} from '../../../services/animation';
import { getOrRestoreLiveBlobUrl, isLiveBlobUrl } from '../../../services/db/modelStorage';
import { DEFAULT_EXPOSURE } from '../../../utils/sceneDefaults';

interface VideoExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  model: ModelItem;
  config: SceneConfig;
  activeClip?: CustomAnimationClip;
}

export const VideoExportModal: React.FC<VideoExportModalProps> = ({
  isOpen,
  onClose,
  model,
  config,
  activeClip,
}) => {
  const { showToast } = useStore();

  // Model Source Resolution
  const activeVariantObj = config.variants?.find((v) => v.id === config.activeVariant);
  const activeModelSrc = activeVariantObj?.src || model.src;
  const [resolvedSrc, setResolvedSrc] = useState<string>('');

  // 3D Preview State
  const previewMvRef = useRef<any>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);
  const [isModelLoaded, setIsModelLoaded] = useState<boolean>(false);

  // Export Settings State
  const [options, setOptions] = useState<VideoExportOptions>({
    resolution: '1920x1080',
    format: 'webm',
    fps: 30,
    quality: 'high',
  });

  // Export Process State
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [progress, setProgress] = useState<VideoExportProgress | null>(null);
  const [exportResult, setExportResult] = useState<VideoExportResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Selected Clip fallback
  const currentClip: CustomAnimationClip =
    activeClip ||
    config.animation?.createdClips?.find(
      (c) => c.id === config.animation?.activeClipId || c.name === config.animation?.clip
    ) ||
    config.animation?.createdClips?.[0] || {
      id: 'default_clip',
      name: 'Animation 1',
      type: 'custom',
      duration: 4,
      fps: 30,
      loop: true,
      speed: 1,
      tracks: [],
    };

  const clipDuration = Math.max(0.5, currentClip.duration || 4);

  // 1. Resolve 3D Model binary asset
  useEffect(() => {
    let isCancelled = false;
    const resolve = async () => {
      if (!model) return;

      if (activeModelSrc && !activeModelSrc.startsWith('blob:')) {
        if (!isCancelled) setResolvedSrc(activeModelSrc);
        return;
      }

      if (activeModelSrc && isLiveBlobUrl(activeModelSrc)) {
        if (!isCancelled) setResolvedSrc(activeModelSrc);
        return;
      }

      if (model.id) {
        const defaultBlob = await getOrRestoreLiveBlobUrl(model.id);
        if (defaultBlob && !isCancelled) {
          setResolvedSrc(defaultBlob);
          return;
        }
      }

      if (!isCancelled && model.src) {
        setResolvedSrc(model.src);
      }
    };

    if (isOpen) {
      resolve();
    }

    return () => {
      isCancelled = true;
    };
  }, [isOpen, model, activeModelSrc]);

  // 2. Real-time Preview 60fps Playback Loop inside Modal
  useEffect(() => {
    if (!isOpen || !isPlaying || isScrubbing || isExporting) return;

    let animFrame: number;
    let lastTime = performance.now();
    let localTime = currentTime >= clipDuration ? 0 : currentTime;

    const loop = (now: number) => {
      const deltaSec = (now - lastTime) / 1000;
      lastTime = now;

      localTime += deltaSec * (config.animation?.speed || 1);

      if (localTime >= clipDuration) {
        localTime = 0; // Loop preview
      }

      setCurrentTime(localTime);

      const mv = previewMvRef.current;
      if (mv) {
        AnimationManager.applyClip(mv, currentClip, localTime);
      }

      animFrame = requestAnimationFrame(loop);
    };

    animFrame = requestAnimationFrame(loop);

    return () => {
      if (animFrame) cancelAnimationFrame(animFrame);
    };
  }, [isOpen, isPlaying, isScrubbing, isExporting, clipDuration, currentClip, config.animation?.speed]);

  // Initialize preview on model load
  const handleModelLoad = () => {
    setIsModelLoaded(true);
    const mv = previewMvRef.current;
    if (mv) {
      AnimationManager.applyClip(mv, currentClip, 0);
      if (typeof mv.jumpCameraToGoal === 'function') {
        mv.jumpCameraToGoal();
      }
    }
  };

  // Scrubber Seek
  const handleScrub = (time: number) => {
    const clamped = Math.max(0, Math.min(clipDuration, time));
    setCurrentTime(clamped);
    const mv = previewMvRef.current;
    if (mv) {
      AnimationManager.applyClip(mv, currentClip, clamped);
    }
  };

  // Restart Preview
  const handleRestart = () => {
    handleScrub(0);
    setIsPlaying(true);
  };

  // Start Video Export
  const handleStartExport = async () => {
    const mv = previewMvRef.current;
    if (!mv) {
      setErrorMessage('3D viewer canvas not ready. Please wait for model to load.');
      return;
    }

    if (!currentClip.tracks || currentClip.tracks.length === 0) {
      showToast('No keyframe tracks found in animation clip. Exporting base spin.');
    }

    setIsPlaying(false);
    setIsExporting(true);
    setErrorMessage(null);
    setExportResult(null);

    try {
      const result = await VideoExportManager.exportVideo(
        mv,
        currentClip,
        config,
        options,
        (p) => setProgress(p)
      );

      setExportResult(result);
      showToast('🎉 Video rendered successfully!');
    } catch (err: any) {
      console.error('Video Export Error:', err);
      setErrorMessage(err?.message || 'Video export failed. Please try again.');
      setProgress(null);
    } finally {
      setIsExporting(false);
    }
  };

  // Download Video File
  const handleSaveFile = () => {
    if (!exportResult) return;
    VideoExportManager.saveVideoFile(exportResult.blob, exportResult.filename);
    showToast(`Saved video: ${exportResult.filename}`);
  };

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(6px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isExporting) {
          onClose();
        }
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '680px',
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.3)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          border: '1px solid rgba(0,0,0,0.1)',
          animation: 'modalSlideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--line, #E5E0D6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                background: 'var(--accent-bg, #FBEEE5)',
                color: 'var(--accent, #C05621)',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <CameraIcon size={16} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: 'var(--ink, #16150F)' }}>
                Export
              </h3>
              <div style={{ fontSize: '11px', color: 'var(--ink-3, #8B857A)' }}>
                {currentClip.name} • {clipDuration.toFixed(1)}s duration
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: isExporting ? 'not-allowed' : 'pointer',
              color: 'var(--ink-3, #8B857A)',
              padding: '6px',
              borderRadius: '6px',
            }}
          >
            <CloseIcon size={16} />
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* A. 3D MODEL PREVIEW OR EXPORTED VIDEO PREVIEW */}
          <div
            style={{
              width: '100%',
              height: '280px',
              borderRadius: '10px',
              backgroundColor: config.scene?.mode === 'dark' ? '#1c1b18' : '#f8f7f4',
              position: 'relative',
              overflow: 'hidden',
              border: '1px solid var(--line, #E5E0D6)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {exportResult ? (
              // Ready Video Player Preview
              <div style={{ width: '100%', height: '100%', position: 'relative', background: '#000000' }}>
                <video
                  src={exportResult.url}
                  controls
                  autoPlay
                  loop
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
                <div
                  style={{
                    position: 'absolute',
                    top: '10px',
                    left: '12px',
                    padding: '4px 8px',
                    borderRadius: '4px',
                    background: 'rgba(16, 185, 129, 0.9)',
                    color: '#ffffff',
                    fontSize: '11px',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <CheckCircleIcon size={12} />
                  <span>Rendered Result Preview</span>
                </div>
              </div>
            ) : (
              // Live Dynamic 3D Model Preview
              <>
                {resolvedSrc && (
                  // @ts-ignore
                  <model-viewer
                    ref={previewMvRef}
                    id="export-pv-mv"
                    src={resolvedSrc}
                    camera-controls
                    touch-action="pan-y"
                    shadow-intensity={config.scene?.shadow ? String(config.scene.shadowIntensity ?? 1) : '0'}
                    exposure={String(config.scene?.exposure ?? DEFAULT_EXPOSURE)}
                    environment-image={config.scene?.envId && config.scene.envId !== 'none' ? ENVS.find(e => e.id === config.scene.envId)?.img || '' : ''}
                    interaction-prompt="none"
                    style={{ width: '100%', height: '100%', outline: 'none' }}
                    onLoad={handleModelLoad}
                  />
                )}

                {/* Progress Overlay during export */}
                {isExporting && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      background: 'rgba(255, 255, 255, 0.88)',
                      backdropFilter: 'blur(3px)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '24px',
                      zIndex: 20,
                    }}
                  >
                    <div
                      style={{
                        fontSize: '13px',
                        fontWeight: 600,
                        color: 'var(--ink, #16150F)',
                        marginBottom: '8px',
                      }}
                    >
                      {progress?.message || 'Rendering video...'}
                    </div>

                    {/* Progress Bar */}
                    <div
                      style={{
                        width: '100%',
                        maxWidth: '280px',
                        height: '8px',
                        borderRadius: '4px',
                        backgroundColor: 'rgba(0,0,0,0.08)',
                        overflow: 'hidden',
                        marginBottom: '6px',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${progress?.percent || 0}%`,
                          backgroundColor: 'var(--accent, #C05621)',
                          transition: 'width 0.1s ease',
                          borderRadius: '4px',
                        }}
                      />
                    </div>

                    <div style={{ fontSize: '11px', color: 'var(--ink-3, #8B857A)' }}>
                      {progress?.percent || 0}% {progress?.currentFrame && progress?.totalFrames ? `(${progress.currentFrame}/${progress.totalFrames} frames)` : ''}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* B. PLAYBACK CONTROLS & TIMELINE SCRUBBER */}
          {!exportResult && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '6px 12px',
                borderRadius: '8px',
                backgroundColor: '#f8f7f4',
                border: '1px solid var(--line, #E5E0D6)',
              }}
            >
              {/* Play / Pause Toggle */}
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                disabled={isExporting}
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '6px',
                  border: 'none',
                  background: 'var(--accent, #C05621)',
                  color: '#ffffff',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
                title={isPlaying ? 'Pause preview' : 'Play preview'}
              >
                {isPlaying ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
              </button>

              {/* Restart Button */}
              <button
                type="button"
                onClick={handleRestart}
                disabled={isExporting}
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '6px',
                  border: '1px solid var(--line, #E5E0D6)',
                  background: '#ffffff',
                  color: 'var(--ink, #16150F)',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
                title="Restart preview from 0s"
              >
                <RotateCwIcon size={12} />
              </button>

              {/* Scrubber Slider */}
              <div style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                <input
                  type="range"
                  min="0"
                  max={clipDuration}
                  step="0.01"
                  value={currentTime}
                  disabled={isExporting}
                  onMouseDown={() => setIsScrubbing(true)}
                  onTouchStart={() => setIsScrubbing(true)}
                  onMouseUp={() => setIsScrubbing(false)}
                  onTouchEnd={() => setIsScrubbing(false)}
                  onChange={(e) => handleScrub(Number(e.target.value))}
                  style={{
                    width: '100%',
                    accentColor: 'var(--accent, #C05621)',
                    cursor: 'pointer',
                  }}
                />
              </div>

              {/* Formatted Time Code: 00:02.35 / 00:10.00 */}
              <div
                style={{
                  fontFamily: 'monospace',
                  fontSize: '11.5px',
                  color: 'var(--ink, #16150F)',
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                }}
              >
                <span>{AnimationManager.formatTime(currentTime)}</span>
                <span style={{ color: 'var(--ink-3, #8B857A)', margin: '0 4px' }}>/</span>
                <span style={{ color: 'var(--ink-3, #8B857A)' }}>{AnimationManager.formatTime(clipDuration)}</span>
              </div>
            </div>
          )}

          {/* C. EXPORT SETTINGS GRID */}
          {!exportResult && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '10px',
                padding: '12px',
                borderRadius: '8px',
                backgroundColor: '#ffffff',
                border: '1px solid var(--line, #E5E0D6)',
              }}
            >
              {/* Resolution */}
              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ink-2, #57534A)', display: 'block', marginBottom: '4px' }}>
                  Resolution
                </label>
                <select
                  value={options.resolution}
                  disabled={isExporting}
                  onChange={(e) => setOptions({ ...options, resolution: e.target.value as any })}
                  style={{
                    width: '100%',
                    padding: '6px 8px',
                    fontSize: '11.5px',
                    borderRadius: '6px',
                    border: '1px solid var(--line, #E5E0D6)',
                    background: '#ffffff',
                    color: 'var(--ink, #16150F)',
                  }}
                >
                  <option value="1920x1080">1920 × 1080 (16:9 Full HD)</option>
                  <option value="1280x720">1280 × 720 (16:9 HD)</option>
                  <option value="1080x1080">1080 × 1080 (1:1 Square)</option>
                  <option value="1080x1920">1080 × 1920 (9:16 Story)</option>
                  <option value="720x720">720 × 720 (1:1 Standard)</option>
                </select>
              </div>

              {/* Format */}
              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ink-2, #57534A)', display: 'block', marginBottom: '4px' }}>
                  Format
                </label>
                <select
                  value={options.format}
                  disabled={isExporting}
                  onChange={(e) => setOptions({ ...options, format: e.target.value as any })}
                  style={{
                    width: '100%',
                    padding: '6px 8px',
                    fontSize: '11.5px',
                    borderRadius: '6px',
                    border: '1px solid var(--line, #E5E0D6)',
                    background: '#ffffff',
                    color: 'var(--ink, #16150F)',
                  }}
                >
                  <option value="webm">WebM (VP9 Universal)</option>
                  <option value="mp4">MP4 (H.264 / AVC)</option>
                </select>
              </div>

              {/* FPS */}
              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ink-2, #57534A)', display: 'block', marginBottom: '4px' }}>
                  Frame Rate (FPS)
                </label>
                <select
                  value={options.fps}
                  disabled={isExporting}
                  onChange={(e) => setOptions({ ...options, fps: Number(e.target.value) })}
                  style={{
                    width: '100%',
                    padding: '6px 8px',
                    fontSize: '11.5px',
                    borderRadius: '6px',
                    border: '1px solid var(--line, #E5E0D6)',
                    background: '#ffffff',
                    color: 'var(--ink, #16150F)',
                  }}
                >
                  <option value={30}>30 FPS (Standard)</option>
                  <option value={60}>60 FPS (Ultra Smooth)</option>
                  <option value={24}>24 FPS (Cinematic)</option>
                </select>
              </div>

              {/* Quality */}
              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ink-2, #57534A)', display: 'block', marginBottom: '4px' }}>
                  Quality / Bitrate
                </label>
                <select
                  value={options.quality}
                  disabled={isExporting}
                  onChange={(e) => setOptions({ ...options, quality: e.target.value as any })}
                  style={{
                    width: '100%',
                    padding: '6px 8px',
                    fontSize: '11.5px',
                    borderRadius: '6px',
                    border: '1px solid var(--line, #E5E0D6)',
                    background: '#ffffff',
                    color: 'var(--ink, #16150F)',
                  }}
                >
                  <option value="high">High (10 Mbps)</option>
                  <option value="medium">Medium (5 Mbps)</option>
                  <option value="low">Low (2.5 Mbps)</option>
                </select>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: '6px',
                background: '#FEE2E2',
                color: '#991B1B',
                fontSize: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <span>❌ {errorMessage}</span>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--line, #E5E0D6)',
            backgroundColor: '#fbfaf8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '10px',
          }}
        >
          {exportResult ? (
            <>
              <button
                type="button"
                className="btn btn-sec"
                onClick={() => {
                  setExportResult(null);
                  setIsPlaying(true);
                }}
                style={{ fontSize: '12px' }}
              >
                Export Another
              </button>

              <button
                type="button"
                className="btn btn-pri"
                onClick={handleSaveFile}
                style={{
                  fontSize: '12px',
                  gap: '6px',
                  padding: '0 16px',
                  backgroundColor: '#10B981',
                }}
              >
                <DownloadIcon size={14} />
                <span>Save({exportResult.filename})</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-sec"
                onClick={onClose}
                disabled={isExporting}
                style={{ fontSize: '12px' }}
              >
                Cancel
              </button>

              <button
                type="button"
                className="btn btn-pri"
                onClick={handleStartExport}
                disabled={isExporting}
                style={{ fontSize: '12px', gap: '6px', padding: '0 16px' }}
              >
                <SparklesIcon size={14} />
                <span>{isExporting ? 'Rendering Video...' : 'Export Video'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
