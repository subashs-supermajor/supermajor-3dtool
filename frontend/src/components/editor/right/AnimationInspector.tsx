import React, { useState, useEffect } from 'react';
import * as THREE from 'three';
import { SceneConfig, CustomAnimationClip, AnimationTrack, EasingType, AnimEditState, AnimTransformMode } from '../../../types';
import {
  PlayIcon,
  PauseIcon,
  PlusIcon,
  BoxIcon,
  CameraIcon,
  LayersIcon,
  TrashIcon,
  RotateCwIcon,
  SparklesIcon,
  CheckCircleIcon,
  EyeIcon,
  SlidersIcon,
  LinkIcon,
} from '../../icons';
import { useStore } from '../../../state/store';
import {
  inspectAnimatableNodes,
  AnimatableNodeInfo,
  resolveAnimTargetObject,
  queueModelViewerRender,
  refreshModelViewerShadow,
  createTurntableClip,
  createExplodeClip,
  createAssembleClip,
  createCameraShowcaseClip,
  createDefaultVectaryClip,
  evaluateTrackValue,
  applyAnimationEvaluations,
  resetModelTransforms,
} from '../../../utils/animationEngine';
import { CreateAnimationModal } from '../tools/CreateAnimationModal';

interface AnimationInspectorProps {
  clipName: string;
  config: SceneConfig;
  availableAnimations: string[];
  onUpdateConfig: (updater: (prev: SceneConfig) => SceneConfig) => void;
  selectedKeyframeInfo?: {
    trackId: string;
    keyframeId: string;
    time: number;
    easing?: EasingType;
    value: any;
  } | null;
  onOpenExportVideo?: () => void;
  /** Shared direct-manipulation gizmo state (viewport <-> right panel). */
  animEdit?: AnimEditState;
  onChangeAnimEdit?: (next: AnimEditState) => void;
}

export const AnimationInspector: React.FC<AnimationInspectorProps> = ({
  clipName,
  config,
  availableAnimations,
  onUpdateConfig,
  selectedKeyframeInfo,
  onOpenExportVideo,
  animEdit,
  onChangeAnimEdit,
}) => {
  const { showToast } = useStore();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [animatableNodes, setAnimatableNodes] = useState<AnimatableNodeInfo[]>([]);

  // Selected Object Transform State for Manual Keyframing.
  // The target node + gizmo mode are lifted so the viewport gizmo and this panel
  // stay in sync; a local fallback keeps the component usable in isolation.
  const [localTargetNode, setLocalTargetNode] = useState<string>('root');
  const selectedTargetNode = animEdit?.nodeId ?? localTargetNode;
  const transformMode: AnimTransformMode = animEdit?.mode ?? 'none';
  const setSelectedTargetNode = (nodeId: string) => {
    setLocalTargetNode(nodeId);
    onChangeAnimEdit?.({ mode: animEdit?.mode ?? 'none', nodeId });
  };
  const setTransformMode = (mode: AnimTransformMode) => {
    onChangeAnimEdit?.({ mode, nodeId: selectedTargetNode });
  };
  const [posX, setPosX] = useState(0);
  const [posY, setPosY] = useState(0);
  const [posZ, setPosZ] = useState(0);
  const [rotX, setRotX] = useState(0);
  const [rotY, setRotY] = useState(0);
  const [rotZ, setRotZ] = useState(0);
  const [scaleX, setScaleX] = useState(1);
  const [scaleY, setScaleY] = useState(1);
  const [scaleZ, setScaleZ] = useState(1);
  const [isScaleLocked, setIsScaleLocked] = useState(true);
  const [recordTime, setRecordTime] = useState<string>('0.00');

  // Helper to get the target Three.js object — shared resolver so the viewport
  // gizmo and this panel always act on the exact same Object3D.
  const getTargetObject = (nodeId: string) => {
    const mv = document.getElementById('mv') as any;
    if (!mv) return null;
    return resolveAnimTargetObject(mv, nodeId);
  };

  const handleScaleChange = (axis: 'x' | 'y' | 'z', val: number) => {
    if (isScaleLocked) {
      setScaleX(val);
      setScaleY(val);
      setScaleZ(val);
    } else {
      if (axis === 'x') setScaleX(val);
      if (axis === 'y') setScaleY(val);
      if (axis === 'z') setScaleZ(val);
    }
  };

  const handleResetPosition = () => {
    setPosX(0);
    setPosY(0);
    setPosZ(0);
  };

  const anim = config.animation || {
    clip: null,
    playing: false,
    speed: 1,
    loop: true,
    createdClips: [],
  };

  const createdClips: CustomAnimationClip[] = anim.createdClips || [];
  const isImportedActive = anim.activeClipType === 'imported' || (!!clipName && availableAnimations.includes(clipName));
  // Only fall back to the first created clip when nothing else is active —
  // previously this fell back to createdClips[0] unconditionally, so with an
  // imported animation selected (no matching created clip for it) the panel
  // would still treat some unrelated created clip as "active": it rendered
  // that clip's Properties/Delete section, and Delete Animation deleted the
  // wrong (created) clip instead of the imported one.
  const activeCreatedClip = isImportedActive
    ? undefined
    : createdClips.find(
        (c) => c.id === anim.activeClipId || c.name === clipName || c.id === clipName
      ) || createdClips[0];

  // Sync transform inputs when playhead moves or target node changes (not while
  // playing). This intentionally does NOT depend on the gizmo mode: switching
  // the viewport drag tool must never re-evaluate keyframes and discard an
  // un-recorded pose — only scrubbing/selecting a different target does.
  useEffect(() => {
    if (!activeCreatedClip || anim.playing) return;
    const time = anim.time || 0;
    const tracks = activeCreatedClip.tracks || [];

    const posTrack = tracks.find((t) => t.targetNodeId === selectedTargetNode && t.property === 'position');
    if (posTrack) {
      const v = evaluateTrackValue(posTrack, time);
      if (v && typeof v === 'object') {
        setPosX(Number((v.x ?? 0).toFixed(3)));
        setPosY(Number((v.y ?? 0).toFixed(3)));
        setPosZ(Number((v.z ?? 0).toFixed(3)));
      }
    } else {
      setPosX(0); setPosY(0); setPosZ(0);
    }

    const rotTrack = tracks.find((t) => t.targetNodeId === selectedTargetNode && t.property === 'rotation');
    if (rotTrack) {
      const v = evaluateTrackValue(rotTrack, time);
      if (v && typeof v === 'object') {
        setRotX(Number((v.x ?? 0).toFixed(2)));
        setRotY(Number((v.y ?? 0).toFixed(2)));
        setRotZ(Number((v.z ?? 0).toFixed(2)));
      }
    } else {
      setRotX(0); setRotY(0); setRotZ(0);
    }

    const scaleTrack = tracks.find((t) => t.targetNodeId === selectedTargetNode && t.property === 'scale');
    if (scaleTrack) {
      const v = evaluateTrackValue(scaleTrack, time);
      if (v && typeof v === 'object') {
        setScaleX(Number((v.x ?? 1).toFixed(3)));
        setScaleY(Number((v.y ?? 1).toFixed(3)));
        setScaleZ(Number((v.z ?? 1).toFixed(3)));
      }
    } else {
      setScaleX(1); setScaleY(1); setScaleZ(1);
    }
  }, [anim.time, anim.playing, selectedTargetNode, activeCreatedClip?.id, activeCreatedClip?.tracks]);

  // Live reflect manual input changes immediately on 3D stage when not playing
  useEffect(() => {
    if (anim.playing) return;
    const targetObj = getTargetObject(selectedTargetNode);
    if (targetObj) {
      targetObj.position.set(posX, posY, posZ);
      targetObj.rotation.set(
        THREE.MathUtils.degToRad(rotX),
        THREE.MathUtils.degToRad(rotY),
        THREE.MathUtils.degToRad(rotZ)
      );
      targetObj.scale.set(scaleX, scaleY, scaleZ);
      targetObj.updateMatrixWorld?.(true);
      const mv = document.getElementById('mv');
      if (mv) refreshModelViewerShadow(mv);
    }
  }, [selectedTargetNode, posX, posY, posZ, rotX, rotY, rotZ, scaleX, scaleY, scaleZ, anim.playing]);

  // Poll model-viewer to read back live Three.js transforms so the fields track
  // the object whenever it moves — timeline scrubbing, or (crucially) the
  // viewport gizmo dragging the model. Faster cadence while a gizmo is active.
  useEffect(() => {
    if (anim.playing) return;

    const interval = setInterval(() => {
      const targetObj = getTargetObject(selectedTargetNode);
      if (!targetObj) return;

      const p = targetObj.position;
      const r = targetObj.rotation;
      const s = targetObj.scale;

      const nx = Number(p.x.toFixed(3));
      const ny = Number(p.y.toFixed(3));
      const nz = Number(p.z.toFixed(3));
      const nrx = Number(THREE.MathUtils.radToDeg(r.x).toFixed(2));
      const nry = Number(THREE.MathUtils.radToDeg(r.y).toFixed(2));
      const nrz = Number(THREE.MathUtils.radToDeg(r.z).toFixed(2));
      const nsx = Number(s.x.toFixed(3));
      const nsy = Number(s.y.toFixed(3));
      const nsz = Number(s.z.toFixed(3));

      setPosX((prev) => Math.abs(prev - nx) > 0.001 ? nx : prev);
      setPosY((prev) => Math.abs(prev - ny) > 0.001 ? ny : prev);
      setPosZ((prev) => Math.abs(prev - nz) > 0.001 ? nz : prev);
      setRotX((prev) => Math.abs(prev - nrx) > 0.05 ? nrx : prev);
      setRotY((prev) => Math.abs(prev - nry) > 0.05 ? nry : prev);
      setRotZ((prev) => Math.abs(prev - nrz) > 0.05 ? nrz : prev);
      setScaleX((prev) => Math.abs(prev - nsx) > 0.001 ? nsx : prev);
      setScaleY((prev) => Math.abs(prev - nsy) > 0.001 ? nsy : prev);
      setScaleZ((prev) => Math.abs(prev - nsz) > 0.001 ? nsz : prev);
    }, transformMode !== 'none' ? 60 : 200);

    return () => clearInterval(interval);
  }, [selectedTargetNode, anim.playing, transformMode]);

  // Detect scene hierarchy on mount or model viewer change
  useEffect(() => {
    const mv = document.getElementById('mv') as any;
    if (mv) {
      const nodes = inspectAnimatableNodes(mv);
      setAnimatableNodes(nodes);
    }
  }, [config]);

  // Handle Imported Baked Animation Playback & Scrubbing
  useEffect(() => {
    const mv: any = document.getElementById('mv');
    if (!mv) return;
    if (isImportedActive && clipName) {
      mv.animationName = clipName;
      if (anim.playing) {
        mv.play();
      } else {
        mv.pause();
        if (typeof anim.time === 'number' && Number.isFinite(anim.time)) {
          mv.currentTime = anim.time;
        }
      }
    }
  }, [clipName, anim.playing, anim.time, isImportedActive]);

  const handleCreateClip = (newClip: CustomAnimationClip) => {
    onUpdateConfig((c) => ({
      ...c,
      animation: {
        ...c.animation,
        activeClipId: newClip.id,
        activeClipType: 'created',
        clip: newClip.name,
        playing: false,
        time: 0,
        markIn: 0,
        markOut: newClip.duration || 4,
        createdClips: [...(c.animation.createdClips || []), newClip],
      },
    }));
    showToast(`Created animation: "${newClip.name}"`);
  };

  const handleDeleteActiveClip = () => {
    if (!activeCreatedClip) return;
    const clipId = activeCreatedClip.id;
    const clipName = activeCreatedClip.name;
    onUpdateConfig((c) => {
      const remaining = (c.animation?.createdClips || []).filter((x) => x.id !== clipId);
      const nextActive = remaining[0] || null;
      return {
        ...c,
        animation: {
          ...c.animation,
          activeClipId: nextActive ? nextActive.id : null,
          activeClipType: nextActive ? 'created' : undefined,
          clip: nextActive ? nextActive.name : null,
          playing: false,
          time: 0,
          createdClips: remaining,
        },
      };
    });
    const mv = document.getElementById('mv') as any;
    if (mv) {
      resetModelTransforms(mv);
      if (mv.pause) mv.pause();
    }
    showToast(`Deleted animation: "${clipName}"`);
  };

  // Deleting an *imported* (baked-in glTF) animation can't remove it from
  // the model file itself, so instead it's hidden from the Left Panel /
  // this inspector via deletedImportedClips and stopped if it was playing.
  const handleDeleteImportedClip = () => {
    if (!clipName) return;
    const deletedName = clipName;
    onUpdateConfig((c) => {
      const deletedImportedClips = Array.from(
        new Set([...(c.animation?.deletedImportedClips || []), deletedName])
      );
      const wasActive = c.animation?.clip === deletedName;
      return {
        ...c,
        animation: {
          ...c.animation,
          deletedImportedClips,
          ...(wasActive
            ? { clip: null, activeClipId: null, activeClipType: undefined, playing: false }
            : {}),
        },
      };
    });
    const mv = document.getElementById('mv') as any;
    if (mv && mv.animationName === deletedName) {
      if (mv.pause) mv.pause();
    }
    showToast(`Animation "${deletedName}" deleted`);
  };

  const handleUpdateActiveClip = (updater: (prev: CustomAnimationClip) => CustomAnimationClip) => {
    if (!activeCreatedClip) return;
    onUpdateConfig((c) => {
      const updatedCreatedClips = (c.animation?.createdClips || []).map((clip) =>
        clip.id === activeCreatedClip.id ? updater(clip) : clip
      );
      return {
        ...c,
        animation: {
          ...c.animation,
          createdClips: updatedCreatedClips,
        },
      };
    });
  };

  useEffect(() => {
    const t = Math.max(0, Math.min(activeCreatedClip?.duration || 4, anim.time || 0));
    setRecordTime(t.toFixed(2));
  }, [anim.time, activeCreatedClip?.duration]);

  const handleAddAllTransformKeyframes = () => {
    if (!activeCreatedClip) return;
    const maxDur = activeCreatedClip.duration || 4;
    const parsed = parseFloat(recordTime);
    const rawTime = Number.isFinite(parsed) ? parsed : (anim.time || 0);
    const time = Math.max(0, Math.min(maxDur, Number(rawTime.toFixed(2))));
    const targetNode = animatableNodes.find((n) => n.id === selectedTargetNode) || { name: selectedTargetNode, type: 'model' };

    handleUpdateActiveClip((prev) => {
      let tracks = [...prev.tracks];

      // Position Track
      let posTrack = tracks.find((t) => t.targetNodeId === selectedTargetNode && t.property === 'position');
      if (!posTrack) {
        posTrack = {
          id: `trk_pos_${Date.now()}`,
          targetType: (targetNode.type as any) || 'model',
          targetNodeId: selectedTargetNode,
          targetName: targetNode.name,
          property: 'position',
          keyframes: [],
        };
        tracks.push(posTrack);
      }
      posTrack.keyframes = [
        ...posTrack.keyframes.filter((k) => Math.abs(k.time - time) > 0.05),
        { id: `kf_pos_${Date.now()}`, time, value: { x: posX, y: posY, z: posZ }, easing: 'easeAuto' as EasingType },
      ].sort((a, b) => a.time - b.time);

      // Rotation Track
      let rotTrack = tracks.find((t) => t.targetNodeId === selectedTargetNode && t.property === 'rotation');
      if (!rotTrack) {
        rotTrack = {
          id: `trk_rot_${Date.now()}`,
          targetType: (targetNode.type as any) || 'model',
          targetNodeId: selectedTargetNode,
          targetName: targetNode.name,
          property: 'rotation',
          keyframes: [],
        };
        tracks.push(rotTrack);
      }
      rotTrack.keyframes = [
        ...rotTrack.keyframes.filter((k) => Math.abs(k.time - time) > 0.05),
        { id: `kf_rot_${Date.now()}`, time, value: { x: rotX, y: rotY, z: rotZ }, easing: 'easeAuto' as EasingType },
      ].sort((a, b) => a.time - b.time);

      // Scale Track
      let scaleTrack = tracks.find((t) => t.targetNodeId === selectedTargetNode && t.property === 'scale');
      if (!scaleTrack) {
        scaleTrack = {
          id: `trk_scale_${Date.now()}`,
          targetType: (targetNode.type as any) || 'model',
          targetNodeId: selectedTargetNode,
          targetName: targetNode.name,
          property: 'scale',
          keyframes: [],
        };
        tracks.push(scaleTrack);
      }
      scaleTrack.keyframes = [
        ...scaleTrack.keyframes.filter((k) => Math.abs(k.time - time) > 0.05),
        { id: `kf_scale_${Date.now()}`, time, value: { x: scaleX, y: scaleY, z: scaleZ }, easing: 'easeAuto' as EasingType },
      ].sort((a, b) => a.time - b.time);

      return { ...prev, tracks };
    });

    const mv = document.getElementById('mv') as any;
    if (mv) {
      applyAnimationEvaluations(mv, activeCreatedClip, time);
    }

    showToast(`Recorded keyframe for ${targetNode.name} at ${time}s`);
  };

  return (
    <div>
      {/* 1. Header */}
      <div className="rp-h">
        <div className="ic">
          <PlayIcon size={14} />
        </div>
        <div style={{ flex: 1 }}>
          <h3>Animation</h3>
          <div className="t">Timeline & Keyframes</div>
        </div>
      </div>

      <div className="rp-b">
        {/* Quick Step-by-Step Guide & 1-Click Presets */}
        {!isImportedActive && activeCreatedClip && (
          <div className="grp">

            <div className="gh" style={{ marginBottom: '6px' }}>Quick Presets</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
              <button
                type="button"
                className="btn btn-sec"
                style={{ fontSize: '11px', height: '28px', justifyContent: 'center' }}
                onClick={() => {
                  const mv = document.getElementById('mv') as any;
                  if (mv) resetModelTransforms(mv);
                  const dur = activeCreatedClip.duration || 6;
                  const preset = createTurntableClip({ duration: dur, easing: 'linear', loop: true });
                  onUpdateConfig((c) => ({
                    ...c,
                    animation: {
                      ...c.animation,
                      playing: true,
                      time: 0,
                      loop: true,
                      pingPong: false,
                      playbackType: 'loop',
                      markIn: 0,
                      markOut: dur,
                      createdClips: (c.animation?.createdClips || []).map((clip) =>
                        clip.id === activeCreatedClip.id
                          ? { ...preset, id: clip.id, name: clip.name, fps: 60, playbackType: 'loop', markIn: 0, markOut: dur }
                          : clip
                      ),
                    },
                  }));
                  showToast('Playing smooth 360° Turntable');
                }}
              >
                360° Turntable
              </button>
              <button
                type="button"
                className="btn btn-sec"
                style={{ fontSize: '11px', height: '28px', justifyContent: 'center' }}
                onClick={() => {
                  const mv = document.getElementById('mv') as any;
                  if (mv) resetModelTransforms(mv);
                  const dur = activeCreatedClip.duration || 4;
                  const preset = createExplodeClip({ duration: dur, easing: 'easeInOut' });
                  onUpdateConfig((c) => ({
                    ...c,
                    animation: {
                      ...c.animation,
                      playing: true,
                      time: 0,
                      loop: true,
                      pingPong: true,
                      playbackType: 'pingpong',
                      markIn: 0,
                      markOut: dur,
                      createdClips: (c.animation?.createdClips || []).map((clip) =>
                        clip.id === activeCreatedClip.id
                          ? { ...preset, id: clip.id, name: clip.name, fps: 60, playbackType: 'pingpong', markIn: 0, markOut: dur }
                          : clip
                      ),
                    },
                  }));
                  showToast('Playing smooth Explode View');
                }}
              >
                Explode View
              </button>
            </div>
          </div>
        )}

        {/* 2. Keyframe Object Transformations */}
        {!isImportedActive && activeCreatedClip && (
          <div className="grp">
            <div className="gh">Record Keyframe Transforms</div>

            <div style={{ marginBottom: '10px' }}>
              <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ink-2, #57534A)', display: 'block', marginBottom: '4px' }}>
                Target Object / Part
              </label>
              <select
                value={selectedTargetNode}
                onChange={(e) => setSelectedTargetNode(e.target.value)}
                style={{
                  width: '100%',
                  padding: '6px 24px 6px 8px',
                  fontSize: '12px',
                  borderRadius: '6px',
                  border: '1px solid var(--line, #E5E0D6)',
                  backgroundColor: '#ffffff',
                  color: 'var(--ink, #16150F)',
                }}
              >
                <option value="root">Entire Model (Root)</option>
                <option value="camera">Camera Orbit</option>
                <option value="scene">Scene Explode</option>
                {animatableNodes
                  .filter((n) => n.type === 'mesh' || n.type === 'group' || n.type === 'bone')
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
              </select>
            </div>

            {/* Viewport Gizmo Mode — drag in the 3D viewport to transform the
                target object; fields below track it live. "None" restores
                normal camera orbit. */}
            {selectedTargetNode !== 'camera' && selectedTargetNode !== 'scene' && (
              <div style={{ marginBottom: '12px' }}>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ink-2, #57534A)', display: 'block', marginBottom: '4px' }}>
                  Viewport Drag Tool
                </label>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {([
                    { id: 'none', label: 'Orbit' },
                    { id: 'translate', label: 'Move' },
                    { id: 'rotate', label: 'Rotate' },
                    { id: 'scale', label: 'Scale' },
                  ] as { id: AnimTransformMode; label: string }[]).map((m) => {
                    const active = transformMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        // Single click selects; clicking the active tool again
                        // (or double-clicking any tool) turns it off -> 'none'.
                        onClick={() => setTransformMode(active ? 'none' : m.id)}
                        onDoubleClick={() => setTransformMode('none')}
                        style={{
                          flex: 1,
                          padding: '5px 0',
                          borderRadius: '5px',
                          border: `1px solid ${active ? 'var(--accent, #C05621)' : 'var(--line, #E5E0D6)'}`,
                          background: active ? 'var(--accent, #C05621)' : '#ffffff',
                          color: active ? '#ffffff' : 'var(--ink-2, #57534A)',
                          fontSize: '11px',
                          fontWeight: active ? 600 : 400,
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                        title={
                          m.id === 'none'
                            ? 'Normal camera orbit'
                            : `Drag in the viewport to ${m.label.toLowerCase()} the target — the values below update automatically`
                        }
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
                {transformMode !== 'none' && (
                  <div style={{ fontSize: '10.5px', color: 'var(--accent, #C05621)', marginTop: '5px' }}>
                    Drag on the model to {transformMode === 'translate' ? 'move' : transformMode}. Camera orbit is paused.
                  </div>
                )}
              </div>
            )}

            {/* Transform Inputs */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
              {/* Position */}
              <div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ink-2, #57534A)', marginBottom: '4px' }}>
                  Position (X, Y, Z)
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="0"
                    value={posX}
                    onChange={(e) => setPosX(Number(e.target.value))}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      width: '100%',
                      height: '28px',
                      padding: '0 6px',
                      fontSize: '11.5px',
                      borderRadius: '5px',
                      border: '1px solid var(--line, #E5E0D6)',
                      background: '#ffffff',
                      color: 'var(--ink, #16150F)',
                      outline: 'none',
                    }}
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="0"
                    value={posY}
                    onChange={(e) => setPosY(Number(e.target.value))}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      width: '100%',
                      height: '28px',
                      padding: '0 6px',
                      fontSize: '11.5px',
                      borderRadius: '5px',
                      border: '1px solid var(--line, #E5E0D6)',
                      background: '#ffffff',
                      color: 'var(--ink, #16150F)',
                      outline: 'none',
                    }}
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="0"
                    value={posZ}
                    onChange={(e) => setPosZ(Number(e.target.value))}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      width: '100%',
                      height: '28px',
                      padding: '0 6px',
                      fontSize: '11.5px',
                      borderRadius: '5px',
                      border: '1px solid var(--line, #E5E0D6)',
                      background: '#ffffff',
                      color: 'var(--ink, #16150F)',
                      outline: 'none',
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleResetPosition}
                    style={{
                      width: '28px',
                      height: '28px',
                      minWidth: '28px',
                      borderRadius: '5px',
                      border: '1px solid var(--accent, #C05621)',
                      background: '#ffffff',
                      color: 'var(--accent, #C05621)',
                      display: 'grid',
                      placeItems: 'center',
                      cursor: 'pointer',
                      padding: 0,
                      transition: 'all var(--fast)',
                    }}
                    title="Reset Position (0, 0, 0)"
                  >
                    <RotateCwIcon size={12} />
                  </button>
                </div>
              </div>

              {/* Rotation */}
              <div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ink-2, #57534A)', marginBottom: '4px' }}>
                  Rotation (X, Y, Z)
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <input
                    type="number"
                    placeholder="0"
                    value={rotX}
                    onChange={(e) => setRotX(Number(e.target.value))}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      width: '100%',
                      height: '28px',
                      padding: '0 6px',
                      fontSize: '11.5px',
                      borderRadius: '5px',
                      border: '1px solid var(--line, #E5E0D6)',
                      background: '#ffffff',
                      color: 'var(--ink, #16150F)',
                      outline: 'none',
                    }}
                  />
                  <input
                    type="number"
                    placeholder="0"
                    value={rotY}
                    onChange={(e) => setRotY(Number(e.target.value))}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      width: '100%',
                      height: '28px',
                      padding: '0 6px',
                      fontSize: '11.5px',
                      borderRadius: '5px',
                      border: '1px solid var(--line, #E5E0D6)',
                      background: '#ffffff',
                      color: 'var(--ink, #16150F)',
                      outline: 'none',
                    }}
                  />
                  <input
                    type="number"
                    placeholder="0"
                    value={rotZ}
                    onChange={(e) => setRotZ(Number(e.target.value))}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      width: '100%',
                      height: '28px',
                      padding: '0 6px',
                      fontSize: '11.5px',
                      borderRadius: '5px',
                      border: '1px solid var(--line, #E5E0D6)',
                      background: '#ffffff',
                      color: 'var(--ink, #16150F)',
                      outline: 'none',
                    }}
                  />
                  <div style={{ width: '28px', minWidth: '28px' }} />
                </div>
              </div>

              {/* Scale */}
              <div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ink-2, #57534A)', marginBottom: '4px' }}>
                  Scale (X, Y, Z)
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="1"
                    value={scaleX}
                    onChange={(e) => handleScaleChange('x', Number(e.target.value))}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      width: '100%',
                      height: '28px',
                      padding: '0 6px',
                      fontSize: '11.5px',
                      borderRadius: '5px',
                      border: '1px solid var(--line, #E5E0D6)',
                      background: '#ffffff',
                      color: 'var(--ink, #16150F)',
                      outline: 'none',
                    }}
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="1"
                    value={scaleY}
                    onChange={(e) => handleScaleChange('y', Number(e.target.value))}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      width: '100%',
                      height: '28px',
                      padding: '0 6px',
                      fontSize: '11.5px',
                      borderRadius: '5px',
                      border: '1px solid var(--line, #E5E0D6)',
                      background: '#ffffff',
                      color: 'var(--ink, #16150F)',
                      outline: 'none',
                    }}
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="1"
                    value={scaleZ}
                    onChange={(e) => handleScaleChange('z', Number(e.target.value))}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      width: '100%',
                      height: '28px',
                      padding: '0 6px',
                      fontSize: '11.5px',
                      borderRadius: '5px',
                      border: '1px solid var(--line, #E5E0D6)',
                      background: '#ffffff',
                      color: 'var(--ink, #16150F)',
                      outline: 'none',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setIsScaleLocked((prev) => !prev)}
                    style={{
                      width: '28px',
                      height: '28px',
                      minWidth: '28px',
                      borderRadius: '5px',
                      border: isScaleLocked ? '1px solid var(--accent, #C05621)' : '1px solid var(--line, #E5E0D6)',
                      background: isScaleLocked ? 'var(--accent-bg, #FBEEE5)' : '#ffffff',
                      color: isScaleLocked ? 'var(--accent, #C05621)' : 'var(--ink-2, #57534A)',
                      display: 'grid',
                      placeItems: 'center',
                      cursor: 'pointer',
                      padding: 0,
                      transition: 'all var(--fast)',
                    }}
                    title={isScaleLocked ? 'Proportional scaling locked (Click to unlock)' : 'Uniform scaling unlocked (Click to lock)'}
                  >
                    <LinkIcon size={12} />
                  </button>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  height: '32px',
                  padding: '0 8px',
                  borderRadius: '6px',
                  border: '1px solid var(--line, #E5E0D6)',
                  backgroundColor: '#ffffff',
                  flexShrink: 0,
                }}
                title="Keyframe time in seconds"
              >
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={activeCreatedClip?.duration || 4}
                  aria-label="Keyframe time in seconds"
                  value={recordTime}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRecordTime(val);
                    const n = parseFloat(val);
                    const maxDur = activeCreatedClip?.duration || 4;
                    if (Number.isFinite(n) && n >= 0 && n <= maxDur) {
                      onUpdateConfig((c) => ({
                        ...c,
                        animation: { ...c.animation, time: Number(n.toFixed(2)) },
                      }));
                    }
                  }}
                  onBlur={() => {
                    const maxDur = activeCreatedClip?.duration || 4;
                    const n = parseFloat(recordTime);
                    const clamped = Number.isFinite(n) ? Math.max(0, Math.min(maxDur, n)) : (anim.time || 0);
                    setRecordTime(clamped.toFixed(2));
                    onUpdateConfig((c) => ({
                      ...c,
                      animation: { ...c.animation, time: Number(clamped.toFixed(2)) },
                    }));
                  }}
                  style={{
                    width: '54px',
                    height: '24px',
                    padding: '0 2px',
                    border: 'none',
                    background: 'transparent',
                    fontFamily: "'Space Mono', monospace",
                    fontSize: '12px',
                    textAlign: 'right',
                    outline: 'none',
                  }}
                />
                <span style={{ fontSize: '11.5px', color: 'var(--ink-3)', fontFamily: "'Space Mono', monospace" }}>s</span>
              </div>
              <button
                type="button"
                className="btn btn-pri"
                style={{ flex: 1, fontSize: '11.5px', height: '32px', justifyContent: 'center', gap: '5px', whiteSpace: 'nowrap' }}
                onClick={handleAddAllTransformKeyframes}
              >
                <span>+ Record Keyframe</span>
              </button>
            </div>
          </div>
        )}

        {/* 4. Clip Duration & Speed Settings */}
        {activeCreatedClip && (
          <div className="grp">
            <div className="gh">Clip Properties</div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px' }}>Total Duration</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <input
                    type="number"
                    min="1"
                    max="120"
                    value={activeCreatedClip.duration}
                    onChange={(e) =>
                      handleUpdateActiveClip((c) => ({
                        ...c,
                        duration: Math.max(1, Number(e.target.value)),
                        markOut: Math.max(1, Number(e.target.value)),
                      }))
                    }
                    style={{ width: '60px', padding: '3px 6px', fontSize: '12px', textAlign: 'right' }}
                  />
                  <span style={{ fontSize: '12px', color: 'var(--ink-3)' }}>sec</span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px' }}>Speed Multiplier</span>
                <select
                  value={anim.speed || 1}
                  onChange={(e) =>
                    onUpdateConfig((c) => ({
                      ...c,
                      animation: { ...c.animation, speed: Number(e.target.value) },
                    }))
                  }
                  style={{ padding: '3px 24px 3px 8px', fontSize: '11.5px', borderRadius: '4px', border: '1px solid var(--line)', backgroundColor: '#ffffff' }}
                >
                  <option value={0.25}>0.25x</option>
                  <option value={0.5}>0.5x</option>
                  <option value={1}>1.0x (Normal)</option>
                  <option value={1.5}>1.5x</option>
                  <option value={2}>2.0x</option>
                </select>
              </div>

              {/* Export Video Button */}
              {onOpenExportVideo && (
                <button
                  type="button"
                  className="btn btn-sec"
                  style={{ width: '100%', fontSize: '11.5px', height: '30px', justifyContent: 'center', gap: '5px', marginTop: '4px' }}
                  onClick={onOpenExportVideo}
                >
                  <CameraIcon size={13} />
                  <span>Export</span>
                </button>
              )}

              <button
                type="button"
                className="btn btn-sec"
                style={{
                  width: '100%',
                  fontSize: '11.5px',
                  height: '30px',
                  justifyContent: 'center',
                  gap: '5px',
                  marginTop: '4px',
                  color: '#ef4444',
                  borderColor: '#fca5a5',
                }}
                onClick={handleDeleteActiveClip}
              >
                <TrashIcon size={13} />
                <span>Delete</span>
              </button>
            </div>
          </div>
        )}

        {/* Imported (baked-in glTF) animation controls */}
        {isImportedActive && clipName && (() => {
          const mv = document.getElementById('mv') as any;
          const importedDuration = mv && mv.animationName === clipName && typeof mv.duration === 'number'
            ? mv.duration
            : null;
          const isPlaying = !!anim.playing;
          return (
            <div className="grp">
              <div className="gh">Imported Animation</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink, #16150F)' }}>{clipName}</span>
                  {importedDuration !== null && (
                    <span style={{ fontSize: '11.5px', color: 'var(--ink-3)' }}>{importedDuration.toFixed(2)}s</span>
                  )}
                </div>

                <button
                  type="button"
                  className="btn btn-sec"
                  style={{ width: '100%', fontSize: '11.5px', height: '30px', justifyContent: 'center', gap: '5px' }}
                  onClick={() =>
                    onUpdateConfig((c) => ({
                      ...c,
                      animation: {
                        ...c.animation,
                        activeClipType: 'imported',
                        clip: clipName,
                        playing: !isPlaying,
                      },
                    }))
                  }
                >
                  {isPlaying ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>

                {onOpenExportVideo && (
                  <button
                    type="button"
                    className="btn btn-sec"
                    style={{ width: '100%', fontSize: '11.5px', height: '30px', justifyContent: 'center', gap: '5px' }}
                    onClick={onOpenExportVideo}
                  >
                    <CameraIcon size={13} />
                    <span>Export</span>
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-sec"
                  style={{
                    width: '100%',
                    fontSize: '11.5px',
                    height: '30px',
                    justifyContent: 'center',
                    gap: '5px',
                    color: '#ef4444',
                    borderColor: '#fca5a5',
                  }}
                  onClick={handleDeleteImportedClip}
                >
                  <TrashIcon size={13} />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          );
        })()}

        {!activeCreatedClip && !isImportedActive && (
          <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--ink-3)' }}>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink-2)', marginBottom: '6px' }}>
              No Animation Applied
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--ink-3)', marginBottom: '16px', lineHeight: 1.5 }}>
              Model is in its rest pose. Create a clip or add keyframes to animate.
            </div>
            <button
              type="button"
              className="btn btn-pri"
              style={{ margin: '0 auto', fontSize: '12px', height: '32px', gap: '6px' }}
              onClick={() => setIsCreateModalOpen(true)}
            >
              <PlusIcon size={13} />
              <span>Create Animation</span>
            </button>
          </div>
        )}
      </div>

      {/* Create Animation Modal */}
      <CreateAnimationModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreate={handleCreateClip}
      />
    </div>
  );
};

