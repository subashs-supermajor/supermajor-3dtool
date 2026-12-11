/** File size for display: KB under 1 MB (so small files never read "0.0 MB"), else MB. */
export function formatModelSize(mb: number | undefined | null): string {
  const n = Number(mb);
  if (!Number.isFinite(n) || n <= 0) return '—';
  if (n < 0.95) return `${Math.max(1, Math.round(n * 1024))} KB`;
  return `${n.toFixed(1)} MB`;
}

/** Size in MB (2 decimals) of a file or blob, as stored on a model. */
export function bytesToMb(bytes: number): number {
  return parseFloat((bytes / (1024 * 1024)).toFixed(3));
}
