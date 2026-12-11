/**
 * Recover when a new version of the site was deployed while a tab was open.
 *
 * Page code is split into files whose names change on every build
 * (e.g. PublishedModelPage-r1z_1wsN.js). A tab still running the previous
 * build asks for the old file names when it navigates; once the deploy has
 * replaced them the server answers 404 and the navigation crashes. Reloading
 * fetches the current index.html, which references the new files.
 *
 * Reloads at most once per 30 s, so a genuinely missing file can't loop.
 */
const KEY = 'sm_chunk_reload_at';
const MIN_INTERVAL_MS = 30_000;

export const isChunkLoadError = (err: unknown): boolean => {
  const msg = String((err as any)?.message || err || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading chunk \S+ failed/i.test(msg);
};

/** Reload to the newest deployed version. Returns false if it reloaded too recently (or can't tell). */
export const reloadForNewVersion = (): boolean => {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < MIN_INTERVAL_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false; // no storage: don't risk a reload loop
  }
  window.location.reload();
  return true;
};
