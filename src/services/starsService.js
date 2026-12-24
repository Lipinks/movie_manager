import * as storage from '../utils/storage';
import { toStarKey } from '../utils/starName';
import { compareNames, sortTags, toTags } from '../utils/tags';
import { isHttpUrl, normalizeUrl } from '../utils/url';

/**
 * The star roster itself (the `stars` key). Drive synchronisation of this data
 * lives in `driveSyncService`; this module only owns the local read/write and
 * the ordering rule the UI depends on.
 */

const byName = (a, b) => compareNames(String(a.Name), String(b.Name));

/** Stars are always presented alphabetically; sort on a copy, never in place. */
export const sortByName = (stars) => [...stars].sort(byName);

/** The roster as stored, coerced to an array and sorted. */
export const getStars = () => {
  const stored = storage.getItem(storage.KEYS.STARS, []);
  return Array.isArray(stored) ? sortByName(stored) : [];
};

/**
 * Persist the roster (sorted) and hand back exactly what was written.
 * @param {object[]} stars
 * @param {{fromRemote?: boolean}} [options]  passed through to storage.setItem
 */
export const saveStars = (stars, options) => {
  const sorted = sortByName(Array.isArray(stars) ? stars : []);
  storage.setItem(storage.KEYS.STARS, sorted, options);
  return sorted;
};

/** Case-insensitive lookup within an already-loaded roster. */
export const findByName = (stars, name) =>
  stars.find((star) => toStarKey(star.Name) === toStarKey(name)) || null;

/** Case-insensitive existence check — guards duplicate star creation. */
export const exists = (stars, name) => Boolean(findByName(stars, name));

/* ------------------------------------------------------------------ *
 * Tags: `star.Tags`. The star tags are simply every tag some star has, so
 * there is no separate list to store or sync. Videos have tags of their own;
 * the categories are made of both (see tagService).
 * ------------------------------------------------------------------ */

/** A star's tags. */
export const getTags = (star) => toTags(star?.Tags);

/** Every tag that some star has, alphabetically. */
export const getAllTags = () => sortTags(getStars().flatMap((star) => getTags(star)));

/** The stars that have a tag, alphabetically. */
export const withTag = (tag) => getStars().filter((star) => getTags(star).includes(tag));

/** Take a tag off every star that has it. */
export const removeTagEverywhere = (tag) => {
  if (!withTag(tag).length) return;
  saveStars(
    getStars().map((star) =>
      getTags(star).includes(tag) ? { ...star, Tags: getTags(star).filter((existing) => existing !== tag) } : star
    )
  );
};

/* ------------------------------------------------------------------ *
 * Site links: `star.Links`, a list of http(s) addresses in the order they
 * were added. These return a new star; the caller saves the roster.
 * ------------------------------------------------------------------ */

/** A star's links, ignoring anything that isn't a usable http(s) address. */
export const getLinks = (star) => (Array.isArray(star?.Links) ? star.Links.filter(isHttpUrl) : []);

/**
 * @param {object} star
 * @param {string} typed  what the user entered; "example.com" is enough
 * @returns {{star: object, error: string|null}}
 */
export const addLink = (star, typed) => {
  const links = getLinks(star);
  const url = normalizeUrl(typed);

  if (!url) return { star, error: 'That is not a valid site address.' };
  if (links.includes(url)) return { star, error: 'That site is already in the list.' };
  return { star: { ...star, Links: [...links, url] }, error: null };
};

export const removeLink = (star, url) => ({ ...star, Links: getLinks(star).filter((link) => link !== url) });
