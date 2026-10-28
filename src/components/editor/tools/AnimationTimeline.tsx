import React, { useRef } from 'react';
import { CustomAnimationClip, AnimationTrack } from '../../../types';
import {
  PlayIcon,
  PauseIcon,
  RotateCwIcon,
  TrashIcon,
  LockIcon,
  EyeIcon,
  BoxIcon,
  CameraIcon,
  LayersIcon,
} from '../../icons';
import { AnimatableNodeInfo } from '../../../utils/animationEngine';

interface AnimationTimelineProps {
  clip?: CustomAnimationClip | null;
  currentTime: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onUpdateClip: (updater: (prev: CustomAnimationClip) => CustomAnimationClip) => void;
  animatableNodes: AnimatableNodeInfo[];
  onAddTrack?: (node: AnimatableNodeInfo, property: any) => void;
  selectedTrackId?: string | null;
  onSelectTrack?: (trackId: string) => void;
}

export const AnimationTimeline: React.FC<AnimationTimelineProps> = ({
  clip,
  currentTime,
  isPlaying,
  onTogglePlay,
  onSeek,
  onUpdateClip,
  animatableNodes,
  selectedTrackId,
  onSelectTrack,
}) => {
  const rulerRef = useRef<HTMLDivElement>(null);

  if (!clip) {
    return (
      <div
        style={{
          padding: '20px',
          textAlign: 'center',
          color: 'var(--ink-3)',
          fontSize: '12px',
          background: 'var(--card-bg, #ffffff)',
          border: '1px solid var(--line, rgba(0,0,0,0.1))',
          borderRadius: '8px',
        }}
      >
        No animation clip selected. Create or select a clip to view timeline.
      </div>
    );
  }

  const clipDuration = clip.duration || 6;
  const clipTracks = clip.tracks || [];

  const formatTime = (secs: number) => {
    const safeSecs = Math.max(0, isNaN(secs) ? 0 : secs);
    const m = Math.floor(safeSecs / 60);
    const s = Math.floor(safeSecs % 60);
    const ms = Math.floor((safeSecs % 1) * 100);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
  };

  const handleRulerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!rulerRef.current) return;
    const rect = rulerRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * clipDuration);
  };

  const handleAddKeyframe = (trackId: string, time: number) => {
    onUpdateClip((prev) => ({
      ...prev,
      tracks: (prev.tracks || []).map((t) => {
        if (t.id !== trackId) return t;
        let defaultValue: any = 0;
        if (t.property.includes('position') || t.property.includes('scale')) {
          defaultValue = { x: 0, y: 0, z: 0 };
          if (t.property.includes('scale')) defaultValue = { x: 1, y: 1, z: 1 };
        } else if (t.property.includes('rotation')) {
          defaultValue = { x: 0, y: 0, z: 0 };
        } else if (t.property === 'camera.orbit') {
          defaultValue = '0deg 75deg 115%';
        } else if (t.property === 'scene.explode') {
          defaultValue = 50;
        }

        const exists = (t.keyframes || []).find((k) => Math.abs(k.time - time) < 0.05);
        if (exists) return t;

        const newKf = {
          id: `kf_${Date.now()}`,
          time: Number(time.toFixed(2)),
          value: defaultValue,
          easing: 'easeInOut' as const,
        };

        return {
          ...t,
          keyframes: [...(t.keyframes || []), newKf].sort((a, b) => a.time - b.time),
        };
      }),
    }));
  };

  const handleDeleteKeyframe = (trackId: string, kfId: string) => {
    onUpdateClip((prev) => ({
      ...prev,
      tracks: (prev.tracks || []).map((t) =>
        t.id === trackId
          ? { ...t, keyframes: (t.keyframes || []).filter((k) => k.id !== kfId) }
          : t
      ),
    }));
  };

  const handleDeleteTrack = (trackId: string) => {
    onUpdateClip((prev) => ({
      ...prev,
      tracks: (prev.tracks || []).filter((t) => t.id !== trackId),
    }));
  };

  const getPropertyIcon = (prop: string) => {
    if (prop.startsWith('camera')) return <CameraIcon size={12} />;
    if (prop.startsWith('scene')) return <LayersIcon size={12} />;
    return <BoxIcon size={12} />;
  };

  // Generate ruler seconds
  const totalSecs = Math.ceil(clipDuration);
  const rulerTicks = [];
  for (let i = 0; i <= totalSecs; i++) {
    rulerTicks.push(i);
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--card-bg, #ffffff)',
        border: '1px solid var(--line, rgba(0,0,0,0.1))',
        borderRadius: '8px',
        overflow: 'hidden',
        fontSize: '12px',
      }}
    >
      {/* 1. Transport Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          background: 'var(--paper-2, #f5f4f0)',
          borderBottom: '1px solid var(--line, rgba(0,0,0,0.08))',
          gap: '10px',
        }}
      >
        {/* Play / Pause / Transport */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <button
            className="btn btn-gh"
            style={{ width: '26px', height: '26px', padding: 0, justifyContent: 'center' }}
            onClick={() => onSeek(0)}
            title="Rewind to start"
          >
            ⏮
          </button>

          <button
            className="btn btn-pri"
            style={{ width: '28px', height: '28px', padding: 0, justifyContent: 'center', borderRadius: '50%' }}
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
          </button>

          <button
            className="btn btn-gh"
            style={{ width: '26px', height: '26px', padding: 0, justifyContent: 'center' }}
            onClick={() => onSeek(clipDuration)}
            title="Jump to end"
          >
            ⏭
          </button>

          {/* Loop toggle */}
          <button
            className={`btn ${clip.loop ? 'btn-pri' : 'btn-gh'}`}
            style={{ width: '26px', height: '26px', padding: 0, justifyContent: 'center', marginLeft: '4px' }}
            onClick={() => onUpdateClip((c) => ({ ...c, loop: !c.loop }))}
            title={`Loop: ${clip.loop ? 'ON' : 'OFF'}`}
          >
            <RotateCwIcon size={12} />
          </button>
        </div>

        {/* Timecode */}
        <div style={{ fontFamily: 'monospace', fontWeight: 600, fontSize: '11.5px', color: 'var(--ink)' }}>
          {formatTime(currentTime)} <span style={{ color: 'var(--ink-3)' }}>/ {formatTime(clipDuration)}</span>
        </div>

        {/* Speed & Settings */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <select
            value={clip.speed || 1}
            onChange={(e) => onUpdateClip((c) => ({ ...c, speed: Number(e.target.value) }))}
            style={{
              padding: '2px 6px',
              fontSize: '11px',
              borderRadius: '4px',
              border: '1px solid var(--line)',
              background: '#fff',
            }}
          >
            <option value={0.25}>0.25x</option>
            <option value={0.5}>0.5x</option>
            <option value={1}>1x Speed</option>
            <option value={1.5}>1.5x</option>
            <option value={2}>2x</option>
          </select>
        </div>
      </div>

      {/* 2. Timeline Tracks Header & Ruler */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--line, rgba(0,0,0,0.08))', background: '#faf9f6' }}>
        {/* Left Track Column Header */}
        <div
          style={{
            width: '140px',
            minWidth: '140px',
            padding: '6px 10px',
            fontWeight: 600,
            fontSize: '11px',
            color: 'var(--ink-2)',
            borderRight: '1px solid var(--line, rgba(0,0,0,0.08))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span>Tracks ({clipTracks.length})</span>
        </div>

        {/* Right Ruler */}
        <div
          ref={rulerRef}
          onClick={handleRulerClick}
          style={{
            flex: 1,
            position: 'relative',
            height: '24px',
            cursor: 'pointer',
            overflow: 'hidden',
          }}
        >
          {rulerTicks.map((s) => {
            const leftPct = (s / clipDuration) * 100;
            if (leftPct > 100) return null;
            return (
              <div
                key={s}
                style={{
                  position: 'absolute',
                  left: `${leftPct}%`,
                  top: 0,
                  bottom: 0,
                  borderLeft: '1px solid rgba(0,0,0,0.1)',
                  paddingLeft: '3px',
                  fontSize: '9.5px',
                  color: 'var(--ink-3)',
                  userSelect: 'none',
                }}
              >
                {s}s
              </div>
            );
          })}

          {/* Red Playhead Line */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: `${(Math.max(0, currentTime) / clipDuration) * 100}%`,
              width: '2px',
              background: 'var(--red, #e74c3c)',
              zIndex: 10,
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                width: '8px',
                height: '8px',
                background: 'var(--red, #e74c3c)',
                transform: 'translateX(-3px) rotate(45deg)',
                borderRadius: '1px',
              }}
            />
          </div>
        </div>
      </div>

      {/* 3. Track Rows */}
      <div style={{ maxHeight: '220px', overflowY: 'auto' }}>
        {clipTracks.length > 0 ? (
          clipTracks.map((track) => {
            const isSelected = selectedTrackId === track.id;
            return (
              <div
                key={track.id}
                onClick={() => onSelectTrack?.(track.id)}
                style={{
                  display: 'flex',
                  borderBottom: '1px solid var(--line, rgba(0,0,0,0.06))',
                  background: isSelected ? 'rgba(59, 130, 246, 0.04)' : 'transparent',
                  height: '36px',
                  alignItems: 'center',
                }}
              >
                {/* Left Track Info */}
                <div
                  style={{
                    width: '140px',
                    minWidth: '140px',
                    padding: '0 8px',
                    borderRight: '1px solid var(--line, rgba(0,0,0,0.08))',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '4px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', overflow: 'hidden' }}>
                    <span style={{ color: 'var(--blue, #3b82f6)' }}>{getPropertyIcon(track.property)}</span>
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <div style={{ fontSize: '11px', fontWeight: 600, lineHeight: 1.2 }}>
                        {track.targetName || track.targetNodeId}
                      </div>
                      <div style={{ fontSize: '9.5px', color: 'var(--ink-3)', lineHeight: 1 }}>{track.property}</div>
                    </div>
                  </div>

                  <button
                    className="btn btn-gh"
                    style={{ width: '20px', height: '20px', padding: 0, color: 'var(--ink-3)', opacity: 0.6 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteTrack(track.id);
                    }}
                    title="Delete track"
                  >
                    <TrashIcon size={11} />
                  </button>
                </div>

                {/* Right Track Lane & Keyframes */}
                <div
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    const clickedTime = ratio * clipDuration;
                    handleAddKeyframe(track.id, clickedTime);
                  }}
                  style={{
                    flex: 1,
                    height: '100%',
                    position: 'relative',
                    cursor: 'crosshair',
                    background: 'repeating-linear-gradient(90deg, transparent, transparent 19px, rgba(0,0,0,0.02) 20px)',
                  }}
                  title="Click anywhere to add keyframe"
                >
                  {/* Playhead Guide in lane */}
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: `${(Math.max(0, currentTime) / clipDuration) * 100}%`,
                      width: '1px',
                      background: 'rgba(231, 76, 60, 0.4)',
                      pointerEvents: 'none',
                    }}
                  />

                  {/* Render Keyframes */}
                  {(track.keyframes || []).map((kf) => {
                    const leftPct = (kf.time / clipDuration) * 100;
                    return (
                      <div
                        key={kf.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSeek(kf.time);
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleDeleteKeyframe(track.id, kf.id);
                        }}
                        style={{
                          position: 'absolute',
                          left: `${leftPct}%`,
                          top: '50%',
                          transform: 'translate(-50%, -50%) rotate(45deg)',
                          width: '10px',
                          height: '10px',
                          background: 'var(--blue, #3b82f6)',
                          border: '1.5px solid #ffffff',
                          borderRadius: '2px',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
                          cursor: 'pointer',
                          zIndex: 5,
                        }}
                        title={`Keyframe at ${kf.time.toFixed(2)}s (Right-click to delete)`}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })
        ) : (
          <div style={{ padding: '16px', textAlign: 'center', color: 'var(--ink-3)', fontSize: '11.5px' }}>
            No tracks in this animation clip. Add tracks below or apply a preset.
          </div>
        )}
      </div>

      {/* 4. Add Track Quick Actions */}
      <div
        style={{
          padding: '6px 10px',
          background: 'var(--paper-2, #f5f4f0)',
          borderTop: '1px solid var(--line, rgba(0,0,0,0.08))',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <span style={{ fontSize: '11px', color: 'var(--ink-3)' }}>
          Click lane to add keyframe · Right-click keyframe to delete
        </span>

        {/* Track adder select */}
        <select
          defaultValue=""
          onChange={(e) => {
            const val = e.target.value;
            if (!val) return;
            const [targetNodeId, property] = val.split('::');
            const targetNode = animatableNodes.find((n) => n.id === targetNodeId);

            onUpdateClip((c) => ({
              ...c,
              tracks: [
                ...(c.tracks || []),
                {
                  id: `trk_${Date.now()}`,
                  targetType: (targetNode?.type as any) || 'model',
                  targetNodeId: targetNodeId || 'root',
                  targetName: targetNode?.name || targetNodeId,
                  property: property as any,
                  keyframes: [
                    { id: 'kf_0', time: 0, value: property.includes('scale') ? { x: 1, y: 1, z: 1 } : { x: 0, y: 0, z: 0 }, easing: 'easeInOut' as const },
                  ],
                },
              ],
            }));
            e.target.value = '';
          }}
          style={{
            fontSize: '11px',
            padding: '3px 8px',
            borderRadius: '4px',
            border: '1px solid var(--line)',
            background: '#fff',
            cursor: 'pointer',
          }}
        >
          <option value="">+ Add Track...</option>
          <optgroup label="Entire Model">
            <option value="root::rotation">Model Rotation (X, Y, Z)</option>
            <option value="root::position">Model Position (X, Y, Z)</option>
            <option value="root::scale">Model Scale</option>
          </optgroup>
          <optgroup label="Camera & Scene">
            <option value="camera::camera.orbit">Camera Orbit</option>
            <option value="camera::camera.fov">Camera FOV / Zoom</option>
            <option value="scene::scene.explode">Exploded View</option>
          </optgroup>
          {animatableNodes.filter((n) => n.type === 'mesh' || n.type === 'group').length > 0 && (
            <optgroup label="Model Parts">
              {animatableNodes
                .filter((n) => n.type === 'mesh' || n.type === 'group')
                .map((n) => (
                  <option key={n.id} value={`${n.id}::position`}>
                    {n.name} - Position
                  </option>
                ))}
            </optgroup>
          )}
        </select>
      </div>
    </div>
  );
};
