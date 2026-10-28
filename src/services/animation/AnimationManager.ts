import {
  CustomAnimationClip,
  AnimationTrack,
} from '../../types';
import {
  evaluateTrackValue,
  applyAnimationEvaluations,
  inspectAnimatableNodes,
  AnimatableNodeInfo,
} from '../../utils/animationEngine';

export class AnimationManager {
  static evaluateTrack(track: AnimationTrack, time: number): any {
    return evaluateTrackValue(track, Math.max(0, time));
  }

  static applyClip(modelViewer: any, clip: CustomAnimationClip, time: number) {
    if (!modelViewer || !clip) return;
    const clampedTime = Math.max(0, Math.min(clip.duration || 4, time));
    applyAnimationEvaluations(modelViewer, clip, clampedTime);
  }

  static getAnimatableNodes(modelViewer: any): AnimatableNodeInfo[] {
    return inspectAnimatableNodes(modelViewer);
  }

  static formatTime(seconds: number): string {
    const s = Math.max(0, seconds || 0);
    const mins = Math.floor(s / 60);
    const remainingSecs = (s % 60).toFixed(2);
    const paddedMins = String(mins).padStart(2, '0');
    const [wholeSecs, fracSecs] = remainingSecs.split('.');
    const paddedSecs = String(wholeSecs).padStart(2, '0');
    return `${paddedMins}:${paddedSecs}.${fracSecs || '00'}`;
  }

  static clampTime(time: number, duration: number = 4): number {
    return Math.max(0, Math.min(Math.max(0.1, duration), Number(time) || 0));
  }
}
