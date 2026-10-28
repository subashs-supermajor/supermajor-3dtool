/**
 * Lighter copies of heavy models for Android's AR viewer (Google Scene Viewer).
 *
 * Scene Viewer runs inside the Google app with tight limits — recommended
 * ≤ 100,000 triangles, ≤ 10 MB, textures ≤ 2048 px, and the validator rejects
 * files over 15 MB (developers.google.com/ar/develop/scene-viewer). Above that
 * the Google app can crash outright ("Google keeps stopping"), even though the
 * same model renders fine in the in-page 3D viewer.
 *
 * At publish time each model is checked; only when it exceeds a limit is a
 * simplified copy produced for AR. The 3D viewer keeps the full-quality file.
 * Heavy dependencies (glTF-Transform, meshoptimizer wasm) are loaded only here,
 * via dynamic import from the publish path.
 */
import { WebIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, dedup, prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

export const SCENE_VIEWER_LIMITS = {
  maxTriangles: 100_000,
  /** Aim below the limit so rounding in the simplifier can't push us over. */
  targetTriangles: 90_000,
  maxBytes: 10 * 1024 * 1024,
  maxTexture: 2048,
};

export interface ArCopy {
  blob: Blob;
  originalTriangles: number;
  triangles: number;
  originalBytes: number;
  bytes: number;
}

const TRIANGLES = 4;

/** Rendered triangle count: a mesh used by several nodes is drawn several times. */
export const countTriangles = (doc: Document): number => {
  let total = 0;
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== TRIANGLES) continue;
      const idx = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      total += Math.floor((idx ? idx.getCount() : pos ? pos.getCount() : 0) / 3);
    }
  }
  return total;
};

const largestTexture = (doc: Document): number =>
  doc
    .getRoot()
    .listTextures()
    .reduce((m, t) => Math.max(m, ...(t.getSize() || [0, 0])), 0);

/** Downscale any texture larger than `max` px (keeps aspect and format). */
const capTextures = async (doc: Document, max: number): Promise<void> => {
  for (const tex of doc.getRoot().listTextures()) {
    const size = tex.getSize();
    const image = tex.getImage();
    const mime = tex.getMimeType();
    if (!size || !image || (mime !== 'image/png' && mime !== 'image/jpeg')) continue;
    const [w, h] = size;
    if (Math.max(w, h) <= max) continue;
    const scale = max / Math.max(w, h);
    const bitmap = await createImageBitmap(new Blob([image as BlobPart], { type: mime }));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, mime, 0.9));
    if (out) tex.setImage(new Uint8Array(await out.arrayBuffer()));
  }
};

const read = (io: WebIO, bytes: Uint8Array) => io.readBinary(bytes);

/**
 * A lighter copy of `glb` that fits Scene Viewer's limits, or null when the
 * original already fits (or can't be processed — the original is then used).
 */
export async function makeArCopy(glb: Blob): Promise<ArCopy | null> {
  try {
    const bytes = new Uint8Array(await glb.arrayBuffer());
    const io = new WebIO().registerExtensions(ALL_EXTENSIONS);
    const original = await read(io, bytes);
    const originalTriangles = countTriangles(original);
    const tooManyTriangles = originalTriangles > SCENE_VIEWER_LIMITS.maxTriangles;
    const texturesTooBig = largestTexture(original) > SCENE_VIEWER_LIMITS.maxTexture;
    const fileTooBig = bytes.byteLength > SCENE_VIEWER_LIMITS.maxBytes;
    if (!tooManyTriangles && !texturesTooBig && !fileTooBig) return null;

    let doc = original;
    if (tooManyTriangles || fileTooBig) {
      await MeshoptSimplifier.ready;
      const target = Math.min(originalTriangles, SCENE_VIEWER_LIMITS.targetTriangles);
      const ratio = Math.min(1, (target / Math.max(1, originalTriangles)) * 0.95);
      // The simplifier stops early once its error budget is spent; widen the
      // budget step by step until the triangle limit is met.
      for (const error of [0.001, 0.005, 0.02, 0.06]) {
        const attempt = await read(io, bytes);
        await attempt.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error }), dedup(), prune());
        doc = attempt;
        if (countTriangles(attempt) <= SCENE_VIEWER_LIMITS.maxTriangles) break;
      }
    }

    await capTextures(doc, SCENE_VIEWER_LIMITS.maxTexture);
    let out = await io.writeBinary(doc);
    if (out.byteLength > SCENE_VIEWER_LIMITS.maxBytes) {
      // Still heavy: textures are usually the rest of the weight.
      await capTextures(doc, 1024);
      out = await io.writeBinary(doc);
    }

    return {
      blob: new Blob([out as BlobPart], { type: 'model/gltf-binary' }),
      originalTriangles,
      triangles: countTriangles(doc),
      originalBytes: bytes.byteLength,
      bytes: out.byteLength,
    };
  } catch (err) {
    console.warn('[arOptimize] could not make a lighter AR copy; AR will use the original file:', err);
    return null;
  }
}
