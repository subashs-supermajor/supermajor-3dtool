import type { CustomAnimationClip } from '../types';

/**
 * The default "Animation 1" clip: one full turn of the whole model.
 * Plain data with no three.js import, so the store can use it at start-up
 * without pulling the 3D library into the login and dashboard pages.
 */
export function createDefaultVectaryClip(name: string = 'Animation 1', duration: number = 4): CustomAnimationClip {
  return {
    id: `anim_vec_${Date.now()}`,
    name,
    type: 'custom',
    duration,
    fps: 30,
    loop: true,
    speed: 1,
    markIn: 0,
    markOut: duration,
    playbackType: 'single',
    tracks: [
      {
        id: `trk_master_rot_${Date.now()}`,
        targetType: 'model',
        targetNodeId: 'root',
        targetName: 'Entire Model',
        property: 'rotation',
        keyframes: [
          { id: `kf_start_${Date.now()}`, time: 0, value: { x: 0, y: 0, z: 0 }, easing: 'easeAuto' },
          { id: `kf_end_${Date.now() + 1}`, time: duration, value: { x: 0, y: 360, z: 0 }, easing: 'easeAuto' },
        ],
      },
    ],
  };
}
