/**
 * Download the model being edited, with its editor settings, as a 3D file.
 *
 * The model is first baked with its material / variant settings (the same
 * bake publishing uses), then the export options are applied to the loaded
 * scene and it is written out in the chosen format. When any of the extra
 * options is on (selection only, all UV maps, hidden objects, textures) the
 * result is packed in a ZIP together with its extra files.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';
import { zipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { bakeGlbWithConfig } from '../utils/glbBaker';
import { listedParts } from '../utils/sceneDisplay';
import { MaterialOverride, VariantItem } from '../types';

export type ExportFormat = 'glb' | 'gltf' | 'obj' | 'stl' | 'usdz';

/**
 * textures: the file can hold textures.
 * uvSets: how many UV sets the file can hold (OBJ keeps one, STL none).
 * lossyTextures: the embedded textures can be JPEG, so "Texture quality" applies.
 */
export const EXPORT_FORMATS: Array<{ id: ExportFormat; label: string; textures: boolean; uvSets: number; lossyTextures: boolean }> = [
  { id: 'glb', label: 'GLB', textures: true, uvSets: 4, lossyTextures: true },
  { id: 'gltf', label: 'glTF', textures: true, uvSets: 4, lossyTextures: true },
  { id: 'usdz', label: 'USDZ', textures: true, uvSets: 2, lossyTextures: false },
  { id: 'obj', label: 'OBJ', textures: false, uvSets: 1, lossyTextures: false },
  { id: 'stl', label: 'STL', textures: false, uvSets: 0, lossyTextures: false },
];

/** 'original' keeps each texture's own size; a number is the longest side in px. */
export type TextureSize = 'original' | 4096 | 2048 | 1024 | 512;

export interface ExportOptions {
  format: ExportFormat;
  textureSize: TextureSize;
  /** 10–100. Below 100, textures without transparency are saved as JPEG at this quality. */
  textureQuality: number;
  /** Only the selected part / material (`selectedNames`). */
  selectionOnly: boolean;
  selectedNames: string[];
  /** Keep every UV set, not just the ones the textures use. */
  allUvMaps: boolean;
  /** Include parts hidden in the editor (`hiddenParts`). */
  includeHidden: boolean;
  hiddenParts: string[];
  /** Also save every texture as an image file (in a textures/ folder). */
  exportTextures: boolean;
}

export interface ExportSource {
  model: Blob;
  materials?: MaterialOverride[];
  variant?: VariantItem;
}

/** One file of the export; `path` is relative to the ZIP root. */
export interface ExportFile {
  path: string;
  blob: Blob;
}

/** Whether these options produce a ZIP rather than a single file. */
export const exportNeedsZip = (o: Pick<ExportOptions, 'selectionOnly' | 'allUvMaps' | 'includeHidden' | 'exportTextures'>) =>
  o.selectionOnly || o.allUvMaps || o.includeHidden || o.exportTextures;

const TEXTURE_SLOTS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap',
  'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap',
  'specularColorMap', 'specularIntensityMap', 'transmissionMap', 'thicknessMap', 'iridescenceMap',
] as const;

/** File-name label for each texture slot. */
const SLOT_LABEL: Record<string, string> = {
  map: 'basecolor',
  normalMap: 'normal',
  roughnessMap: 'roughness',
  metalnessMap: 'metalness',
  aoMap: 'ao',
  emissiveMap: 'emissive',
  alphaMap: 'opacity',
  bumpMap: 'bump',
};

const meshMaterials = (mesh: THREE.Mesh): THREE.Material[] =>
  (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).filter(Boolean);

const modelMeshes = (scene: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
};

const removeMeshes = (meshes: THREE.Mesh[]) => {
  for (const m of meshes) m.parent?.remove(m);
};

/** File-system-safe name. */
export const safeFileName = (s: string, fallback = 'model') =>
  (s || '').trim().replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ') || fallback;

interface TexInfo {
  tex: THREE.Texture;
  alpha: boolean;
  /** Material name + slot of its first use, for the file name. */
  material: string;
  slots: Set<string>;
}

function collectTextures(scene: THREE.Object3D): Map<THREE.Texture, TexInfo> {
  const out = new Map<THREE.Texture, TexInfo>();
  for (const mesh of modelMeshes(scene)) {
    for (const mat of meshMaterials(mesh)) {
      for (const slot of TEXTURE_SLOTS) {
        const tex = (mat as any)[slot] as THREE.Texture | null | undefined;
        if (!tex?.image) continue;
        let info = out.get(tex);
        if (!info) {
          info = { tex, alpha: false, material: mat.name || mesh.name || 'material', slots: new Set() };
          out.set(tex, info);
        }
        info.slots.add(slot);
        if (slot === 'alphaMap' || (slot === 'map' && (mat.transparent || mat.alphaTest > 0))) info.alpha = true;
      }
    }
  }
  return out;
}

/** Shrinks textures to the chosen size and marks which ones may be saved as JPEG. */
function prepareTextures(textures: Map<THREE.Texture, TexInfo>, size: TextureSize, quality: number) {
  for (const { tex, alpha } of textures.values()) {
    const src = tex.image as CanvasImageSource & { width: number; height: number };
    const w = src?.width;
    const h = src?.height;
    if (!w || !h) continue;
    if (size !== 'original') {
      const scale = Math.min(1, size / Math.max(w, h));
      if (scale < 1) {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        canvas.getContext('2d')?.drawImage(src, 0, 0, canvas.width, canvas.height);
        tex.image = canvas;
        tex.needsUpdate = true;
      }
    }
    // Below 100%, textures without transparency become JPEG; transparent ones stay PNG.
    if (quality < 100) tex.userData.mimeType = alpha ? 'image/png' : 'image/jpeg';
  }
}

/**
 * Runs an export with JPEG/WebP canvases encoded at `quality` (0–1). The
 * three.js exporters encode their own canvases and don't take a quality.
 */
async function withImageQuality<T>(quality: number | undefined, run: () => Promise<T>): Promise<T> {
  if (quality === undefined) return run();
  const lossy = (type?: string) => type === 'image/jpeg' || type === 'image/webp';
  const origToBlob = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback, type?: string, q?: any) {
    return origToBlob.call(this, cb, type, lossy(type) ? quality : q);
  };
  const Offscreen = (globalThis as any).OffscreenCanvas;
  const origConvert = Offscreen?.prototype?.convertToBlob;
  if (origConvert) {
    Offscreen.prototype.convertToBlob = function (opts?: { type?: string; quality?: number }) {
      return origConvert.call(this, lossy(opts?.type) ? { ...opts, quality } : opts);
    };
  }
  try {
    return await run();
  } finally {
    HTMLCanvasElement.prototype.toBlob = origToBlob;
    if (origConvert) Offscreen.prototype.convertToBlob = origConvert;
  }
}

/** Encodes one texture's (already resized) image as a file. */
async function textureToBlob(info: TexInfo, quality: number): Promise<{ blob: Blob; ext: string } | null> {
  const src = info.tex.image as CanvasImageSource & { width: number; height: number };
  if (!src?.width || !src?.height) return null;
  const canvas = document.createElement('canvas');
  canvas.width = src.width;
  canvas.height = src.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(src, 0, 0);
  const wasJpeg = info.tex.userData?.mimeType === 'image/jpeg';
  const jpeg = !info.alpha && (quality < 100 || wasJpeg);
  const blob = await new Promise<Blob | null>((res) =>
    canvas.toBlob(res, jpeg ? 'image/jpeg' : 'image/png', jpeg ? (quality < 100 ? quality / 100 : 0.92) : undefined)
  );
  return blob ? { blob, ext: jpeg ? 'jpg' : 'png' } : null;
}

/** Saves every texture as textures/<material>_<slot>.<ext>. Returns texture → path. */
async function textureFiles(
  textures: Map<THREE.Texture, TexInfo>,
  quality: number
): Promise<{ files: ExportFile[]; pathOf: Map<THREE.Texture, string> }> {
  const files: ExportFile[] = [];
  const pathOf = new Map<THREE.Texture, string>();
  const used = new Set<string>();
  for (const info of textures.values()) {
    const encoded = await textureToBlob(info, quality);
    if (!encoded) continue;
    const slots = [...info.slots];
    const label =
      info.slots.has('roughnessMap') && info.slots.has('metalnessMap')
        ? 'metallic_roughness'
        : slots.map((s) => SLOT_LABEL[s] || s.replace(/Map$/, '')).join('_');
    const stem = safeFileName(`${info.material}_${label}`, 'texture').replace(/ /g, '_');
    let name = `${stem}.${encoded.ext}`;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${stem}_${i}.${encoded.ext}`;
    used.add(name.toLowerCase());
    const path = `textures/${name}`;
    files.push({ path, blob: encoded.blob });
    pathOf.set(info.tex, path);
  }
  return { files, pathOf };
}

/** A .mtl file for an OBJ export: colours, PBR values and (when saved) texture maps. */
function buildMtl(scene: THREE.Object3D, pathOf: Map<THREE.Texture, string>): string {
  const seen = new Set<THREE.Material>();
  let out = '# Super Major export\n';
  const fmt = (n: number) => (Math.round(n * 10000) / 10000).toString();
  for (const mesh of modelMeshes(scene)) {
    for (const mat of meshMaterials(mesh)) {
      if (seen.has(mat) || !mat.name) continue;
      seen.add(mat);
      const m = mat as THREE.MeshStandardMaterial;
      out += `\nnewmtl ${mat.name}\n`;
      if (m.color) out += `Kd ${fmt(m.color.r)} ${fmt(m.color.g)} ${fmt(m.color.b)}\n`;
      if (m.emissive) out += `Ke ${fmt(m.emissive.r)} ${fmt(m.emissive.g)} ${fmt(m.emissive.b)}\n`;
      out += `d ${fmt(m.opacity ?? 1)}\n`;
      if (typeof m.roughness === 'number') out += `Pr ${fmt(m.roughness)}\n`;
      if (typeof m.metalness === 'number') out += `Pm ${fmt(m.metalness)}\n`;
      const ref = (tex: THREE.Texture | null | undefined) => (tex ? pathOf.get(tex) : undefined);
      const lines: Array<[string, THREE.Texture | null | undefined]> = [
        ['map_Kd', m.map],
        ['map_Bump', m.normalMap],
        ['norm', m.normalMap],
        ['map_Pr', m.roughnessMap],
        ['map_Pm', m.metalnessMap],
        ['map_Ke', m.emissiveMap],
        ['map_d', m.alphaMap],
      ];
      for (const [key, tex] of lines) {
        const p = ref(tex);
        if (p) out += `${key} ${p}\n`;
      }
    }
  }
  return out;
}

/** Material names safe for OBJ/MTL (no spaces, unique). */
function sanitizeMaterialNames(scene: THREE.Object3D) {
  const used = new Set<string>();
  const done = new Set<THREE.Material>();
  for (const mesh of modelMeshes(scene)) {
    for (const mat of meshMaterials(mesh)) {
      if (done.has(mat)) continue;
      done.add(mat);
      const base = (mat.name || 'material').replace(/[^A-Za-z0-9_.-]+/g, '_') || 'material';
      let name = base;
      for (let i = 2; used.has(name); i++) name = `${base}_${i}`;
      used.add(name);
      mat.name = name;
    }
  }
}

/**
 * Builds the export. Returns the files to save: the model first, then any
 * extra files (.mtl, textures/). `baseName` names the model file.
 */
export async function exportModel(source: ExportSource, opts: ExportOptions, baseName = 'model'): Promise<ExportFile[]> {
  const baked = await bakeGlbWithConfig(source.model, source.materials, source.variant);
  const gltf = await new GLTFLoader().parseAsync(await baked.arrayBuffer(), '');
  const scene = gltf.scene || gltf.scenes[0];
  if (!scene) throw new Error('The model has no scene to export.');
  const format = EXPORT_FORMATS.find((f) => f.id === opts.format)!;
  const zip = exportNeedsZip(opts);

  // Hidden parts
  if (!opts.includeHidden && opts.hiddenParts.length) {
    const all = modelMeshes(scene);
    const hidden = listedParts(all, opts.hiddenParts);
    removeMeshes(all.filter((m) => hidden.has(m)));
  }
  // Selection only
  if (opts.selectionOnly) {
    const all = modelMeshes(scene);
    const keep = [...listedParts(all, opts.selectedNames)];
    if (keep.length === 0) throw new Error('Nothing selected to export. Select a part or material first.');
    removeMeshes(all.filter((m) => !keep.includes(m)));
  }
  if (modelMeshes(scene).length === 0) throw new Error('Nothing left to export.');

  // UV sets: by default keep only the ones a texture reads (texture.channel); all when asked.
  if (!opts.allUvMaps) {
    for (const mesh of modelMeshes(scene)) {
      const usedChannels = new Set<number>([0]);
      for (const mat of meshMaterials(mesh)) {
        for (const slot of TEXTURE_SLOTS) {
          const tex = (mat as any)[slot] as THREE.Texture | null | undefined;
          if (tex) usedChannels.add(tex.channel ?? 0);
        }
      }
      for (const name of Object.keys(mesh.geometry.attributes)) {
        const m = /^uv([1-9])$/.exec(name);
        if (m && !usedChannels.has(Number(m[1]))) mesh.geometry.deleteAttribute(name);
      }
    }
  }

  // Textures: resize, and choose JPEG below 100% quality.
  const textures = collectTextures(scene);
  if (format.textures || opts.exportTextures) prepareTextures(textures, opts.textureSize, opts.textureQuality);
  const quality = opts.textureQuality < 100 ? opts.textureQuality / 100 : undefined;

  const extra: ExportFile[] = [];
  let pathOf = new Map<THREE.Texture, string>();
  if (opts.exportTextures) {
    const t = await textureFiles(textures, opts.textureQuality);
    extra.push(...t.files);
    pathOf = t.pathOf;
  }

  const name = safeFileName(baseName);
  let model: ExportFile;
  switch (opts.format) {
    case 'glb': {
      const out = await withImageQuality(quality, () =>
        new GLTFExporter().parseAsync(scene, { binary: true, animations: gltf.animations || [] })
      );
      model = { path: `${name}.glb`, blob: new Blob([out as ArrayBuffer], { type: 'model/gltf-binary' }) };
      break;
    }
    case 'gltf': {
      const out = await withImageQuality(quality, () =>
        new GLTFExporter().parseAsync(scene, { binary: false, animations: gltf.animations || [] })
      );
      model = { path: `${name}.gltf`, blob: new Blob([JSON.stringify(out)], { type: 'model/gltf+json' }) };
      break;
    }
    case 'usdz': {
      // USDZ stores textures as PNG; keep the chosen size instead of the exporter's 1024 px default.
      const maxTextureSize = opts.textureSize === 'original' ? 16384 : opts.textureSize;
      const out = await new USDZExporter().parseAsync(scene, { maxTextureSize } as any);
      model = { path: `${name}.usdz`, blob: new Blob([out], { type: 'model/vnd.usdz+zip' }) };
      break;
    }
    case 'obj': {
      let out: string;
      if (zip) {
        // In a ZIP the OBJ comes with a .mtl (colours, PBR values, texture maps).
        sanitizeMaterialNames(scene);
        out = `mtllib ${name.replace(/ /g, '_')}.mtl\n` + new OBJExporter().parse(scene);
        extra.unshift({ path: `${name.replace(/ /g, '_')}.mtl`, blob: new Blob([buildMtl(scene, pathOf)], { type: 'text/plain' }) });
      } else {
        out = new OBJExporter().parse(scene);
      }
      model = { path: `${name}.obj`, blob: new Blob([out], { type: 'text/plain' }) };
      break;
    }
    case 'stl': {
      const out = new STLExporter().parse(scene, { binary: true }) as DataView;
      model = { path: `${name}.stl`, blob: new Blob([out.buffer as ArrayBuffer], { type: 'model/stl' }) };
      break;
    }
  }
  return [model, ...extra];
}

/** Packs files into a ZIP. Already-compressed files are stored, text is deflated. */
export async function zipFiles(files: ExportFile[]): Promise<Blob> {
  const entries: Record<string, [Uint8Array, { level: 0 | 6 }]> = {};
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer());
    const compressible = /\.(obj|mtl|gltf|stl|txt)$/i.test(f.path);
    entries[f.path] = [data, { level: compressible ? 6 : 0 }];
  }
  const out = zipSync(entries as any);
  return new Blob([out], { type: 'application/zip' });
}

/** Save a Blob as a file. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
