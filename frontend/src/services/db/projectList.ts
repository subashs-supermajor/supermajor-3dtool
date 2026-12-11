import { getJSONRecord, saveJSONRecord } from './modelStorage';
import type { ProjectItem } from '../../types';

/**
 * Where the project list lives.
 *
 * IndexedDB holds the full list (version history, captured images, hotspot
 * pictures...) and is the copy that counts. localStorage only keeps a slim
 * quick-start copy without those heavy parts, so it always fits, the first
 * screen can draw at once, and other tabs hear about changes. Nothing is ever
 * written back from the slim copy into IndexedDB.
 */

const listKey = (prefix: string) => prefix + 'projects';

/** Saves are queued per account so they land in order and reads can wait for them. */
const pendingWrites = new Map<string, Promise<void>>();
/** Accounts whose full list has been read from IndexedDB in this tab. */
const hydrated = new Set<string>();

export const markProjectListHydrated = (prefix: string) => hydrated.add(prefix);
export const isProjectListHydrated = (prefix: string) => hydrated.has(prefix);

const HEAVY_STRING = 2048;

/** Copy without long inline data (base64 images, textures). */
function stripInlineData(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.startsWith('data:') && value.length > HEAVY_STRING ? '' : value;
  }
  if (Array.isArray(value)) return value.map(stripInlineData);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = stripInlineData(v);
    return out;
  }
  return value;
}

/** The quick-start copy: no version history and no inline pictures inside the settings. */
export function slimProjectList(list: ProjectItem[], keepThumbnails = true): ProjectItem[] {
  return list.map((p) => ({
    ...p,
    models: (p.models || []).map((m) => {
      const { versions: _versions, ...cfg } = (m.cfg || {}) as any;
      return {
        ...m,
        thumbnail: keepThumbnails ? m.thumbnail : undefined,
        customImage: keepThumbnails ? m.customImage : undefined,
        cfg: m.cfg ? (stripInlineData({ ...cfg, versions: [] }) as any) : m.cfg,
      };
    }),
  }));
}

function writeQuickStartCopy(prefix: string, list: ProjectItem[]) {
  const attempts = [() => slimProjectList(list, true), () => slimProjectList(list, false)];
  for (const make of attempts) {
    try {
      localStorage.setItem(listKey(prefix), JSON.stringify(make()));
      return;
    } catch {
      /* too big: try a smaller copy */
    }
  }
  // Still too big: drop it rather than leave an out-of-date copy behind.
  try {
    localStorage.removeItem(listKey(prefix));
  } catch {
    /* ignore */
  }
}

/**
 * Saves the list: the full list to IndexedDB (once this tab has read it from
 * there, so a quick-start copy can never replace it), the slim copy to
 * localStorage, then tells other tabs.
 */
export function writeProjectList(prefix: string, list: ProjectItem[]): Promise<void> {
  writeQuickStartCopy(prefix, list);
  if (!hydrated.has(prefix)) return Promise.resolve();

  const previous = pendingWrites.get(prefix) || Promise.resolve();
  const write = previous
    .catch(() => undefined)
    .then(() => saveJSONRecord(listKey(prefix), list))
    .then(() => {
      try {
        // Other tabs reload once the full list is really saved.
        localStorage.setItem('sm_projects_updated_time', String(Date.now()));
      } catch {
        /* ignore */
      }
    });
  pendingWrites.set(prefix, write);
  write.finally(() => {
    if (pendingWrites.get(prefix) === write) pendingWrites.delete(prefix);
  });
  return write;
}

/** The full list from IndexedDB (after any save still in progress). */
export async function readFullProjectList(prefix: string): Promise<ProjectItem[] | null> {
  await (pendingWrites.get(prefix) || Promise.resolve()).catch(() => undefined);
  const stored = await getJSONRecord<ProjectItem[]>(listKey(prefix));
  if (Array.isArray(stored)) return stored;
  // First visit since the list moved here: the old full list may still be in
  // localStorage. It is saved to IndexedDB on the next save.
  return readQuickProjectList(prefix);
}

/** The quick-start copy from localStorage (may lack version history and pictures). */
export function readQuickProjectList(prefix: string): ProjectItem[] | null {
  try {
    const raw = localStorage.getItem(listKey(prefix));
    const list = raw ? JSON.parse(raw) : null;
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

/** Removes both copies (account deleted). */
export async function clearProjectList(prefix: string): Promise<void> {
  try {
    localStorage.removeItem(listKey(prefix));
  } catch {
    /* ignore */
  }
  hydrated.delete(prefix);
  await saveJSONRecord(listKey(prefix), []);
}

const stamp = (v?: string) => {
  const n = Date.parse(v || '');
  return Number.isFinite(n) ? n : 0;
};

/**
 * A reload of the list (page start, or another tab saved) holds what was saved
 * a moment ago. A change made here in the meantime (a model imported, a project
 * renamed) is newer and must not be thrown away: per project and per model the
 * newer one wins. Projects that exist only here are kept when they are brand new.
 */
export function mergeNewerProjects(loaded: ProjectItem[], current: ProjectItem[], keepNewWithinMs = 60_000): ProjectItem[] {
  const currentById = new Map(current.map((p) => [p.id, p]));
  const loadedIds = new Set(loaded.map((p) => p.id));
  const merged = loaded.map((lp) => {
    const cp = currentById.get(lp.id);
    if (!cp) return lp;
    const models = (lp.models || []).map((lm) => {
      const cm = (cp.models || []).find((x) => x.id === lm.id);
      return cm && stamp(cm.updated) > stamp(lm.updated) ? cm : lm;
    });
    return stamp(cp.updatedAt) > stamp(lp.updatedAt)
      ? { ...lp, name: cp.name, desc: cp.desc, cat: cp.cat, updatedAt: cp.updatedAt, models }
      : { ...lp, models };
  });
  const now = Date.now();
  const onlyHere = current.filter(
    (p) => !loadedIds.has(p.id) && now - stamp(p.created || p.updatedAt) < keepNewWithinMs
  );
  return [...merged, ...onlyHere];
}
