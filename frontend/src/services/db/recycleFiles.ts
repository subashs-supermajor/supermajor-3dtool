// 3D files for the Recycle bin: making sure a restored model has its file
// again, and listing every stored file a model owns for final deletion.
import { ModelItem, ProjectItem } from '../../types';
import { getModelFile, saveModelFile } from './modelStorage';

/**
 * Keys a model's 3D files are stored under in IndexedDB: the model id (its
 * default file), each variant id (extra variant files) and the published
 * copies made for each variant.
 */
export function modelFileKeys(model: ModelItem): string[] {
  const variants = model.cfg?.variants || [];
  return [model.id, ...variants.flatMap((v) => [v.id, `pub_${model.id}_${v.id}`])];
}

const isRemoteUrl = (src?: string) => Boolean(src && /^https?:\/\//i.test(src));

async function downloadInto(key: string, url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return false;
    await saveModelFile(key, await res.blob());
    return true;
  } catch {
    return false;
  }
}

/**
 * Makes sure a restored model's 3D file is available. A file still in this
 * browser is used as is; for a published model whose browser copy is gone,
 * the published copy is downloaded from S3 back into the browser.
 * Returns false only when the model has a file that could not be found anywhere.
 */
export async function ensureModelFiles(
  project: Pick<ProjectItem, 'ownerUsername' | 'projectSlug'>,
  model: ModelItem
): Promise<boolean> {
  if (!model.src) return true;
  if (isRemoteUrl(model.src)) return true;

  const { getS3PublicBase } = await import('../publishService');
  const base = getS3PublicBase();
  const folder =
    base && project.ownerUsername && project.projectSlug && model.publicSlug
      ? `${base}/${project.ownerUsername}/${project.projectSlug}/models/${model.publicSlug}`
      : null;

  // Extra variant files: restored when possible, never block the restore.
  for (const v of model.cfg?.variants || []) {
    if (!v.src || isRemoteUrl(v.src) || v.id === 'c1' || v.id === 'default') continue;
    if (await getModelFile(v.id)) continue;
    if (folder) await downloadInto(v.id, `${folder}/variants/${v.id}.glb`);
  }

  if (await getModelFile(model.id)) return true;
  if (folder && (await downloadInto(model.id, `${folder}/default.glb`))) return true;
  return false;
}
