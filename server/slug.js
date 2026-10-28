/**
 * Server-side mirror of src/utils/slugify.ts's `slugify`/`sanitizeUsername`.
 * The server is a plain Node/ESM process (not built by Vite), so it can't import
 * the TS util directly — keep this logic byte-for-byte in sync with that file.
 */

// Built from code points (rather than embedding literal combining-mark characters
// in the source) to avoid any risk of the diacritic range being mangled by an
// editor's Unicode normalization on save.
const ACCENT_MARKS = new RegExp(`[${String.fromCharCode(0x0300)}-${String.fromCharCode(0x036f)}]`, 'g');

export function slugify(text) {
  if (!text) return 'untitled';
  return (
    text
      .toString()
      .normalize('NFD')
      .replace(ACCENT_MARKS, '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/-{2,}/g, '-') || 'untitled'
  );
}

export function sanitizeUsername(username) {
  if (!username) return 'supermajor';
  return (
    username
      .toString()
      .normalize('NFD')
      .replace(ACCENT_MARKS, '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '')
      .replace(/^-+|-+$/g, '')
      .replace(/-{2,}/g, '-') || 'supermajor'
  );
}
