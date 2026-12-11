import React, { useState, useRef, useEffect, useCallback } from 'react';
import { timelineOpened, timelineClosed } from '../../../utils/timelinePlayback';
import {
  SceneConfig,
  CustomAnimationClip,
  AnimationTrack,
  AnimationKeyframe,
  EasingType,
  SelectionTarget,
} from '../../../types';
import {
  PlayIcon,
  PauseIcon,
  PlusIcon,
  BoxIcon,
  CameraIcon,
  LayersIcon,
  TrashIcon,
  CopyIcon,
  RotateCwIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  CloseIcon,
  SparklesIcon,
} from '../../icons';
import {
  AnimatableNodeInfo,
  inspectAnimatableNodes,
  createDefaultVectaryClip,
  invertAnimationClip,
  duplicateAnimationClip,
  scaleKeyframesProportionally,
  applyAnimationEvaluations,
  resetModelTransforms,
} from '../../../utils/animationEngine';
import { useStore } from '../../../state/store';

interface BottomTimelineProps {
  config: SceneConfig;
  availableAnimations: string[];
  animatableNodes?: AnimatableNodeInfo[];
  onUpdateConfig: (updater: (prev: SceneConfig) => SceneConfig) => void;
  selectedTarget: SelectionTarget;
  onSelectTarget: (target: SelectionTarget) => void;
  onClose?: () => void;
  onSelectKeyframe?: (kf: { trackId: string; keyframeId: string; time: number; easing?: EasingType; value: any }) => void;
  onOpenExportVideo?: () => void;
}

export const BottomTimeline: React.FC<BottomTimelineProps> = ({
  config,
  availableAnimations,
  animatableNodes = [],
  onUpdateConfig,
  selectedTarget,
  onSelectTarget,
  onClose,
  onSelectKeyframe,
  onOpenExportVideo,
}) => {
  const { showToast } = useStore();

  // Timeline Container Height State (Resizable)
  const [timelineHeight, setTimelineHeight] = useState<number>(185);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const isResizingRef = useRef<boolean>(false);
  const startYRef = useRef<number>(0);
  const startHeightRef = useRef<number>(185);

  // Tab Rename State
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [editingTabName, setEditingTabName] = useState<string>('');
  const [activeTabMenuId, setActiveTabMenuId] = useState<string | null>(null);

  // Timeline Display Controls
  const [timelineScale, setTimelineScale] = useState<number>(100); // 10%, 50%, 100%, 200%, 500%, 1000%
  const [isMasterGroupExpanded, setIsMasterGroupExpanded] = useState<boolean>(false);
  const [selectedKeyframeId, setSelectedKeyframeId] = useState<string | null>(null);
  const [showInfoTooltip, setShowInfoTooltip] = useState<boolean>(false);

  // Master Handlers Dragging State
  const [isDraggingMasterStart, setIsDraggingMasterStart] = useState<boolean>(false);
  const [isDraggingMasterEnd, setIsDraggingMasterEnd] = useState<boolean>(false);
  const [isDraggingPlayhead, setIsDraggingPlayhead] = useState<boolean>(false);
  const [isDraggingMarkIn, setIsDraggingMarkIn] = useState<boolean>(false);
  const [isDraggingMarkOut, setIsDraggingMarkOut] = useState<boolean>(false);
  const [draggingKeyframe, setDraggingKeyframe] = useState<{ trackId: string; kfId: string } | null>(null);

  const [snapToFrame, setSnapToFrame] = useState<boolean>(true);
  const playheadRef = useRef<HTMLDivElement>(null);
  const timecodeRef = useRef<HTMLSpanElement>(null);

  const rulerRef = useRef<HTMLDivElement>(null);
  const trackAreaRef = useRef<HTMLDivElement>(null);

  const anim = config.animation || {
    clip: null,
    playing: false,
    speed: 1,
    loop: true,
    createdClips: [],
  };

  const allClips: CustomAnimationClip[] = anim.createdClips || [];
  const defaultClip = createDefaultVectaryClip('Animation 1', 4);
  const createdClips: CustomAnimationClip[] = allClips.length > 0 ? allClips : [defaultClip];
  const activeClip: CustomAnimationClip | null =
    createdClips.find((c) => c.id === anim.activeClipId || c.name === anim.clip) || createdClips[0] || null;

  // Tell the 3D stage that this timeline is driving playback.
  useEffect(() => {
    timelineOpened();
    return () => timelineClosed();
  }, []);

  useEffect(() => {
    if (anim.activeClipType === 'imported') return;
    if (allClips.length === 0) {
      onUpdateConfig((c) => ({
        ...c,
        animation: {
          ...c.animation,
          activeClipId: defaultClip.id,
          activeClipType: 'created',
          clip: defaultClip.name,
          playing: false,
          time: 0,
          createdClips: [defaultClip],
          markIn: 0,
          markOut: defaultClip.duration || 4,
          playbackType: 'single',
        },
      }));
    }
  }, [allClips.length, anim.activeClipType]);

  const currentTime = anim.time || 0;
  const [displayPlayheadTime, setDisplayPlayheadTime] = useState<number>(currentTime);
  const livePlayheadTimeRef = useRef<number>(currentTime);

  useEffect(() => {
    if (!anim.playing) {
      const t = typeof anim.time === 'number' ? anim.time : 0;
      livePlayheadTimeRef.current = t;
      setDisplayPlayheadTime(t);
    }
  }, [anim.time, anim.playing]);

  const clipDuration = activeClip?.duration || 4;
  const markIn = activeClip?.markIn ?? anim.markIn ?? 0;
  const markOut = activeClip?.markOut ?? anim.markOut ?? clipDuration;
  const playbackType = activeClip?.playbackType || anim.playbackType || (activeClip?.pingPong ? 'pingpong' : activeClip?.loop ? 'loop' : 'single');

  // Store volatile playback state in refs — prevents re-triggering the RAF effect on every frame
  const activeClipRef = useRef(activeClip);
  const playbackParamsRef = useRef({ markIn, markOut, speed: anim.speed || 1, playbackType });

  useEffect(() => {
    activeClipRef.current = activeClip;
    playbackParamsRef.current = {
      markIn: activeClip?.markIn ?? anim.markIn ?? 0,
      markOut: activeClip?.markOut ?? anim.markOut ?? (activeClip?.duration || 4),
      speed: anim.speed || activeClip?.speed || 1,
      playbackType: activeClip?.playbackType || anim.playbackType || (activeClip?.pingPong ? 'pingpong' : activeClip?.loop ? 'loop' : 'single'),
    };
  });

  const formatTimecode = (sec: number) => {
    const clamped = Math.max(0, sec);
    const mins = Math.floor(clamped / 60);
    const secs = Math.floor(clamped % 60);
    const frames = Math.floor((clamped % 1) * 30);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
  };

  // Dedicated 60fps Playhead Slider & 3D Transform RAF Loop
  // Deps are ONLY stable primitives — no arrays, no objects — to prevent infinite re-run
  useEffect(() => {
    if (!anim.playing || !activeClip) return;

    let animFrame: number;
    let lastTime = performance.now();
    let localTime = livePlayheadTimeRef.current;
    let direction: 1 | -1 = 1;
    let lastThrottledStateUpdate = performance.now();

    const { markIn: mi, markOut: mo } = playbackParamsRef.current;
    if (localTime >= mo) localTime = mi;
    livePlayheadTimeRef.current = localTime;

    const mv = document.getElementById('mv') as any;
    const maxRuler = Math.max(8, Math.ceil((activeClip.duration || 4) + 2));

    const syncPlayheadDom = (t: number) => {
      if (playheadRef.current) {
        const pct = Math.max(0, Math.min(100, (t / maxRuler) * 100));
        playheadRef.current.style.left = `${pct}%`;
      }
      if (timecodeRef.current) {
        timecodeRef.current.textContent = formatTimecode(t);
      }
    };

    const loop = (now: number) => {
      const clip = activeClipRef.current;
      if (!clip) { animFrame = requestAnimationFrame(loop); return; }

      const { markIn: curMarkIn, markOut: curMarkOut, speed, playbackType: curPlaybackType } = playbackParamsRef.current;
      const deltaSec = (now - lastTime) / 1000;
      lastTime = now;

      localTime += deltaSec * speed * direction;

      if (direction === 1 && localTime >= curMarkOut) {
        if (curPlaybackType === 'pingpong') {
          localTime = curMarkOut;
          direction = -1;
        } else if (curPlaybackType === 'loop') {
          localTime = curMarkIn;
        } else {
          localTime = curMarkOut;
          livePlayheadTimeRef.current = curMarkOut;
          syncPlayheadDom(curMarkOut);
          Promise.resolve().then(() => {
            setDisplayPlayheadTime(curMarkOut);
            onUpdateConfig((c) => ({
              ...c,
              animation: { ...c.animation, playing: false, time: curMarkOut },
            }));
          });
          if (mv) applyAnimationEvaluations(mv, clip, curMarkOut);
          return;
        }
      } else if (direction === -1 && localTime <= curMarkIn) {
        if (curPlaybackType === 'pingpong') {
          localTime = curMarkIn;
          direction = 1;
        } else {
          localTime = curMarkIn;
        }
      }

      // Update DOM directly at 60fps without triggering React re-renders
      livePlayheadTimeRef.current = localTime;
      syncPlayheadDom(localTime);

      // Evaluate 3D model transforms in real-time
      if (mv) applyAnimationEvaluations(mv, clip, localTime);

      // Throttle the config state update to avoid choking React scheduler
      if (now - lastThrottledStateUpdate > 100) {
        lastThrottledStateUpdate = now;
        const t = Number(localTime.toFixed(2));
        onUpdateConfig((c) => ({
          ...c,
          animation: { ...c.animation, time: t },
        }));
      }

      animFrame = requestAnimationFrame(loop);
    };

    animFrame = requestAnimationFrame(loop);

    return () => {
      if (animFrame) cancelAnimationFrame(animFrame);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim.playing, anim.activeClipId]);

  // Compute maximum visible time range on the ruler (always shows at least 8s or clipDuration + padding)
  const maxRulerTime = Math.max(8, Math.ceil(clipDuration + 2));

  // Determine tick spacing based on timelineScale
  const getTickInterval = () => {
    if (timelineScale <= 10) return 0.1;
    if (timelineScale <= 50) return 0.25;
    if (timelineScale <= 100) return 0.5;
    if (timelineScale <= 200) return 1.0;
    return 2.0;
  };

  const tickInterval = getTickInterval();
  const rulerTicks: number[] = [];
  for (let t = 0; t <= maxRulerTime; t += tickInterval) {
    rulerTicks.push(Number(t.toFixed(2)));
  }

  // Helper to convert time in seconds to percentage along the ruler
  const timeToPercent = (time: number) => {
    return Math.max(0, Math.min(100, (time / maxRulerTime) * 100));
  };

  // Helper to convert clientX to seconds along ruler (with optional 30fps frame snapping)
  const clientXToTime = (clientX: number) => {
    if (!rulerRef.current) return 0;
    const rect = rulerRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const raw = ratio * maxRulerTime;
    if (snapToFrame) {
      return Number((Math.round(raw * 30) / 30).toFixed(3));
    }
    return Number(raw.toFixed(2));
  };

  // Master Handlers: Find first keyframe time and last keyframe time
  const allKeyframeTimes: number[] = [];
  (activeClip?.tracks || []).forEach((t) => {
    t.keyframes?.forEach((k) => allKeyframeTimes.push(k.time));
  });
  const firstKfTime = allKeyframeTimes.length > 0 ? Math.min(...allKeyframeTimes) : 0;
  const lastKfTime = allKeyframeTimes.length > 0 ? Math.max(...allKeyframeTimes) : clipDuration;

  // Master Group Left and Width in %
  const masterStartPercent = timeToPercent(firstKfTime);
  const masterEndPercent = timeToPercent(lastKfTime);
  const masterWidthPercent = Math.max(0.5, masterEndPercent - masterStartPercent);

  const handleKeyframeEasing = (easing: EasingType) => {
    if (!activeClip) return;
    if (selectedKeyframeId) {
      onUpdateConfig((c) => ({
        ...c,
        animation: {
          ...c.animation,
          createdClips: (c.animation?.createdClips || []).map((clip) =>
            activeClip && clip.id === activeClip.id
              ? {
                  ...clip,
                  tracks: (clip.tracks || []).map((t) => ({
                    ...t,
                    keyframes: (t.keyframes || []).map((k) =>
                      k.id === selectedKeyframeId ? { ...k, easing } : k
                    ),
                  })),
                }
              : clip
          ),
        },
      }));
      showToast(`Keyframe interpolation set to ${easing}`);
    } else {
      // If no single keyframe is selected, update all keyframes in active clip
      onUpdateConfig((c) => ({
        ...c,
        animation: {
          ...c.animation,
          createdClips: (c.animation?.createdClips || []).map((clip) =>
            activeClip && clip.id === activeClip.id
              ? {
                  ...clip,
                  tracks: (clip.tracks || []).map((t) => ({
                    ...t,
                    keyframes: (t.keyframes || []).map((k) => ({ ...k, easing })),
                  })),
                }
              : clip
          ),
        },
      }));
      showToast(`Applied ${easing} interpolation to all keyframes`);
    }
  };

  // Find currently selected keyframe's easing or track default
  const selectedKfEasing = (() => {
    if (!selectedKeyframeId || !activeClip) return 'easeAuto';
    for (const t of activeClip.tracks || []) {
      const kf = (t.keyframes || []).find((k) => k.id === selectedKeyframeId);
      if (kf?.easing) return kf.easing;
    }
    return 'easeAuto';
  })();

  // Playhead & Real-time Scrubbing
  const handleSeek = (newTime: number) => {
    const clamped = Math.max(0, Math.min(maxRulerTime, newTime));
    livePlayheadTimeRef.current = clamped;
    setDisplayPlayheadTime(clamped);
    onUpdateConfig((c) => ({
      ...c,
      animation: {
        ...c.animation,
        time: clamped,
      },
    }));

    // Apply live 3D transform update
    const mv = document.getElementById('mv') as any;
    if (mv && activeClip) {
      applyAnimationEvaluations(mv, activeClip, clamped);
    }
  };

  // Toggle Play / Pause
  const handleTogglePlay = () => {
    if (!activeClip) {
      showToast('No animation clip to play');
      return;
    }
    const nextPlaying = !anim.playing;
    const currentLive = Number(livePlayheadTimeRef.current.toFixed(2));

    if (nextPlaying) {
      const startTime = currentLive >= markOut ? markIn : currentLive;
      livePlayheadTimeRef.current = startTime;
      setDisplayPlayheadTime(startTime);
      onUpdateConfig((c) => ({
        ...c,
        animation: {
          ...c.animation,
          playing: true,
          time: startTime,
        },
      }));
    } else {
      // Stay on exact paused time
      setDisplayPlayheadTime(currentLive);
      onUpdateConfig((c) => ({
        ...c,
        animation: {
          ...c.animation,
          playing: false,
          time: currentLive,
        },
      }));
      const mv = document.getElementById('mv') as any;
      if (mv && activeClipRef.current) {
        applyAnimationEvaluations(mv, activeClipRef.current, currentLive);
      }
    }
  };

  // Video-editor keyboard shortcuts: Space (Play/Pause), Left/Right (Frame step), I/O (Mark In/Out)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement | null)?.isContentEditable) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(livePlayheadTimeRef.current - 1 / 30);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSeek(livePlayheadTimeRef.current + 1 / 30);
      } else if (e.key === 'i' || e.key === 'I') {
        const nextIn = Math.min(markOut - 0.1, Number(livePlayheadTimeRef.current.toFixed(2)));
        onUpdateConfig((c) => ({
          ...c,
          animation: { ...c.animation, markIn: nextIn },
        }));
      } else if (e.key === 'o' || e.key === 'O') {
        const nextOut = Math.max(markIn + 0.1, Number(livePlayheadTimeRef.current.toFixed(2)));
        onUpdateConfig((c) => ({
          ...c,
          animation: { ...c.animation, markOut: nextOut },
        }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Jump to Start
  const handleJumpToStart = () => {
    livePlayheadTimeRef.current = markIn;
    setDisplayPlayheadTime(markIn);
    onUpdateConfig((c) => ({
      ...c,
      animation: {
        ...c.animation,
        playing: false,
        time: markIn,
      },
    }));
    const mv = document.getElementById('mv') as any;
    if (mv && activeClip) {
      applyAnimationEvaluations(mv, activeClip, markIn);
    }
  };

  // Handle Playback Type Change
  const handleChangePlaybackType = (type: 'single' | 'loop' | 'pingpong') => {
    const isLoop = type === 'loop' || type === 'pingpong';
    const isPingPong = type === 'pingpong';

    onUpdateConfig((c) => ({
      ...c,
      animation: {
        ...c.animation,
        loop: isLoop,
        pingPong: isPingPong,
        playbackType: type,
        createdClips: (c.animation.createdClips || []).map((clip) =>
          activeClip && clip.id === activeClip.id
            ? { ...clip, loop: isLoop, pingPong: isPingPong, playbackType: type }
            : clip
        ),
      },
    }));
    showToast(`Playback type set to ${type.charAt(0).toUpperCase() + type.slice(1)}`);
  };

  // Add New Animation Tab
  const handleAddTab = () => {
    const newIndex = createdClips.length + 1;
    const newClip = createDefaultVectaryClip(`Animation ${newIndex}`, 4);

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
        markOut: 4,
        createdClips: [...(c.animation.createdClips || []), newClip],
      },
    }));
    showToast(`Created "${newClip.name}"`);
  };

  // Switch Tab
  const handleSwitchTab = (clipId: string) => {
    const target = createdClips.find((c) => c.id === clipId);
    if (!target) return;

    onUpdateConfig((c) => ({
      ...c,
      animation: {
        ...c.animation,
        activeClipId: target.id,
        activeClipType: 'created',
        clip: target.name,
        playing: false,
        time: 0,
        markIn: target.markIn ?? 0,
        markOut: target.markOut ?? target.duration ?? 4,
      },
    }));
  };

  // Rename Tab
  const handleSaveTabRename = (clipId: string) => {
    if (!editingTabName.trim()) {
      setEditingTabId(null);
      return;
    }

    onUpdateConfig((c) => ({
      ...c,
      animation: {
        ...c.animation,
        clip: c.animation.activeClipId === clipId ? editingTabName.trim() : c.animation.clip,
        createdClips: (c.animation.createdClips || []).map((clip) =>
          clip.id === clipId ? { ...clip, name: editingTabName.trim() } : clip
        ),
      },
    }));
    setEditingTabId(null);
    showToast('Tab renamed');
  };

  // Duplicate Tab
  const handleDuplicateTab = (clipId: string) => {
    const source = createdClips.find((c) => c.id === clipId);
    if (!source) return;
    const copy = duplicateAnimationClip(source);

    onUpdateConfig((c) => ({
      ...c,
      animation: {
        ...c.animation,
        activeClipId: copy.id,
        clip: copy.name,
        createdClips: [...(c.animation.createdClips || []), copy],
      },
    }));
    setActiveTabMenuId(null);
    showToast(`Duplicated "${source.name}"`);
  };

  // Invert Tab (reverse order of keyframes)
  const handleInvertTab = (clipId: string) => {
    const source = createdClips.find((c) => c.id === clipId);
    if (!source) return;
    const inverted = invertAnimationClip(source);

    onUpdateConfig((c) => ({
      ...c,
      animation: {
        ...c.animation,
        createdClips: (c.animation.createdClips || []).map((clip) =>
          clip.id === clipId ? inverted : clip
        ),
      },
    }));
    setActiveTabMenuId(null);
    showToast(`Inverted keyframes for "${source.name}"`);
  };

  // Delete Tab / Animation
  const handleDeleteTab = (clipId: string) => {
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
    setActiveTabMenuId(null);
    showToast('Animation deleted');
  };

  // Handle Dragging Master End Handler (Scales all keyframes proportionally)
  const handleMasterEndDrag = (e: MouseEvent) => {
    if (!activeClip) return;
    const newTime = clientXToTime(e.clientX);
    if (newTime <= 0.2) return;
    const scaled = scaleKeyframesProportionally(activeClip, clipDuration, newTime);

    onUpdateConfig((c) => ({
      ...c,
      animation: {
        ...c.animation,
        createdClips: (c.animation.createdClips || []).map((clip) =>
          activeClip && clip.id === activeClip.id ? scaled : clip
        ),
      },
    }));
  };

  // Global mouse move & up listeners for resizing and dragging
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      // 1. Resizing Timeline Height
      if (isResizingRef.current) {
        const deltaY = startYRef.current - e.clientY;
        const nextHeight = Math.max(120, Math.min(420, startHeightRef.current + deltaY));
        setTimelineHeight(nextHeight);
        return;
      }

      // 2. Dragging Playhead
      if (isDraggingPlayhead) {
        handleSeek(clientXToTime(e.clientX));
        return;
      }

      // 3. Dragging Master Handler End
      if (isDraggingMasterEnd) {
        handleMasterEndDrag(e);
        return;
      }

      // 4. Dragging Mark In
      if (isDraggingMarkIn) {
        const newIn = Math.max(0, Math.min(markOut - 0.2, clientXToTime(e.clientX)));
        onUpdateConfig((c) => ({
          ...c,
          animation: {
            ...c.animation,
            markIn: newIn,
            createdClips: (c.animation.createdClips || []).map((clip) =>
              activeClip && clip.id === activeClip.id ? { ...clip, markIn: newIn } : clip
            ),
          },
        }));
        return;
      }

      // 5. Dragging Mark Out
      if (isDraggingMarkOut) {
        const newOut = Math.max(markIn + 0.2, Math.min(maxRulerTime, clientXToTime(e.clientX)));
        onUpdateConfig((c) => ({
          ...c,
          animation: {
            ...c.animation,
            markOut: newOut,
            createdClips: (c.animation.createdClips || []).map((clip) =>
              activeClip && clip.id === activeClip.id ? { ...clip, markOut: newOut } : clip
            ),
          },
        }));
        return;
      }

      // 6. Dragging a specific Keyframe
      if (draggingKeyframe) {
        const newKfTime = Math.max(0, Math.min(maxRulerTime, clientXToTime(e.clientX)));
        onUpdateConfig((c) => ({
          ...c,
          animation: {
            ...c.animation,
            createdClips: (c.animation.createdClips || []).map((clip) => {
              if (!activeClip || clip.id !== activeClip.id) return clip;
              return {
                ...clip,
                tracks: (clip.tracks || []).map((t) => {
                  if (t.id !== draggingKeyframe.trackId) return t;
                  return {
                    ...t,
                    keyframes: (t.keyframes || []).map((k) =>
                      k.id === draggingKeyframe.kfId ? { ...k, time: newKfTime } : k
                    ),
                  };
                }),
              };
            }),
          },
        }));
      }
    };

    const handleMouseUp = () => {
      isResizingRef.current = false;
      setIsDraggingPlayhead(false);
      setIsDraggingMasterStart(false);
      setIsDraggingMasterEnd(false);
      setIsDraggingMarkIn(false);
      setIsDraggingMarkOut(false);
      setDraggingKeyframe(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [
    isDraggingPlayhead,
    isDraggingMasterEnd,
    isDraggingMarkIn,
    isDraggingMarkOut,
    draggingKeyframe,
    activeClip,
    clipDuration,
    markIn,
    markOut,
    maxRulerTime,
  ]);

  // Handle Resize Top Drag Handle
  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    isResizingRef.current = true;
    startYRef.current = e.clientY;
    startHeightRef.current = timelineHeight;
  };

  // Add Keyframe on Track
  const handleAddKeyframeOnTrack = (trackId: string, time: number) => {
    onUpdateConfig((c) => ({
      ...c,
      animation: {
        ...c.animation,
        createdClips: (c.animation.createdClips || []).map((clip) => {
          if (!activeClip || clip.id !== activeClip.id) return clip;
          return {
            ...clip,
            tracks: (clip.tracks || []).map((t) => {
              if (t.id !== trackId) return t;
              const exists = (t.keyframes || []).some((k) => Math.abs(k.time - time) < 0.05);
              if (exists) return t;

              let defaultValue: any = { x: 0, y: 0, z: 0 };
              if (t.property.includes('rotation')) defaultValue = { x: 0, y: 180, z: 0 };
              if (t.property.includes('scale')) defaultValue = { x: 1, y: 1, z: 1 };
              if (t.property === 'scene.explode') defaultValue = 50;
              if (t.property === 'camera.orbit') defaultValue = '45deg 75deg 115%';

              const newKf: AnimationKeyframe = {
                id: `kf_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                time: Number(time.toFixed(2)),
                value: defaultValue,
                easing: 'easeAuto',
              };

              return {
                ...t,
                keyframes: [...(t.keyframes || []), newKf].sort((a, b) => a.time - b.time),
              };
            }),
          };
        }),
      },
    }));
    showToast(`Keyframe added at ${time.toFixed(1)}s`);
  };

  // Delete Keyframe
  const handleDeleteKeyframe = (trackId: string, kfId: string) => {
    onUpdateConfig((c) => ({
      ...c,
      animation: {
        ...c.animation,
        createdClips: (c.animation.createdClips || []).map((clip) => {
          if (!activeClip || clip.id !== activeClip.id) return clip;
          return {
            ...clip,
            tracks: (clip.tracks || []).map((t) =>
              t.id === trackId
                ? { ...t, keyframes: (t.keyframes || []).filter((k) => k.id !== kfId) }
                : t
            ),
          };
        }),
      },
    }));
    setSelectedKeyframeId(null);
    showToast('Keyframe deleted');
  };

  // Change Keyframe Interpolation Easing
  const handleChangeEasing = (trackId: string, kfId: string, easing: EasingType) => {
    onUpdateConfig((c) => ({
      ...c,
      animation: {
        ...c.animation,
        createdClips: (c.animation.createdClips || []).map((clip) => {
          if (!activeClip || clip.id !== activeClip.id) return clip;
          return {
            ...clip,
            tracks: (clip.tracks || []).map((t) =>
              t.id === trackId
                ? {
                    ...t,
                    keyframes: (t.keyframes || []).map((k) =>
                      k.id === kfId ? { ...k, easing } : k
                    ),
                  }
                : t
            ),
          };
        }),
      },
    }));
    showToast(`Interpolation set to ${easing}`);
  };

  if (isMinimized) {
    return (
      <div
        style={{
          height: '32px',
          background: 'rgba(255, 255, 255, 0.95)',
          backdropFilter: 'blur(12px)',
          borderTop: '1px solid var(--line, #e2e0db)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 16px',
          zIndex: 70,
          fontFamily: "'Inter', sans-serif",
          boxShadow: '0 -4px 16px rgba(0,0,0,0.05)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={handleTogglePlay}
            style={{
              background: 'var(--accent, #C05621)',
              color: '#ffffff',
              border: 'none',
              borderRadius: '4px',
              width: '22px',
              height: '22px',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
            }}
          >
            {anim.playing ? <PauseIcon size={12} /> : <PlayIcon size={12} />}
          </button>
          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--accent, #C05621)' }}>
            {activeClip?.name || 'No Animation'}
          </span>
          {activeClip && (
            <span style={{ fontSize: '11px', color: 'var(--ink-3, #888)' }}>
              ({currentTime.toFixed(2)}s / {clipDuration.toFixed(2)}s)
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--ink-2, #555)',
            cursor: 'pointer',
            fontSize: '11.5px',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            fontWeight: 500,
          }}
        >
          <ChevronUpIcon size={14} /> Expand Timeline
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        height: `${timelineHeight}px`,
        minHeight: '120px',
        maxHeight: '420px',
        width: '100%',
        background: '#ffffff',
        borderTop: '1px solid var(--line, #e2e0db)',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        zIndex: 70,
        userSelect: 'none',
        fontFamily: "'Inter', sans-serif",
        boxShadow: '0 -6px 24px rgba(0,0,0,0.06)',
      }}
      onClick={() => setActiveTabMenuId(null)}
    >
      {/* Top Resize Drag Handle */}
      <div
        onMouseDown={handleResizeStart}
        style={{
          position: 'absolute',
          top: '-4px',
          left: 0,
          right: 0,
          height: '8px',
          cursor: 'ns-resize',
          zIndex: 80,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <div
          style={{
            width: '36px',
            height: '3px',
            borderRadius: '2px',
            background: 'rgba(0,0,0,0.2)',
          }}
        />
      </div>

      {/* 1. TOP BAR: Animation Tabs & Controls */}
      <div
        style={{
          height: '36px',
          borderBottom: '1px solid var(--line, #e2e0db)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 12px',
          background: '#faf9f8',
        }}
      >
        {/* Left: Animation Tabs + Add Tab Button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '2px', overflowX: 'auto', height: '100%' }}>
          {createdClips.map((clip) => {
            const isActive = activeClip && clip.id === activeClip.id;
            const isEditing = editingTabId === clip.id;

            return (
              <div
                key={clip.id}
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  height: '100%',
                  padding: '0 14px',
                  cursor: 'pointer',
                  borderBottom: isActive ? '2px solid var(--accent, #C05621)' : '2px solid transparent',
                  background: isActive ? '#ffffff' : 'transparent',
                  color: isActive ? 'var(--accent, #C05621)' : 'var(--ink-2, #57534A)',
                  fontWeight: isActive ? 600 : 500,
                  fontSize: '12px',
                  transition: 'all 0.15s ease',
                }}
                onClick={() => handleSwitchTab(clip.id)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingTabId(clip.id);
                  setEditingTabName(clip.name);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setActiveTabMenuId(clip.id);
                }}
              >
                {isEditing ? (
                  <input
                    autoFocus
                    type="text"
                    value={editingTabName}
                    onChange={(e) => setEditingTabName(e.target.value)}
                    onBlur={() => handleSaveTabRename(clip.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveTabRename(clip.id);
                      if (e.key === 'Escape') setEditingTabId(null);
                    }}
                    style={{
                      border: '1px solid var(--accent, #C05621)',
                      borderRadius: '3px',
                      padding: '2px 6px',
                      fontSize: '12px',
                      outline: 'none',
                      width: '100px',
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {clip.name}
                    <span
                      title={`Delete "${clip.name}"`}
                      style={{
                        marginLeft: '4px',
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: '13px',
                        lineHeight: 1,
                        color: 'var(--ink-3, #999)',
                        opacity: isActive ? 0.8 : 0.4,
                        cursor: 'pointer',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.color = '#ef4444')}
                      onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--ink-3, #999)')}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteTab(clip.id);
                      }}
                    >
                      ×
                    </span>
                  </span>
                )}

                {/* Tab Context Menu */}
                {activeTabMenuId === clip.id && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '32px',
                      left: '8px',
                      background: '#ffffff',
                      borderRadius: '8px',
                      boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
                      border: '1px solid var(--line, #e2e0db)',
                      zIndex: 100,
                      minWidth: '140px',
                      padding: '4px 0',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      style={{
                        padding: '6px 12px',
                        border: 'none',
                        background: 'transparent',
                        textAlign: 'left',
                        fontSize: '11.5px',
                        cursor: 'pointer',
                        color: 'var(--ink, #1c1b18)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                      onClick={() => {
                        setEditingTabId(clip.id);
                        setEditingTabName(clip.name);
                        setActiveTabMenuId(null);
                      }}
                    >
                      ✏️ Rename
                    </button>
                    <button
                      type="button"
                      style={{
                        padding: '6px 12px',
                        border: 'none',
                        background: 'transparent',
                        textAlign: 'left',
                        fontSize: '11.5px',
                        cursor: 'pointer',
                        color: 'var(--ink, #1c1b18)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                      onClick={() => handleDuplicateTab(clip.id)}
                    >
                      📋 Duplicate
                    </button>
                    <button
                      type="button"
                      style={{
                        padding: '6px 12px',
                        border: 'none',
                        background: 'transparent',
                        textAlign: 'left',
                        fontSize: '11.5px',
                        cursor: 'pointer',
                        color: 'var(--ink, #1c1b18)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                      onClick={() => handleInvertTab(clip.id)}
                      title="Invert reverses the order of keyframes (mirrored animation)"
                    >
                      🔄 Invert Animation
                    </button>
                    <div style={{ height: '1px', background: 'var(--line, #e2e0db)', margin: '4px 0' }} />
                    <button
                      type="button"
                      style={{
                        padding: '6px 12px',
                        border: 'none',
                        background: 'transparent',
                        textAlign: 'left',
                        fontSize: '11.5px',
                        cursor: 'pointer',
                        color: '#ef4444',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                      onClick={() => handleDeleteTab(clip.id)}
                    >
                      🗑️ Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {/* Add Tab Button '+' */}
          <button
            type="button"
            onClick={handleAddTab}
            style={{
              background: 'transparent',
              border: 'none',
              padding: '0 10px',
              height: '24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: 'var(--ink-2, #6b6860)',
              borderRadius: '4px',
            }}
            title="Add new animation tab"
          >
            <PlusIcon size={14} />
          </button>
        </div>

        {/* Right: Keyframe Interpolation & Scale Dropdown & Helper Info & Minimize */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          {/* Keyframe Interpolation Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ fontSize: '11px', color: 'var(--ink-3, #999)', whiteSpace: 'nowrap' }}>Easing:</span>
            <select
              value={selectedKfEasing}
              onChange={(e) => handleKeyframeEasing(e.target.value as EasingType)}
              style={{
                fontSize: '11px',
                padding: '2px 24px 2px 8px',
                borderRadius: '4px',
                border: '1px solid var(--line, #e2e0db)',
                backgroundColor: '#ffffff',
                color: 'var(--ink, #1c1b18)',
                cursor: 'pointer',
                outline: 'none',
                height: '24px',
              }}
              title="Set keyframe interpolation easing curve"
            >
              <option value="easeAuto">Auto</option>
              <option value="easeInOut">In & Out</option>
              <option value="easeIn">Ease In</option>
              <option value="easeOut">Ease Out</option>
              <option value="linear">Linear</option>
              <option value="constant">Constant</option>
            </select>
          </div>

          {/* Scale Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ fontSize: '11px', color: 'var(--ink-3, #999)' }}>Scale:</span>
            <select
              value={timelineScale}
              onChange={(e) => setTimelineScale(Number(e.target.value))}
              style={{
                fontSize: '11px',
                padding: '2px 24px 2px 8px',
                borderRadius: '4px',
                border: '1px solid var(--line, #e2e0db)',
                backgroundColor: '#ffffff',
                color: 'var(--ink, #1c1b18)',
                cursor: 'pointer',
                outline: 'none',
                height: '24px',
              }}
            >
              <option value={10}>10% (0.01s)</option>
              <option value={50}>50% (0.05s)</option>
              <option value={100}>100% (0.1s)</option>
              <option value={200}>200% (0.2s)</option>
              <option value={500}>500% (0.5s)</option>
              <option value={1000}>1000% (1.0s)</option>
            </select>
          </div>

          {/* Save / Export Video Button */}
          {onOpenExportVideo && (
            <button
              type="button"
              onClick={onOpenExportVideo}
              style={{
                height: '24px',
                padding: '0 8px',
                borderRadius: '4px',
                background: 'var(--accent-bg, #FBEEE5)',
                color: 'var(--accent, #C05621)',
                border: '1px solid var(--accent, #C05621)',
                fontSize: '11px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              title="Save Video / Export Video of animation"
            >
              <span>Save</span>
            </button>
          )}

          {/* Info Help Icon */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onMouseEnter={() => setShowInfoTooltip(true)}
              onMouseLeave={() => setShowInfoTooltip(false)}
              style={{
                width: '20px',
                height: '20px',
                borderRadius: '50%',
                border: '1px solid var(--line, #e2e0db)',
                background: '#fff',
                color: 'var(--ink-2, #6b6860)',
                fontSize: '11px',
                fontWeight: 600,
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
              }}
            >
              i
            </button>

            {showInfoTooltip && (
              <div
                style={{
                  position: 'absolute',
                  top: '26px',
                  right: 0,
                  width: '280px',
                  background: '#1c1b18',
                  color: '#ffffff',
                  padding: '12px',
                  borderRadius: '8px',
                  fontSize: '11px',
                  lineHeight: '1.45',
                  zIndex: 100,
                  boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: '4px', color: 'var(--accent, #C05621)' }}>
                  Animation Timeline Guide
                </div>
                <div>• <strong>Playhead (CTI)</strong>: Drag indicator to preview animation at any point.</div>
                <div>• <strong>Master Handlers</strong>: Drag endpoints on the range line to scale all keyframes proportionally.</div>
                <div>• <strong>Mark In / Out</strong>: Drag [ and ] to limit playback loop range.</div>
                <div>• <strong>Keyframes</strong>: Click to set interpolation (Ease Auto, Ease In/Out, Linear, Constant).</div>
              </div>
            )}
          </div>

          {/* Minimize Button */}
          <button
            type="button"
            onClick={() => setIsMinimized(true)}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--ink-2, #6b6860)',
              cursor: 'pointer',
              padding: '2px',
            }}
            title="Minimize timeline"
          >
            <ChevronDownIcon size={14} />
          </button>

          {/* Close Timeline Button */}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--ink-3, #999)',
                cursor: 'pointer',
                padding: '2px',
              }}
              title="Close animation editor"
            >
              <CloseIcon size={14} />
            </button>
          )}
        </div>
      </div>

      {/* 2. TIMELINE BODY: Left Controls & Right Ruler/Track Area */}
      {!activeClip ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            background: '#faf9f8',
            color: 'var(--ink-2, #57534A)',
          }}
        >
          <div style={{ fontSize: '13px', fontWeight: 600 }}>No animation applied</div>
          <div style={{ fontSize: '11.5px', color: 'var(--ink-3, #888)' }}>
            This model has no animation clips. Click below to add an animation.
          </div>
          <button
            type="button"
            onClick={handleAddTab}
            style={{
              marginTop: '4px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '6px',
              background: 'var(--accent, #C05621)',
              color: '#ffffff',
              border: 'none',
              fontSize: '11.5px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <PlusIcon size={12} /> Add Animation
          </button>
        </div>
      ) : (
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>
        {/* Left Column: Playback Buttons & Playback Mode */}
        <div
          style={{
            width: '180px',
            minWidth: '180px',
            borderRight: '1px solid var(--line, #e2e0db)',
            background: '#ffffff',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            zIndex: 10,
          }}
        >
          {/* Playback Controls Row: Play, Jump to Start, Mode */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {/* Play/Pause */}
            <button
              type="button"
              onClick={handleTogglePlay}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '6px',
                background: anim.playing ? 'var(--accent-h, #A44817)' : 'var(--accent, #C05621)',
                color: '#ffffff',
                border: 'none',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(192, 86, 33, 0.25)',
                transition: 'all 0.15s ease',
              }}
              title={anim.playing ? 'Pause (Space)' : 'Play animation (Space)'}
            >
              {anim.playing ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
            </button>

            {/* Jump to start */}
            <button
              type="button"
              onClick={handleJumpToStart}
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '6px',
                background: 'rgba(0,0,0,0.04)',
                border: '1px solid var(--line, #e2e0db)',
                color: 'var(--ink, #1c1b18)',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
              }}
              title="Jump to start (0s / Mark In)"
            >
              <RotateCwIcon size={13} />
            </button>

            {/* Playback Mode Dropdown: Single / Loop / Ping-pong */}
            <select
              value={playbackType}
              onChange={(e) => handleChangePlaybackType(e.target.value as any)}
              style={{
                flex: 1,
                height: '30px',
                fontSize: '11px',
                fontWeight: 600,
                borderRadius: '6px',
                border: '1px solid var(--line, #e2e0db)',
                backgroundColor: '#ffffff',
                color: 'var(--ink, #1c1b18)',
                padding: '0 24px 0 6px',
                outline: 'none',
                cursor: 'pointer',
              }}
            >
              <option value="single">Single</option>
              <option value="loop">Loop</option>
              <option value="pingpong">Ping-pong</option>
            </select>
          </div>

          {/* Timecode, Frame Step (-1f / +1f) & Snap Toggle */}
          {/* <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
            <span
              ref={timecodeRef}
              style={{
                fontFamily: "'Space Mono', monospace",
                fontSize: '10.5px',
                fontWeight: 600,
                color: 'var(--ink, #1c1b18)',
                background: 'var(--sunken, #f4f3ef)',
                padding: '2px 6px',
                borderRadius: '4px',
                border: '1px solid var(--line, #e2e0db)',
              }}
              title="Current Timecode (MM:SS:FF @ 30fps)"
            >
              {formatTimecode(displayPlayheadTime)}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
              <button
                type="button"
                onClick={() => handleSeek(livePlayheadTimeRef.current - 1 / 30)}
                style={{
                  height: '22px',
                  padding: '0 5px',
                  fontSize: '10px',
                  fontFamily: "'Space Mono', monospace",
                  borderRadius: '4px',
                  border: '1px solid var(--line, #e2e0db)',
                  background: '#ffffff',
                  color: 'var(--ink-2, #57534A)',
                  cursor: 'pointer',
                }}
                title="Previous frame (Left Arrow)"
              >
                -1f
              </button>
              <button
                type="button"
                onClick={() => handleSeek(livePlayheadTimeRef.current + 1 / 30)}
                style={{
                  height: '22px',
                  padding: '0 5px',
                  fontSize: '10px',
                  fontFamily: "'Space Mono', monospace",
                  borderRadius: '4px',
                  border: '1px solid var(--line, #e2e0db)',
                  background: '#ffffff',
                  color: 'var(--ink-2, #57534A)',
                  cursor: 'pointer',
                }}
                title="Next frame (Right Arrow)"
              >
                +1f
              </button>
              <button
                type="button"
                onClick={() => setSnapToFrame((s) => !s)}
                style={{
                  height: '22px',
                  padding: '0 5px',
                  fontSize: '10px',
                  fontWeight: 600,
                  borderRadius: '4px',
                  border: '1px solid var(--line, #e2e0db)',
                  background: snapToFrame ? 'var(--accent-bg, #FBEEE5)' : '#ffffff',
                  color: snapToFrame ? 'var(--accent, #C05621)' : 'var(--ink-3, #999)',
                  cursor: 'pointer',
                }}
                title="Snap keyframes and scrubbing to 30fps frames"
              >
                Snap
              </button>
            </div>
          </div> */}

          {/* Active Model Node Track Summary / Expand button */}
          <div style={{ marginTop: 'auto' }}>
            <button
              type="button"
              onClick={() => setIsMasterGroupExpanded((prev) => !prev)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '5px 8px',
                borderRadius: '4px',
                border: '1px solid var(--line, #e2e0db)',
                background: isMasterGroupExpanded ? 'var(--accent-bg, #FBEEE5)' : '#faf9f8',
                color: isMasterGroupExpanded ? 'var(--accent, #C05621)' : 'var(--ink-2, #57534A)',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <BoxIcon size={12} />
                {isMasterGroupExpanded ? 'Collapse Tracks' : 'Expand Tracks'}
              </span>
              {isMasterGroupExpanded ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}
            </button>
          </div>
        </div>

        {/* Right Column: Time Ruler & Master Group / Track Lanes */}
        <div
          ref={trackAreaRef}
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            overflowX: 'auto',
            position: 'relative',
            background: '#ffffff',
          }}
        >
          {/* A. TIME RULER ROW */}
          <div
            ref={rulerRef}
            onClick={(e) => handleSeek(clientXToTime(e.clientX))}
            style={{
              height: '28px',
              borderBottom: '1px solid var(--line, #e2e0db)',
              position: 'relative',
              cursor: 'pointer',
              background: '#faf9f8',
              userSelect: 'none',
            }}
          >
            {/* Seconds Marks & Ticks */}
            {rulerTicks.map((tickTime) => {
              const isWholeSecond = Math.abs(tickTime - Math.round(tickTime)) < 0.01;
              const leftPercent = timeToPercent(tickTime);

              return (
                <div
                  key={`ruler_${tickTime}`}
                  style={{
                    position: 'absolute',
                    left: `${leftPercent}%`,
                    top: 0,
                    bottom: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    transform: 'translateX(-50%)',
                    pointerEvents: 'none',
                  }}
                >
                  {isWholeSecond && (
                    <span
                      style={{
                        fontSize: '9.5px',
                        color: 'var(--ink-3, #8B857A)',
                        fontFamily: "'Space Mono', monospace",
                        marginBottom: '2px',
                        transform: 'translateX(2px)',
                      }}
                    >
                      {tickTime}s
                    </span>
                  )}
                  <div
                    style={{
                      width: '1px',
                      height: isWholeSecond ? '8px' : '4px',
                      background: isWholeSecond ? 'var(--line-2, #D2CCBF)' : 'var(--line, #E5E0D6)',
                    }}
                  />
                </div>
              );
            })}

            {/* Mark In Indicator '[' */}
            <div
              style={{
                position: 'absolute',
                left: `${timeToPercent(markIn)}%`,
                top: 0,
                bottom: 0,
                width: '8px',
                transform: 'translateX(-50%)',
                cursor: 'ew-resize',
                zIndex: 40,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
                setIsDraggingMarkIn(true);
              }}
              title={`Mark In: ${markIn.toFixed(1)}s (Drag to change playback start)`}
            >
              <div
                style={{
                  width: '3px',
                  height: '14px',
                  background: 'var(--accent, #C05621)',
                  borderRadius: '1px',
                }}
              />
            </div>

            {/* Mark Out Indicator ']' */}
            <div
              style={{
                position: 'absolute',
                left: `${timeToPercent(markOut)}%`,
                top: 0,
                bottom: 0,
                width: '8px',
                transform: 'translateX(-50%)',
                cursor: 'ew-resize',
                zIndex: 40,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
                setIsDraggingMarkOut(true);
              }}
              title={`Mark Out: ${markOut.toFixed(1)}s (Drag to change playback end)`}
            >
              <div
                style={{
                  width: '3px',
                  height: '14px',
                  background: 'var(--accent, #C05621)',
                  borderRadius: '1px',
                }}
              />
            </div>
          </div>

          {/* B. TRACKS & MASTER HANDLER AREA */}
          <div
            style={{
              flex: 1,
              position: 'relative',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {/* Background Grid Lines extending down */}
            {rulerTicks.map((tickTime) => (
              <div
                key={`grid_${tickTime}`}
                style={{
                  position: 'absolute',
                  left: `${timeToPercent(tickTime)}%`,
                  top: 0,
                  bottom: 0,
                  width: '1px',
                  background: 'rgba(0,0,0,0.03)',
                  pointerEvents: 'none',
                }}
              />
            ))}

            {/* 1. MASTER GROUP ROW */}
            <div
              style={{
                height: '44px',
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                borderBottom: '1px solid rgba(0,0,0,0.06)',
                background: 'var(--accent-bg, rgba(192, 86, 33, 0.04))',
              }}
              onDoubleClick={() => setIsMasterGroupExpanded((prev) => !prev)}
            >
              {/* Master Range Line */}
              <div
                style={{
                  position: 'absolute',
                  left: `${masterStartPercent}%`,
                  width: `${masterWidthPercent}%`,
                  height: '4px',
                  background: 'var(--accent, #C05621)',
                  borderRadius: '2px',
                  pointerEvents: 'auto',
                }}
              />

              {/* Start Master Handler (Circle on left) */}
              <div
                style={{
                  position: 'absolute',
                  left: `${masterStartPercent}%`,
                  top: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: '12px',
                  height: '12px',
                  borderRadius: '50%',
                  background: 'var(--accent, #C05621)',
                  border: '2px solid #ffffff',
                  boxShadow: '0 2px 6px rgba(192, 86, 33, 0.35)',
                  cursor: 'ew-resize',
                  zIndex: 30,
                }}
                title={`Start Keyframe (${firstKfTime.toFixed(1)}s)`}
              />

              {/* End Master Handler (Circle on right - Draggable to scale all keyframes proportionally) */}
              <div
                style={{
                  position: 'absolute',
                  left: `${masterEndPercent}%`,
                  top: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: '14px',
                  height: '14px',
                  borderRadius: '50%',
                  background: 'var(--accent, #C05621)',
                  border: '2.5px solid #ffffff',
                  boxShadow: '0 2px 8px rgba(192, 86, 33, 0.4)',
                  cursor: 'ew-resize',
                  zIndex: 30,
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setIsDraggingMasterEnd(true);
                }}
                title={`Master Handler (${lastKfTime.toFixed(1)}s) - Drag to scale all keyframes proportionally`}
              />

              {/* Intermediate Keyframes in Master Group */}
              {allKeyframeTimes
                .filter((t) => Math.abs(t - firstKfTime) > 0.05 && Math.abs(t - lastKfTime) > 0.05)
                .map((kfTime, idx) => (
                  <div
                    key={`master_inter_${idx}`}
                    style={{
                      position: 'absolute',
                      left: `${timeToPercent(kfTime)}%`,
                      top: '50%',
                      transform: 'translate(-50%, -50%) rotate(45deg)',
                      width: '7px',
                      height: '7px',
                      background: 'var(--accent, #C05621)',
                      border: '1px solid #ffffff',
                      zIndex: 25,
                    }}
                  />
                ))}
            </div>

            {/* 2. EXPANDED INDIVIDUAL TRACKS */}
            {isMasterGroupExpanded && (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {(activeClip?.tracks || []).map((track) => (
                  <div
                    key={track.id}
                    style={{
                      height: '38px',
                      position: 'relative',
                      display: 'flex',
                      alignItems: 'center',
                      borderBottom: '1px solid rgba(0,0,0,0.04)',
                    }}
                    onDoubleClick={(e) => {
                      const clickTime = clientXToTime(e.clientX);
                      handleAddKeyframeOnTrack(track.id, clickTime);
                    }}
                  >
                    {/* Track Horizontal Baseline */}
                    <div
                      style={{
                        position: 'absolute',
                        left: 0,
                        right: 0,
                        height: '1px',
                        background: 'rgba(0,0,0,0.08)',
                      }}
                    />

                    {/* Track Keyframes (Diamonds) */}
                    {(track.keyframes || []).map((kf) => {
                      const isSelected = selectedKeyframeId === kf.id;
                      const kfPercent = timeToPercent(kf.time);

                      return (
                        <div
                          key={kf.id}
                          style={{
                            position: 'absolute',
                            left: `${kfPercent}%`,
                            top: '50%',
                            transform: 'translate(-50%, -50%) rotate(45deg)',
                            width: isSelected ? '12px' : '9px',
                            height: isSelected ? '12px' : '9px',
                            background: isSelected ? '#ffffff' : 'var(--accent, #C05621)',
                            border: isSelected ? '2px solid var(--accent, #C05621)' : '1.5px solid #ffffff',
                            boxShadow: isSelected ? '0 0 0 3px rgba(192, 86, 33, 0.3)' : '0 1px 4px rgba(0,0,0,0.2)',
                            cursor: 'grab',
                            zIndex: 35,
                            transition: 'all 0.1s ease',
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedKeyframeId(kf.id);
                            if (onSelectKeyframe) {
                              onSelectKeyframe({
                                trackId: track.id,
                                keyframeId: kf.id,
                                time: kf.time,
                                easing: kf.easing,
                                value: kf.value,
                              });
                            }
                          }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setSelectedKeyframeId(kf.id);
                            setDraggingKeyframe({ trackId: track.id, kfId: kf.id });
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleDeleteKeyframe(track.id, kf.id);
                          }}
                          title={`Keyframe at ${kf.time}s (${kf.easing || 'easeAuto'}). Right-click to delete.`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            {/* 3. CURRENT TIME INDICATOR (PLAYHEAD / CTI) */}
            <div
              ref={playheadRef}
              style={{
                position: 'absolute',
                left: `${timeToPercent(displayPlayheadTime)}%`,
                top: 0,
                bottom: 0,
                width: '2px',
                background: 'var(--accent, #C05621)',
                transform: 'translateX(-50%)',
                zIndex: 50,
                pointerEvents: 'none',
              }}
            >
              {/* Playhead Triangular Handle */}
              <div
                style={{
                  position: 'absolute',
                  top: '-28px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: '12px',
                  height: '14px',
                  background: 'var(--accent, #C05621)',
                  clipPath: 'polygon(0% 0%, 100% 0%, 50% 100%)',
                  cursor: 'ew-resize',
                  pointerEvents: 'auto',
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setIsDraggingPlayhead(true);
                }}
                title={`Playhead: ${displayPlayheadTime.toFixed(2)}s`}
              />
            </div>
          </div>
        </div>
      </div>
    )}
  </div>
);
};
