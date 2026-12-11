import React, { useState } from 'react';
import { CustomAnimationClip } from '../../../types';
import { CloseIcon, PlayIcon } from '../../icons';
import {
  createTurntableClip,
  createExplodeClip,
  createAssembleClip,
  createCameraShowcaseClip,
  createCustomBlankClip,
} from '../../../utils/animationEngine';

interface CreateAnimationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (clip: CustomAnimationClip) => void;
}

export const CreateAnimationModal: React.FC<CreateAnimationModalProps> = ({
  isOpen,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('Product Showcase');
  const [duration, setDuration] = useState<number>(6);
  const [fps, setFps] = useState<number>(30);
  const [type, setType] = useState<'turntable' | 'camera' | 'explode' | 'assemble' | 'custom'>('turntable');
  const [spinAxis, setSpinAxis] = useState<'Y' | 'X' | 'Z'>('Y');
  const [spinDir, setSpinDir] = useState<'cw' | 'ccw'>('cw');

  if (!isOpen) return null;

  const handleCreate = () => {
    let clip: CustomAnimationClip;

    if (type === 'turntable') {
      clip = createTurntableClip({
        name: name || '360° Product Spin',
        duration,
        axis: spinAxis,
        direction: spinDir,
      });
    } else if (type === 'explode') {
      clip = createExplodeClip({
        name: name || 'Exploded View',
        duration,
      });
    } else if (type === 'assemble') {
      clip = createAssembleClip({
        name: name || 'Product Assembly',
        duration,
      });
    } else if (type === 'camera') {
      clip = createCameraShowcaseClip({
        name: name || 'Camera Showcase',
        duration,
      });
    } else {
      clip = createCustomBlankClip(name || 'Custom Animation', duration);
    }

    clip.fps = fps;
    onCreate(clip);
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'rgba(0,0,0,0.65)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: 'var(--card-bg, #ffffff)',
          borderRadius: '12px',
          width: '100%',
          maxWidth: '460px',
          boxShadow: '0 20px 50px rgba(0,0,0,0.25)',
          overflow: 'hidden',
          border: '1px solid var(--line, rgba(0,0,0,0.1))',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid var(--line, rgba(0,0,0,0.08))',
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
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <PlayIcon size={14} />
            </div>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>Create Animation</h3>
          </div>
          <button
            className="btn btn-gh"
            style={{ width: '28px', height: '28px', padding: 0, borderRadius: '50%', justifyContent: 'center' }}
            onClick={onClose}
          >
            <CloseIcon size={14} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Animation Name */}
          <div>
            <label style={{ fontSize: '12px', fontWeight: 600, display: 'block', marginBottom: '5px' }}>
              Animation Name
            </label>
            <input
              type="text"
              value={name}
              placeholder="e.g. Product Rotation"
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: '6px',
                border: '1px solid var(--line, #ddd)',
                fontSize: '13px',
              }}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          {/* Duration and FPS */}
          <div style={{ display: 'flex', gap: '12px' }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: '12px', fontWeight: 600, display: 'block', marginBottom: '5px' }}>
                Duration
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="number"
                  min="1"
                  max="120"
                  value={duration}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: '1px solid var(--line, #ddd)',
                    fontSize: '13px',
                  }}
                  onChange={(e) => setDuration(Math.max(1, Number(e.target.value)))}
                />
                <span style={{ fontSize: '12px', color: 'var(--ink-3)' }}>sec</span>
              </div>
            </div>

            <div style={{ flex: 1 }}>
              <label style={{ fontSize: '12px', fontWeight: 600, display: 'block', marginBottom: '5px' }}>
                Frame Rate
              </label>
              <select
                value={fps}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--line, #ddd)',
                  fontSize: '13px',
                  background: 'var(--card-bg, #fff)',
                }}
                onChange={(e) => setFps(Number(e.target.value))}
              >
                <option value={30}>30 FPS</option>
                <option value={60}>60 FPS</option>
              </select>
            </div>
          </div>

          {/* Animation Type */}
          <div>
            <label style={{ fontSize: '12px', fontWeight: 600, display: 'block', marginBottom: '8px' }}>
              Animation Type Preset
            </label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {[
                { id: 'turntable', title: 'Product Rotation (360° Spin)', desc: 'Smooth full turntable orbit around model' },
                { id: 'camera', title: 'Camera Animation', desc: 'Choreographed multi-angle orbit and zoom sequence' },
                { id: 'explode', title: 'Exploded View Animation', desc: 'Smoothly separates multi-part components outward' },
                { id: 'assemble', title: 'Product Assembly', desc: 'Draws parts in from exploded state into complete model' },
                { id: 'custom', title: 'Custom Keyframe Track', desc: 'Blank timeline to add custom part & camera keyframes' },
              ].map((opt) => (
                <label
                  key={opt.id}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: `1px solid ${type === opt.id ? 'var(--accent, #C05621)' : 'var(--line, rgba(0,0,0,0.08))'}`,
                    background: type === opt.id ? 'var(--accent-bg, #FBEEE5)' : 'transparent',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="radio"
                    name="anim_type"
                    checked={type === opt.id}
                    onChange={() => {
                      setType(opt.id as any);
                      if (name === 'Product Showcase' || name === '360° Product Spin' || name === 'Exploded View' || name === 'Camera Showcase' || name === 'Product Assembly') {
                        setName(opt.id === 'turntable' ? '360° Product Spin' : opt.id === 'explode' ? 'Exploded View' : opt.id === 'assemble' ? 'Product Assembly' : opt.id === 'camera' ? 'Camera Showcase' : 'Custom Animation');
                      }
                    }}
                    style={{ marginTop: '2px', accentColor: 'var(--accent, #C05621)' }}
                  />
                  <div>
                    <div style={{ fontSize: '12.5px', fontWeight: 600 }}>{opt.title}</div>
                    <div style={{ fontSize: '11px', color: 'var(--ink-3)' }}>{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Extra options for Turntable */}
          {type === 'turntable' && (
            <div style={{ display: 'flex', gap: '10px', background: 'var(--paper-2, #f9f9f8)', padding: '10px', borderRadius: '6px' }}>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '3px' }}>Axis</label>
                <select
                  value={spinAxis}
                  onChange={(e) => setSpinAxis(e.target.value as any)}
                  style={{ width: '100%', padding: '4px 6px', fontSize: '11px', borderRadius: '4px', border: '1px solid var(--line)' }}
                >
                  <option value="Y">Y-Axis (Vertical Spin)</option>
                  <option value="X">X-Axis (Pitch)</option>
                  <option value="Z">Z-Axis (Roll)</option>
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '3px' }}>Direction</label>
                <select
                  value={spinDir}
                  onChange={(e) => setSpinDir(e.target.value as any)}
                  style={{ width: '100%', padding: '4px 6px', fontSize: '11px', borderRadius: '4px', border: '1px solid var(--line)' }}
                >
                  <option value="cw">Clockwise</option>
                  <option value="ccw">Counter-Clockwise</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 18px',
            background: 'var(--paper-2, #f5f4f0)',
            borderTop: '1px solid var(--line, rgba(0,0,0,0.08))',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '8px',
          }}
        >
          <button className="btn btn-sec" onClick={onClose} style={{ fontSize: '12px', height: '30px' }}>
            Cancel
          </button>
          <button className="btn btn-pri" onClick={handleCreate} style={{ fontSize: '12px', height: '30px' }}>
            Create Animation
          </button>
        </div>
      </div>
    </div>
  );
};
