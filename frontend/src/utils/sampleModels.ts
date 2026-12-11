import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SAMPLE_PRODUCTS } from '../services/ar/productCatalog';
import { getProceduralModelUrl, type ProceduralModelKind } from '../services/ar/proceduralModels';
import type { ProductDimensionsCm } from '../services/ar/dimensions';

/**
 * Sample models for trying the editor without a file of your own. Includes
 * static files from /public/samples as well as procedural demo products.
 */
export type SampleModelId = string;

export interface SampleModel {
  id: SampleModelId;
  name: string;
  /** File name inside /samples (also the name the imported model gets). */
  file: string;
  procedural?: { kind: ProceduralModelKind; dims: ProductDimensionsCm };
}

const STATIC_SAMPLE_MODELS: SampleModel[] = [
  { id: 'modern-chair', name: 'Modern Chair', file: 'Modern Chair.glb' },
  { id: 'scooter', name: 'Scooter', file: 'Scooter.glb' },
  { id: 'sheen-chair', name: 'SheenChair', file: 'SheenChair.glb' },
];

const PRODUCT_SAMPLE_MODELS: SampleModel[] = SAMPLE_PRODUCTS.map((p) => ({
  id: p.id,
  name: p.name,
  file: `${p.name}.glb`,
  procedural: p.model.procedural ? { kind: p.model.procedural, dims: p.dims } : undefined,
}));

export const SAMPLE_MODELS: SampleModel[] = [...STATIC_SAMPLE_MODELS, ...PRODUCT_SAMPLE_MODELS];

const resolveSampleUrl = async (s: SampleModel): Promise<string> => {
  if (s.procedural) {
    return getProceduralModelUrl(s.procedural.kind, s.procedural.dims);
  }
  return `/samples/${encodeURIComponent(s.file)}`;
};

/** Files made by sampleModelFile: they are ours, so the workspace's upload size limit does not apply. */
const sampleFiles = new WeakSet<Blob>();
export const isSampleFile = (f: Blob) => sampleFiles.has(f);

/** The sample as a .glb file, ready for the normal import. */
export async function sampleModelFile(id: SampleModelId): Promise<File> {
  const info = SAMPLE_MODELS.find((s) => s.id === id)!;
  const url = await resolveSampleUrl(info);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Sample ${info.file} not found (${res.status})`);
  const buf = await res.arrayBuffer();
  const file = new File([buf], info.file, { type: 'model/gltf-binary' });
  sampleFiles.add(file);
  return file;
}

/* ── Thumbnails: rendered once from the real files, then kept ── */
const CACHE_KEY = 'sm_sample_thumbs_v2';
const thumbCache = new Map<SampleModelId, string>();
let thumbJob: Promise<Map<SampleModelId, string>> | null = null;

const disposeObject = (g: THREE.Object3D) =>
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.geometry.dispose();
      (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose());
    }
  });

export function sampleThumbnails(size = 160): Promise<Map<SampleModelId, string>> {
  if (thumbJob) return thumbJob;
  thumbJob = (async () => {
    try {
      const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') as Record<string, string>;
      SAMPLE_MODELS.forEach((s) => saved[s.id] && thumbCache.set(s.id, saved[s.id]));
    } catch { /* no saved thumbnails */ }
    if (SAMPLE_MODELS.every((s) => thumbCache.has(s.id))) return thumbCache;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(2);
      renderer.setSize(size, size, false);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const pmrem = new THREE.PMREMGenerator(renderer);
      const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      const loader = new GLTFLoader();

      for (const s of SAMPLE_MODELS) {
        if (thumbCache.has(s.id)) continue;
        try {
          const url = await resolveSampleUrl(s);
          const gltf = await loader.loadAsync(url);
          const scene = new THREE.Scene();
          scene.environment = env;
          const key = new THREE.DirectionalLight(0xffffff, 1.2);
          key.position.set(2, 3, 2);
          scene.add(key);
          scene.add(gltf.scene);

          const box = new THREE.Box3().setFromObject(gltf.scene);
          const center = box.getCenter(new THREE.Vector3());
          const radius = box.getBoundingSphere(new THREE.Sphere()).radius || 1;
          const camera = new THREE.PerspectiveCamera(30, 1, radius / 100, radius * 100);
          const dist = (radius / Math.sin(THREE.MathUtils.degToRad(15))) * 1.02;
          camera.position.copy(center).addScaledVector(new THREE.Vector3(0.75, 0.45, 1).normalize(), dist);
          camera.lookAt(center);

          renderer.render(scene, camera);
          thumbCache.set(s.id, renderer.domElement.toDataURL('image/png'));
          disposeObject(gltf.scene);
        } catch (err) {
          console.warn(`Thumbnail for ${s.name} could not be drawn:`, err);
        }
      }
      env.dispose();
      pmrem.dispose();
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(thumbCache)));
      } catch { /* too big to keep: drawn again next time */ }
    } catch (err) {
      console.warn('Sample thumbnails could not be drawn:', err);
    } finally {
      renderer?.dispose();
      renderer?.forceContextLoss();
    }
    return thumbCache;
  })();
  return thumbJob;
}
