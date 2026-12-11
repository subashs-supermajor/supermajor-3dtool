/**
 * The editor's "Autosave" setting (Settings menu): whether edits are recorded
 * as automatic versions in Version History. On by default; remembered in this
 * browser. Edits themselves are always kept either way.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'sm_autosave_enabled';
const EVENT = 'sm-autosave-change';

export const isAutosaveEnabled = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== 'false';
  } catch {
    return true;
  }
};

export const setAutosaveEnabled = (enabled: boolean) => {
  try {
    localStorage.setItem(KEY, String(enabled));
  } catch {
    /* storage unavailable: the setting just won't be remembered */
  }
  window.dispatchEvent(new Event(EVENT));
};

const subscribe = (onChange: () => void) => {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
};

export const useAutosaveEnabled = (): boolean => useSyncExternalStore(subscribe, isAutosaveEnabled, () => true);
