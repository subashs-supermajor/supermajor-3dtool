/**
 * Once a project or model has been published its name is part of its public
 * link, so it is fixed. Before the first publish names can be changed freely.
 */
export const isProjectLive = (p?: { published?: boolean; publishedVersion?: unknown; publishedAt?: unknown } | null): boolean =>
  !!p && (!!p.published || !!p.publishedVersion);

export const isModelLive = (m?: { status?: string; publicSlug?: string } | null): boolean =>
  !!m && (m.status === 'published' || !!m.publicSlug);
