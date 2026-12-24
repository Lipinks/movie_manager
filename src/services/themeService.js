import * as storage from '../utils/storage';

/**
 * Light / dark appearance.
 *
 * Light is the default. The choice is remembered per browser and is not
 * synced to Drive, so a phone and a laptop can differ. Dark mode is the
 * attribute <html data-theme="dark">, which styles/theme.css keys off;
 * public/index.html applies a saved choice before the app loads, so a dark
 * page never flashes light first.
 */

export const THEMES = { LIGHT: 'light', DARK: 'dark' };

const listeners = new Set();

const readSaved = () => {
  try {
    return storage.getRaw(storage.KEYS.THEME) === THEMES.DARK ? THEMES.DARK : THEMES.LIGHT;
  } catch {
    return THEMES.LIGHT; // storage blocked (e.g. some private windows)
  }
};

/** The colour of a phone browser's own bar above the page: the header's. */
const BAR_COLORS = { [THEMES.LIGHT]: '#fffdf8', [THEMES.DARK]: '#131315' };

const apply = (theme) => {
  // Light mode has no attribute: it is what the stylesheets start from.
  if (theme === THEMES.DARK) document.documentElement.dataset.theme = THEMES.DARK;
  else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLORS[theme]);
};

let current = readSaved();
apply(current);

/** @returns {'light'|'dark'} */
export const getTheme = () => current;

export const setTheme = (theme) => {
  current = theme === THEMES.DARK ? THEMES.DARK : THEMES.LIGHT;
  apply(current);
  try {
    storage.setRaw(storage.KEYS.THEME, current);
  } catch {
    // Can't remember it, but it still applies for this visit.
  }
  listeners.forEach((listener) => listener(current));
};

export const toggleTheme = () => setTheme(current === THEMES.DARK ? THEMES.LIGHT : THEMES.DARK);

/** @returns {() => void} unsubscribe (for useSyncExternalStore) */
export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
