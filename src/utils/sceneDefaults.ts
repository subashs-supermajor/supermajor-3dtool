/**
 * Recognising scene settings the user never changed, so the editor and the
 * published page can show the current default look for them instead.
 */
import type { SceneSettings } from '../types';

/** Backgrounds never changed from the project default (#f4f3ef, or the older #EDEDED). */
export const isDefaultSceneBg = (bg?: string) => !bg || ['#F4F3EF', '#EDEDED'].includes(bg.toUpperCase());

/** The previous default environment ("Studio soft") with its standard exposure and shadow. */
export const isOldDefaultLook = (sc?: Partial<SceneSettings>) =>
  !!sc &&
  sc.envId === 'studio-soft' &&
  (sc.exposure ?? 1) === 1 &&
  (sc.shadowIntensity ?? 1) === 1 &&
  (sc.softness ?? 0.9) === 0.9 &&
  sc.shadow !== false;

/** White studio backdrop: white, falling off softly toward the edges. */
export const STUDIO_BACKDROP = 'radial-gradient(130% 100% at 50% 38%, #ffffff 0%, #ffffff 52%, #f3f3f3 82%, #ebebeb 100%)';
