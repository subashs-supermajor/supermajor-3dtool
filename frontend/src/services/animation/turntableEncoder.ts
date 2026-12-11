import {
  BufferTarget,
  CanvasSource,
  MovOutputFormat,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  WebMOutputFormat,
  getFirstEncodableVideoCodec,
  type VideoCodec,
} from 'mediabunny';

/**
 * Frame-by-frame video encoding for the 360° turntable (WebCodecs, muxed by
 * Mediabunny). Unlike MediaRecorder, which records a canvas in real time and
 * silently drops frames whenever the encoder can't keep up (large
 * resolutions, slower machines), every rendered frame is encoded with its
 * exact timestamp, so the video always holds the full, smooth turn.
 */

export type TurntableFormat = 'webm' | 'mp4' | 'mov';

export interface TurntableEncoding {
  ext: TurntableFormat;
  codec: VideoCodec;
}

const CODECS: Record<TurntableFormat, VideoCodec[]> = {
  mp4: ['avc', 'hevc', 'vp9', 'av1'],
  mov: ['avc', 'hevc'],
  webm: ['vp9', 'vp8', 'av1'],
};

/**
 * The format and codec this browser can encode at this size: the requested
 * format, else WebM. Null when frame-by-frame encoding isn't available at all
 * (no WebCodecs), in which case the caller records with MediaRecorder.
 */
export async function pickTurntableEncoding(
  format: TurntableFormat,
  width: number,
  height: number
): Promise<TurntableEncoding | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  const order: TurntableFormat[] =
    format === 'mov' ? ['mov', 'mp4', 'webm'] : format === 'mp4' ? ['mp4', 'webm'] : ['webm'];
  for (const ext of order) {
    try {
      const codec = await getFirstEncodableVideoCodec(CODECS[ext], { width, height });
      if (codec) return { ext, codec };
    } catch {}
  }
  return null;
}

export interface EncodeTurntableOptions {
  /** The canvas every frame is drawn onto (its size is the video's size). */
  canvas: HTMLCanvasElement;
  fps: number;
  totalFrames: number;
  /** Draws frame `index` (0-based) onto `canvas`. */
  drawFrame: (index: number) => void;
  isCancelled: () => boolean;
  onProgress?: (framesDone: number) => void;
}

/** Encodes the turntable. Resolves to null when cancelled part-way. */
export async function encodeTurntable(
  encoding: TurntableEncoding,
  { canvas, fps, totalFrames, drawFrame, isCancelled, onProgress }: EncodeTurntableOptions
): Promise<{ blob: Blob; ext: TurntableFormat } | null> {
  const output = new Output({
    format:
      encoding.ext === 'mp4'
        ? new Mp4OutputFormat({ fastStart: 'in-memory' })
        : encoding.ext === 'mov'
          ? new MovOutputFormat({ fastStart: 'in-memory' })
          : new WebMOutputFormat(),
    target: new BufferTarget(),
  });
  const source = new CanvasSource(canvas, { codec: encoding.codec, quality: QUALITY_HIGH, keyFrameInterval: 1 });
  output.addVideoTrack(source, { frameRate: fps });

  try {
    await output.start();
    for (let i = 0; i < totalFrames; i++) {
      if (isCancelled()) {
        await output.cancel();
        return null;
      }
      drawFrame(i);
      // Waits for the encoder when it falls behind (backpressure).
      await source.add(i / fps, 1 / fps);
      onProgress?.(i + 1);
      // Lets the page paint EVERY frame, so the on-screen preview turns
      // smoothly (even at 4K, where frames take longer) and Stop stays responsive.
      await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
    }
    await output.finalize();
  } catch (err) {
    if (output.state !== 'finalized' && output.state !== 'canceled') await output.cancel().catch(() => {});
    throw err;
  }

  const buffer = (output.target as BufferTarget).buffer;
  if (!buffer) throw new Error('The video encoder produced no data');
  return { blob: new Blob([buffer], { type: output.format.mimeType }), ext: encoding.ext };
}
