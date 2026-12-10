/**
 * Utility functions for URL slugs, username sanitization, and public published URL generation.
 */

/**
 * Standard public domain for published 3D experiences.
 */
export const PUBLIC_DOMAIN = 'https://3d.supermajor.com';

/**
 * Convert arbitrary project name or text into a clean URL-friendly slug.
 * Example: "Red Lounge Chair (v2)" -> "red-lounge-chair-v2"
 */
export function slugify(text: string): string {
  if (!text) return 'untitled';
  return text
    .toString()
    .normalize('NFD') // decompose accents
    .replace(/[\u0300-\u036f]/g, '') // remove accent marks
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-') // non-alphanumeric -> hyphen
    .replace(/^-+|-+$/g, '') // trim leading & trailing hyphens
    .replace(/-{2,}/g, '-') || 'untitled';
}

/**
 * Sanitize username to ensure lowercase, URL-safe characters with no spaces or special symbols.
 * Example: "SuperMajor" -> "supermajor", "john.doe" -> "johndoe", "team_1" -> "team-1"
 */
export function sanitizeUsername(username: string): string {
  if (!username) return 'supermajor';
  return username
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '') // keep only lowercase alphanumeric & hyphen
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-') || 'supermajor';
}

/**
 * Resolve a unique slug for a project under a given username namespace.
 * NOTE: This is called ONLY on initial publish.
 * If the project already has an assigned projectSlug, this function is bypassed.
 */
export function resolveUniqueSlug(
  baseSlug: string,
  ownerUsername: string,
  existingIndex: Record<string, any>,
  currentProjectId: string
): string {
  const cleanBase = slugify(baseSlug) || 'project';
  const cleanUser = sanitizeUsername(ownerUsername);

  // Index entries are either a plain project id (old format) or an object
  // { pubKey, slug, … } (current format, which has no project id in it). The
  // project's own entry is found under its id, so a folder is "this project's"
  // when it is the folder that entry points to.
  const ownEntry = existingIndex[currentProjectId];
  const ownPubKey = ownEntry && typeof ownEntry === 'object' ? ownEntry.pubKey : null;
  const isOwn = (existing: any, scopedKey: string) =>
    existing === currentProjectId ||
    (existing && typeof existing === 'object' && (existing.pubKey === ownPubKey || scopedKey === ownPubKey));

  let candidate = cleanBase;
  let counter = 2;

  while (true) {
    const scopedKey = `${cleanUser}/${candidate}`;
    const existing = existingIndex[scopedKey];
    // Available if no other project owns this scoped key
    if (!existing || isOwn(existing, scopedKey)) {
      return candidate;
    }
    candidate = `${cleanBase}-${counter}`;
    counter++;
  }
}

/**
 * Builds the canonical public URL for a published experience.
 * Example: "https://3d.supermajor.com/supermajor/red-lounge-chair"
 */
export function getPublicProjectUrl(ownerUsername?: string, projectSlug?: string, modelSlug?: string): string {
  const user = sanitizeUsername(ownerUsername || 'supermajor');
  const slug = slugify(projectSlug || 'project');
  return `${PUBLIC_DOMAIN}/${user}/${slug}${modelSlug ? `/${slugify(modelSlug)}` : ''}`;
}

/**
 * Path of a published experience on this site: /{username}/{projectSlug}, plus
 * /{modelSlug} to open one model. Without a model the project's default model opens,
 * which is how links shared before model links existed keep working.
 */
export function getPublicPath(ownerUsername: string, projectSlug: string, modelSlug?: string): string {
  return `/${ownerUsername}/${projectSlug}${modelSlug ? `/${modelSlug}` : ''}`;
}

/**
 * Model id → name in the public link. Uses each model's stored slug; snapshots
 * published before model links existed get the same names their files were
 * stored under (model name, de-duplicated in order).
 */
export function getPublishedModelSlugs(models: Array<{ id: string; name: string; slug?: string }>): Record<string, string> {
  const out: Record<string, string> = {};
  const used = new Set<string>();
  for (const m of models) {
    if (m.slug && !used.has(m.slug)) {
      used.add(m.slug);
      out[m.id] = m.slug;
    }
  }
  for (const m of models) {
    if (out[m.id]) continue;
    const base = slugify(m.name) || slugify(m.id) || 'model';
    let candidate = base;
    let n = 2;
    while (used.has(candidate)) candidate = `${base}-${n++}`;
    used.add(candidate);
    out[m.id] = candidate;
  }
  return out;
}
