/**
 * IndexedDB storage for persisting uploaded .glb / .gltf 3D binary files across page refreshes
 */

import { convertGltfPbrIfNeeded } from '../../utils/gltfPbrConverter';

const DB_NAME = 'supermajor_3d_db';
const DB_VERSION = 1;
const STORE_NAME = 'model_files';

// In-memory cache for valid live blob URLs created during the active browser session
const liveBlobUrlCache = new Map<string, string>();

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function registerLiveBlob(id: string, url: string) {
  if (id && url) {
    liveBlobUrlCache.set(id, url);
  }
}

export async function saveModelFile(modelId: string, data: Blob | File | ArrayBuffer): Promise<string> {
  try {
    // Upgrade any material that only defines KHR_materials_pbrSpecularGlossiness
    // (archived, unsupported by current model-viewer/three.js — renders flat
    // white) to standard pbrMetallicRoughness before it's ever persisted, so
    // every future load of this model already has working textures.
    let toStore: Blob | File | ArrayBuffer = data;
    try {
      const { blob, converted } = await convertGltfPbrIfNeeded(data);
      if (converted) toStore = blob;
    } catch (convErr) {
      console.warn('gltfPbrConverter: skipping conversion on save, storing original file:', convErr);
    }

    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(toStore, modelId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    const blob = toStore instanceof Blob ? toStore : new Blob([toStore], { type: 'model/gltf-binary' });
    const liveUrl = URL.createObjectURL(blob);
    liveBlobUrlCache.set(modelId, liveUrl);
    return liveUrl;
  } catch (err) {
    console.warn('IndexedDB saveModelFile error:', err);
    return '';
  }
}

async function readStoredModelFile(modelId: string): Promise<Blob | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(modelId);
    request.onsuccess = () => {
      const res = request.result;
      if (res instanceof Blob) {
        resolve(res);
      } else if (res instanceof ArrayBuffer) {
        resolve(new Blob([res], { type: 'model/gltf-binary' }));
      } else {
        resolve(null);
      }
    };
    request.onerror = () => reject(request.error);
  });
}

export async function getModelFile(modelId: string): Promise<Blob | null> {
  try {
    const stored = await readStoredModelFile(modelId);
    if (!stored) return null;

    // Models saved before the PBR converter existed (e.g. flying_bee.glb,
    // uploaded with only a KHR_materials_pbrSpecularGlossiness material) are
    // upgraded here, on read, and the fix is written back to IndexedDB so
    // this only has to happen once per model.
    try {
      const { blob, converted } = await convertGltfPbrIfNeeded(stored);
      if (converted) {
        const db = await openDB();
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(blob, modelId);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        return blob;
      }
    } catch (convErr) {
      console.warn('gltfPbrConverter: skipping conversion on read, using stored file as-is:', convErr);
    }

    return stored;
  } catch (err) {
    console.warn('IndexedDB getModelFile error:', err);
    return null;
  }
}

export async function getOrRestoreLiveBlobUrl(modelId: string): Promise<string | null> {
  if (liveBlobUrlCache.has(modelId)) {
    return liveBlobUrlCache.get(modelId)!;
  }
  const blob = await getModelFile(modelId);
  if (blob) {
    const liveUrl = URL.createObjectURL(blob);
    liveBlobUrlCache.set(modelId, liveUrl);
    return liveUrl;
  }
  return null;
}

export function isLiveBlobUrl(url?: string): boolean {
  if (!url) return false;
  if (!url.startsWith('blob:')) return true;
  for (const liveUrl of liveBlobUrlCache.values()) {
    if (liveUrl === url) return true;
  }
  if (liveBlobUrlCache.has(url)) return true;
  return false;
}

/**
 * Published experiences can carry configs far larger than the ~5 MB localStorage
 * quota (hotspot images and material textures are stored inline as base64 data
 * URIs). Persisting the published bundle here, in IndexedDB, keeps the public
 * viewer working for those models — localStorage silently drops oversized writes.
 * The JSON is stored as a Blob under a namespaced key in the existing object
 * store, so no schema/version bump is required.
 */
const PUBLISHED_BUNDLE_PREFIX = 'published_bundle::';
const JSON_RECORD_PREFIX = 'json_record::';

/**
 * Generic JSON persistence in IndexedDB. Used for the projects/state snapshot,
 * which routinely exceeds the ~5 MB localStorage quota once configs carry inline
 * variant preview images, captured snapshots and hotspot images as base64 data
 * URIs — a localStorage write that throws is silently dropped, which is why
 * captured/uploaded images "disappeared" on the next refresh.
 */
export async function saveJSONRecord(key: string, value: unknown): Promise<void> {
  if (!key) return;
  try {
    const db = await openDB();
    const blob = new Blob([JSON.stringify(value)], { type: 'application/json' });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, JSON_RECORD_PREFIX + key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB saveJSONRecord error:', err);
  }
}

export async function getJSONRecord<T = any>(key: string): Promise<T | null> {
  if (!key) return null;
  try {
    const db = await openDB();
    const blob: Blob | null = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(JSON_RECORD_PREFIX + key);
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
      req.onerror = () => reject(req.error);
    });
    if (!blob) return null;
    return JSON.parse(await blob.text()) as T;
  } catch (err) {
    console.warn('IndexedDB getJSONRecord error:', err);
    return null;
  }
}

export async function savePublishedBundle(modelId: string, bundle: unknown): Promise<void> {
  if (!modelId) return;
  try {
    const db = await openDB();
    const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json' });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, PUBLISHED_BUNDLE_PREFIX + modelId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB savePublishedBundle error:', err);
  }
}

export async function getPublishedBundle<T = any>(modelId: string): Promise<T | null> {
  if (!modelId) return null;
  try {
    const db = await openDB();
    const blob: Blob | null = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(PUBLISHED_BUNDLE_PREFIX + modelId);
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
      req.onerror = () => reject(req.error);
    });
    if (!blob) return null;
    return JSON.parse(await blob.text()) as T;
  } catch (err) {
    console.warn('IndexedDB getPublishedBundle error:', err);
    return null;
  }
}

export async function deleteModelFile(modelId: string): Promise<void> {
  try {
    if (liveBlobUrlCache.has(modelId)) {
      try {
        URL.revokeObjectURL(liveBlobUrlCache.get(modelId)!);
      } catch {}
      liveBlobUrlCache.delete(modelId);
    }
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(modelId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB deleteModelFile error:', err);
  }
}
