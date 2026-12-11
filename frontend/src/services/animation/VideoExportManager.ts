import { CustomAnimationClip, SceneConfig } from '../../types';
import { AnimationManager } from './AnimationManager';

export interface VideoExportOptions {
  resolution: '1920x1080' | '1280x720' | '1080x1080' | '1080x1920' | '720x720';
  format: 'webm' | 'mp4';
  fps: number; // 24, 30, 60
  quality: 'high' | 'medium' | 'low'; // bitrate 10M, 5M, 2.5M
}

export interface VideoExportProgress {
  stage: 'preparing' | 'rendering' | 'finalizing' | 'ready' | 'error';
  message: string;
  percent: number; // 0 to 100
  currentFrame?: number;
  totalFrames?: number;
}

export interface VideoExportResult {
  blob: Blob;
  url: string;
  filename: string;
  duration: number;
  width: number;
  height: number;
}

export class VideoExportManager {
  /**
   * Check if video recording is supported in the current browser
   */
  static isRecordingSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof HTMLCanvasElement !== 'undefined' &&
      'captureStream' in HTMLCanvasElement.prototype &&
      typeof window.MediaRecorder !== 'undefined'
    );
  }

  /**
   * Determine the best supported mimeType for the requested format
   */
  static getSupportedMimeType(preferredFormat: 'webm' | 'mp4'): { mimeType: string; ext: string } {
    if (typeof MediaRecorder === 'undefined') {
      return { mimeType: 'video/webm', ext: 'webm' };
    }

    if (preferredFormat === 'mp4') {
      const mp4Candidates = [
        'video/mp4;codecs=avc1',
        'video/mp4;codecs=h264',
        'video/mp4',
      ];
      for (const t of mp4Candidates) {
        if (MediaRecorder.isTypeSupported(t)) {
          return { mimeType: t, ext: 'mp4' };
        }
      }
    }

    // Fallback or preferred WebM candidates
    const webmCandidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    for (const t of webmCandidates) {
      if (MediaRecorder.isTypeSupported(t)) {
        return { mimeType: t, ext: 'webm' };
      }
    }

    return { mimeType: 'video/webm', ext: 'webm' };
  }

  /**
   * Parse resolution string into width and height numbers
   */
  static parseResolution(res: VideoExportOptions['resolution']): { width: number; height: number } {
    const [w, h] = res.split('x').map((n) => parseInt(n, 10));
    return { width: w || 1920, height: h || 1080 };
  }

  /**
   * Get bitrate in bps based on quality setting
   */
  static getBitrate(quality: VideoExportOptions['quality']): number {
    switch (quality) {
      case 'high':
        return 10_000_000; // 10 Mbps
      case 'medium':
        return 5_000_000; // 5 Mbps
      case 'low':
      default:
        return 2_500_000; // 2.5 Mbps
    }
  }

  /**
   * Generate clean descriptive filename for video file
   */
  static generateFilename(modelName: string, clipName: string, ext: string): string {
    const cleanModel = (modelName || '3d_model').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
    const cleanClip = (clipName || 'animation').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
    const dateStr = new Date().toISOString().split('T')[0];
    return `${cleanModel}_${cleanClip}_${dateStr}.${ext}`;
  }

  /**
   * Main Video Recording & Rendering Routine (Deterministic step-by-step frame capture)
   */
  static async exportVideo(
    modelViewer: any,
    clip: CustomAnimationClip,
    config: SceneConfig,
    options: VideoExportOptions,
    onProgress: (progress: VideoExportProgress) => void
  ): Promise<VideoExportResult> {
    if (!this.isRecordingSupported()) {
      throw new Error('Video export is not supported in this browser. Please use a modern browser such as Chrome, Edge, or Firefox.');
    }

    if (!modelViewer) {
      throw new Error('Unable to load the 3D model for video export.');
    }

    if (!clip) {
      throw new Error('No animation clip selected for export.');
    }

    const duration = clip.duration || 4;
    const fps = options.fps || 30;
    const totalFrames = Math.max(1, Math.ceil(duration * fps));
    const { width, height } = this.parseResolution(options.resolution);
    const { mimeType, ext } = this.getSupportedMimeType(options.format);
    const videoBitsPerSecond = this.getBitrate(options.quality);

    onProgress({
      stage: 'preparing',
      message: 'Preparing video...',
      percent: 0,
      currentFrame: 0,
      totalFrames,
    });

    // 1. Create dedicated offscreen canvas for output rendering
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = width;
    exportCanvas.height = height;
    const ctx = exportCanvas.getContext('2d', { alpha: false, willReadFrequently: false });
    if (!ctx) {
      throw new Error('Failed to create 2D canvas context for video recording.');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Background fill color matching stage mode
    const isDark = config.scene?.mode === 'dark';
    const bgColor = isDark ? '#16150f' : '#f5f4f0';

    // 2. Setup MediaStream from export canvas
    const stream = (exportCanvas as any).captureStream ? exportCanvas.captureStream(fps) : null;
    if (!stream) {
      throw new Error('Canvas stream capture is not supported.');
    }

    const recordedChunks: Blob[] = [];
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond,
      });
    } catch {
      // Fallback without explicit mimeType
      recorder = new MediaRecorder(stream, {
        videoBitsPerSecond,
      });
    }

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    // 3. Find source WebGL canvas from model-viewer
    const getSourceCanvas = (): HTMLCanvasElement | null => {
      if (!modelViewer) return null;
      return (
        modelViewer.shadowRoot?.querySelector('canvas') ||
        modelViewer.querySelector('canvas') ||
        null
      );
    };

    const sourceCanvas = getSourceCanvas();
    if (!sourceCanvas) {
      throw new Error('Unable to access 3D WebGL viewport canvas.');
    }

    // Start recorder
    recorder.start();

    // Helper to draw a single frame to offscreen export canvas
    const renderFrame = (srcCanvas: HTMLCanvasElement) => {
      // Fill background
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, width, height);

      // Maintain aspect ratio and center image on export canvas
      const srcW = srcCanvas.width;
      const srcH = srcCanvas.height;
      const srcAspect = srcW / srcH;
      const targetAspect = width / height;

      let drawW = width;
      let drawH = height;
      let offX = 0;
      let offY = 0;

      if (srcAspect > targetAspect) {
        drawW = width;
        drawH = width / srcAspect;
        offY = (height - drawH) / 2;
      } else {
        drawH = height;
        drawW = height * srcAspect;
        offX = (width - drawW) / 2;
      }

      ctx.drawImage(srcCanvas, offX, offY, drawW, drawH);
    };

    // 4. Deterministic Frame-by-Frame Loop
    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      const frameTime = (frameIdx / totalFrames) * duration;

      // Deterministically apply animation at exact timestamp
      AnimationManager.applyClip(modelViewer, clip, frameTime);

      // Trigger jumpCameraToGoal if camera moved
      if (typeof modelViewer.jumpCameraToGoal === 'function') {
        modelViewer.jumpCameraToGoal();
      }

      // Small tick to ensure WebGL pipeline renders the frame
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          setTimeout(resolve, Math.max(12, Math.floor(1000 / fps / 2)));
        });
      });

      // Capture source canvas onto export canvas
      const currentSrcCanvas = getSourceCanvas() || sourceCanvas;
      renderFrame(currentSrcCanvas);

      // Report progress
      const percent = Math.min(98, Math.round(((frameIdx + 1) / totalFrames) * 100));
      onProgress({
        stage: 'rendering',
        message: `Rendering video...`,
        percent,
        currentFrame: frameIdx + 1,
        totalFrames,
      });
    }

    // 5. Finalize Recording
    onProgress({
      stage: 'finalizing',
      message: 'Finalizing video...',
      percent: 99,
      currentFrame: totalFrames,
      totalFrames,
    });

    // Stop recorder and wait for final blob
    const videoBlob = await new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        try {
          const finalBlob = new Blob(recordedChunks, { type: recorder.mimeType || mimeType });
          resolve(finalBlob);
        } catch (err) {
          reject(err);
        }
      };
      recorder.onerror = (e) => reject(e);
      recorder.stop();
    });

    const videoUrl = URL.createObjectURL(videoBlob);
    const filename = this.generateFilename(config.scene?.mode || '3d_model', clip.name, ext);

    onProgress({
      stage: 'ready',
      message: 'Video ready',
      percent: 100,
      currentFrame: totalFrames,
      totalFrames,
    });

    return {
      blob: videoBlob,
      url: videoUrl,
      filename,
      duration,
      width,
      height,
    };
  }

  /**
   * Trigger direct browser download of the video file
   */
  static saveVideoFile(blobOrUrl: Blob | string, filename: string) {
    const url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
