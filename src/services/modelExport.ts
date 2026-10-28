/**
 * Download the model being edited, with its editor settings, as a 3D file.
 *
 * The model is first baked with its material / variant settings (the same
 * bake publishing uses), then the export options are applied to the loaded
 * scene and it is written out in the chosen format.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';
import { bakeGlbWithConfig } from '../utils/glbBaker';
import { isPartListed } from '../utils/sceneDisplay';
import { MaterialOverride, VariantItem } from '../types';

export type ExportFormat = 'glb' | 'gltf' | 'obj' | 'stl' | 'usdz';

export const EXPORT_FORMATS: Array<{ id: ExportFormat; label: string; textures: boolean }> = [
  { id: 'glb', label: 'GLB', textures: true },
  { id: 'gltf', label: 'glTF', textures: true },
  { id: 'usdz', label: 'USDZ', textures: true },
  { id: 'obj', label: 'OBJ', textures: false },
  { id: 'stl', label: 'STL', textures: false },
];

/** 'original' keeps each texture's own size; a number is the longest side in px. */
export type TextureSize = 'original' | 4096 | 2048 | 1024 | 512;

export interface ExportOptions {
  format: ExportFormat;
  textureSize: TextureSize;
  /** 1–100. Below 100, textures without transparency are re-encoded as JPEG at this quality. */
  textureQuality: number;
  /** Only the selected part / material (`selectedNames`). */
  selectionOnly: boolean;
  selectedNames: string[];
  /** Keep every UV set, not just the first. */
  allUvMaps: boolean;
  /** Include parts hidden in the editor (`hiddenParts`). */
  includeHidden: boolean;
  hiddenParts: string[];
}

export interface ExportSource {
  model: Blob;
  materials?: MaterialOverride[];
  variant?: VariantItem;
}

const TEXTURE_SLOTS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap',
  'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap',
  'specularColorMap', 'specularIntensityMap', 'transmissionMap', 'thicknessMap', 'iridescenceMap',
] as const;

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

/** Resize (and optionally JPEG-compress) every texture in the scene. */
async function processTextures(scene: THREE.Object3D, size: TextureSize, quality: number) {
  const resize = size !== 'original';
  const compress = quality < 100;
  if (!resize && !compress) return;

  // Textures drawn with transparency must stay PNG.
  const withAlpha = new Set<THREE.Texture>();
  const textures = new Set<THREE.Texture>();
  for (const mesh of modelMeshes(scene)) {
    for (const mat of meshMaterials(mesh)) {
      for (const slot of TEXTURE_SLOTS) {
        const tex = (mat as any)[slot] as THREE.Texture | null | undefined;
        if (!tex?.image) continue;
        textures.add(tex);
        if (slot === 'alphaMap' || (slot === 'map' && (mat.transparent || mat.alphaTest > 0))) withAlpha.add(tex);
      }
    }
  }

  for (const tex of textures) {
    const src = tex.image as CanvasImageSource & { width: number; height: number };
    const jpeg = compress && !withAlpha.has(tex);
    const w = src.width;
    const h = src.height;
    if (!w || !h) continue;
    const scale = resize ? Math.min(1, (size as number) / Math.max(w, h)) : 1;
    if (scale === 1 && !jpeg) continue;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);

    let image: CanvasImageSource = canvas;
    let mime: string | undefined;
    if (jpeg) {
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality / 100));
      if (blob) {
        image = await createImageBitmap(blob);
        mime = 'image/jpeg';
      }
    }
    tex.image = image;
    if (mime) tex.userData.mimeType = mime;
    tex.needsUpdate = true;
  }
}

export async function exportModel(
  source: ExportSource,
  opts: ExportOptions
): Promise<{ blob: Blob; ext: string }> {
  const baked = await bakeGlbWithConfig(source.model, source.materials, source.variant);
  const gltf = await new GLTFLoader().parseAsync(await baked.arrayBuffer(), '');
  const scene = gltf.scene || gltf.scenes[0];
  if (!scene) throw new Error('The model has no scene to export.');

  if (!opts.includeHidden && opts.hiddenParts.length) {
    removeMeshes(modelMeshes(scene).filter((m) => isPartListed(m, opts.hiddenParts)));
  }
  if (opts.selectionOnly) {
    const all = modelMeshes(scene);
    const keep = all.filter((m) => isPartListed(m, opts.selectedNames));
    if (keep.length === 0) throw new Error('Nothing selected to export. Select a part or material first.');
    removeMeshes(all.filter((m) => !keep.includes(m)));
  }
  if (modelMeshes(scene).length === 0) throw new Error('Nothing left to export.');

  if (!opts.allUvMaps) {
    for (const mesh of modelMeshes(scene)) {
      for (const name of Object.keys(mesh.geometry.attributes)) {
        if (/^uv[1-9]$/.test(name)) mesh.geometry.deleteAttribute(name);
      }
    }
  }

  const format = EXPORT_FORMATS.find((f) => f.id === opts.format);
  if (format?.textures) await processTextures(scene, opts.textureSize, opts.textureQuality);

  switch (opts.format) {
    case 'glb': {
      const out = await new GLTFExporter().parseAsync(scene, { binary: true, animations: gltf.animations || [] });
      return { blob: new Blob([out as ArrayBuffer], { type: 'model/gltf-binary' }), ext: 'glb' };
    }
    case 'gltf': {
      const out = await new GLTFExporter().parseAsync(scene, { binary: false, animations: gltf.animations || [] });
      return { blob: new Blob([JSON.stringify(out)], { type: 'model/gltf+json' }), ext: 'gltf' };
    }
    case 'usdz': {
      const out = await new USDZExporter().parseAsync(scene);
      return { blob: new Blob([out], { type: 'model/vnd.usdz+zip' }), ext: 'usdz' };
    }
    case 'obj': {
      const out = new OBJExporter().parse(scene);
      return { blob: new Blob([out], { type: 'text/plain' }), ext: 'obj' };
    }
    case 'stl': {
      const out = new STLExporter().parse(scene, { binary: true }) as DataView;
      return { blob: new Blob([out.buffer as ArrayBuffer], { type: 'model/stl' }), ext: 'stl' };
    }
  }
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
