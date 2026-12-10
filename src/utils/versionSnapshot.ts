import { SceneConfig, VersionSnapshot } from '../types';

/**
 * Version history helpers.
 *
 * A saved version must hold the scene settings ONLY, never the version list
 * itself. Earlier builds stored the whole config (history included) inside each
 * snapshot, so every save nested all previous saves and the project roughly
 * doubled in size each time, until JSON.stringify threw "Invalid string length"
 * and the studio crashed.
 */

/** Most versions kept per model. Older ones are dropped. */
export const MAX_VERSIONS = 30;

/** Deep copy of a config with the version history removed: what a snapshot stores. */
export function snapshotCfg(cfg: SceneConfig): SceneConfig {
  const { versions: _omit, ...rest } = (cfg || {}) as SceneConfig;
  return JSON.parse(JSON.stringify(rest)) as SceneConfig;
}

/**
 * Cheap string used to tell whether the scene settings changed. Leaves out the
 * version history, which can be large and is not a scene setting.
 */
export function configFingerprint(cfg?: SceneConfig | null): string {
  if (!cfg) return '';
  const { versions: _omit, ...rest } = cfg as SceneConfig;
  return JSON.stringify(rest);
}

/** Removes any history nested inside a snapshot's stored config. */
function compactSnapshot(v: VersionSnapshot): VersionSnapshot {
  if (!v || !v.cfg || !(v.cfg as SceneConfig).versions) return v;
  const { versions: _omit, ...rest } = v.cfg as SceneConfig;
  return { ...v, cfg: rest as SceneConfig };
}

/**
 * Repairs a config saved by an older build: strips history nested inside each
 * snapshot and caps the list. Returns the same object when nothing needs fixing.
 */
export function compactVersionHistory<T extends SceneConfig | undefined>(cfg: T): T {
  if (!cfg || !Array.isArray(cfg.versions) || cfg.versions.length === 0) return cfg;
  const needsFix =
    cfg.versions.length > MAX_VERSIONS + 1 ||
    cfg.versions.some((v) => v && v.cfg && (v.cfg as SceneConfig).versions);
  if (!needsFix) return cfg;
  return {
    ...cfg,
    versions: cfg.versions.slice(0, MAX_VERSIONS + 1).map(compactSnapshot),
  };
}
