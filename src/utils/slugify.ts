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
  existingIndex: Record<string, string>,
  currentProjectId: string
): string {
  const cleanBase = slugify(baseSlug) || 'project';
  const cleanUser = sanitizeUsername(ownerUsername);

  let candidate = cleanBase;
  let counter = 2;

  while (true) {
    const scopedKey = `${cleanUser}/${candidate}`;
    const existing = existingIndex[scopedKey];
    // Available if no other project owns this scoped key
    if (!existing || existing === currentProjectId) {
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
export function getPublicProjectUrl(ownerUsername?: string, projectSlug?: string): string {
  const user = sanitizeUsername(ownerUsername || 'supermajor');
  const slug = slugify(projectSlug || 'project');
  return `${PUBLIC_DOMAIN}/${user}/${slug}`;
}
