/**
 * Cached localStorage wrapper.
 *
 * Avoids redundant JSON.parse() calls by keeping an in-memory cache. Every
 * getItem() returns the cached copy if available; setItem() updates both
 * localStorage and the cache in one shot.
 *
 * IMPORTANT: getItem() returns the cached object *by reference*. Never mutate
 * what it hands back — doing so silently desyncs the cache from localStorage
 * when the follow-up setItem() never happens (early return, thrown error).
 * Always build a new value and pass it to setItem(). The services in
 * `src/services` are the intended way to read/write the app's domain data.
 *
 * Another tab of the site writes to the same localStorage. Its writes are
 * followed (see "Other tabs" below), so this tab never builds a change on a
 * copy that the other one has replaced.
 */

const cache = new Map();

/** Marks "this key is genuinely absent" so misses are cached too. */
const MISS = Symbol('storage-miss');

/* ------------------------------------------------------------------ *
 * Change notifications
 *
 * Auto-sync listens here to notice local edits, so no service has to
 * report its own writes. Writes that merely store a copy downloaded from
 * Drive pass `{ fromRemote: true }`, which tells auto-sync not to upload
 * them straight back. A change made in another tab comes with
 * `fromOtherTab: true` as well: that tab uploads it.
 * ------------------------------------------------------------------ */

const listeners = new Set();

/**
 * @param {(key: string, info: {fromRemote: boolean, fromOtherTab?: boolean}) => void} listener
 *        called after every successful setItem() / removeItem(), and after a
 *        change made in another tab
 * @returns {() => void} unsubscribe
 */
export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const emit = (key, info) => {
  listeners.forEach((listener) => listener(key, info));
};

/**
 * Read a JSON value from localStorage (cached, including negative lookups).
 * @param {string} key           localStorage key
 * @param {*}      defaultValue  value returned when key is missing / unparseable
 * @returns {*}    parsed value or defaultValue
 */
export const getItem = (key, defaultValue = null) => {
  const cached = cache.get(key);
  if (cached !== undefined) {
    return cached === MISS ? defaultValue : cached;
  }

  const raw = localStorage.getItem(key);
  if (raw === null) {
    cache.set(key, MISS);
    return defaultValue;
  }

  try {
    const parsed = JSON.parse(raw);
    cache.set(key, parsed);
    return parsed;
  } catch {
    console.warn(`[storage] Corrupt JSON under "${key}" — using the default value.`);
    cache.set(key, MISS);
    return defaultValue;
  }
};

/**
 * Write a JSON value to localStorage and update the cache.
 * On failure (e.g. quota exceeded) the cache is rolled back so it never
 * disagrees with what is actually persisted, and the error is rethrown.
 * @param {string} key
 * @param {*}      value  will be JSON-stringified
 * @param {{fromRemote?: boolean}} [options]  fromRemote marks a copy
 *        downloaded from Drive rather than a local edit
 */
export const setItem = (key, value, { fromRemote = false } = {}) => {
  const hadPrevious = cache.has(key);
  const previous = cache.get(key);

  cache.set(key, value);
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    if (hadPrevious) cache.set(key, previous);
    else cache.delete(key);
    console.error(`[storage] Failed to persist "${key}":`, error);
    throw error;
  }
  emit(key, { fromRemote });
};

/**
 * Read a raw (non-JSON) string from localStorage.
 * Used for tokens / simple strings.
 */
export const getRaw = (key) => localStorage.getItem(key);

/**
 * Write a raw string to localStorage (no JSON wrapping).
 */
export const setRaw = (key, value) => {
  cache.delete(key); // not JSON-cached
  localStorage.setItem(key, value);
};

/**
 * Remove a key from both cache and localStorage.
 * @param {{fromRemote?: boolean}} [options]  as for setItem(): fromRemote
 *        marks a removal that is not a local edit
 */
export const removeItem = (key, { fromRemote = false } = {}) => {
  cache.delete(key);
  localStorage.removeItem(key);
  emit(key, { fromRemote });
};

/**
 * Invalidate the in-memory cache for a key (forces re-read on next getItem).
 * Useful after external code writes directly to localStorage.
 */
export const invalidate = (key) => {
  cache.delete(key);
};

/* ------------------------------------------------------------------ *
 * Other tabs
 *
 * The browser sends a 'storage' event to every other tab of the site when
 * one of them writes. The copy kept here is dropped then, so the next read
 * takes the new value, and listeners are told.
 * ------------------------------------------------------------------ */

const followOtherTab = (key) => {
  cache.delete(key);
  emit(key, { fromRemote: true, fromOtherTab: true });
};

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.storageArea && event.storageArea !== localStorage) return;
    // No key: the other tab cleared everything.
    if (event.key === null) [...cache.keys()].forEach(followOtherTab);
    else followOtherTab(event.key);
  });
}

/** Convenience: common keys */
export const KEYS = {
  ACCESS_TOKEN: 'accessToken',
  TOKEN_EXPIRY: 'accessTokenExpiry',
  STARS: 'stars',
  FAVORITES: 'favorites',
  /** The tags made for videos. A star's tags are stored on the star. */
  TAGS: 'tags',
  YOUTUBE: 'youtube',
  /** { [tag]: imageUrl } — manually chosen category cover images. */
  CATEGORY_THUMBNAILS: 'categoryThumbnails',
  /** Saved websites shown on the Updates page. */
  UPDATES: 'updates',
  /** { open, sessions }: when the site was checked in to and out of. */
  CHECKINS: 'checkins',
  /** Raw time the site was last running here during a visit. Per browser, not synced. */
  CHECKIN_SEEN: 'checkinSeen',
  /** { accounts, appId }: the Instagram page's usernames, and the app its login goes through. */
  INSTAGRAM: 'instagram',
  /** { token, userId, username } of the Instagram login. Per browser, not synced. */
  INSTAGRAM_LOGIN: 'instagramLogin',
  /** Raw code sent with an Instagram login, to recognise the answer. */
  INSTAGRAM_LOGIN_STATE: 'instagramLoginState',
  /** { [username]: { checkedAt, post } } as last looked up. Per browser, not synced. */
  INSTAGRAM_POSTS: 'instagramPosts',
  /** Raw JSON list of the synced keys edited here but not uploaded to Drive yet. */
  SYNC_PENDING: 'syncPending',
  /** { [fileName]: { id, modifiedTime } } of each Drive file as last downloaded or uploaded here. */
  DRIVE_VERSIONS: 'driveFileVersions',
  /** Raw 'dark' or 'light'. Per browser, not synced; public/index.html reads it too. */
  THEME: 'theme',
  /** true to filter by all of the selected tags, not any of them. Per browser, not synced. */
  MATCH_ALL_TAGS: 'matchAllTags',
};
