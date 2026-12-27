import * as storage from '../utils/storage';
import * as favoritesService from './favoritesService';
import * as starsService from './starsService';
import { sortTags, toTags } from '../utils/tags';

/**
 * Tags, and the categories they make.
 *
 * Videos and stars are tagged separately: tags made for videos are listed
 * here, a star's are stored on the star (see starsService). Every tag is a
 * category, whichever it was made for. A category holds the videos that have
 * the tag, and all videos of the stars that have it.
 */

/** The stored list of tags made for videos, used or not. */
const readTags = () => toTags(storage.getItem(storage.KEYS.TAGS, []));

/**
 * The tags to offer for a video: those that videos have, and unused ones made
 * for them. Tags that only stars have are left out, even if they are in the
 * stored list: earlier versions of the app kept one list for both.
 */
export const getTags = () => {
  const starTags = new Set(starsService.getAllTags());
  return sortTags([
    ...readTags().filter((tag) => !starTags.has(tag)),
    ...favoritesService.listAll().flatMap((video) => video.tags),
  ]);
};

/** The name of every category, alphabetically. */
export const getCategoryNames = () => sortTags([...getTags(), ...starsService.getAllTags()]);

/**
 * A typed tag, spelled like the category that differs from it only in case, if
 * there is one. So "drama" doesn't become a second category beside "Drama".
 */
export const matchSpelling = (typed) => {
  const tag = String(typed ?? '').trim();
  const names = getCategoryNames();
  if (names.includes(tag)) return tag;
  return names.find((name) => name.toLowerCase() === tag.toLowerCase()) || tag;
};

/**
 * Add a tag for videos, unless it is there already.
 * @returns {string} the tag as it is spelled in the list
 */
export const addTag = (typed) => {
  const tag = matchSpelling(typed);
  const stored = readTags();
  if (tag && !stored.includes(tag)) storage.setItem(storage.KEYS.TAGS, sortTags([...stored, tag]));
  return tag;
};

/* ------------------------------------------------------------------ *
 * Filtering by several tags
 *
 * Whether to show what has any of the selected tags, or only what has all of
 * them. The choice is remembered per browser, like the theme.
 * ------------------------------------------------------------------ */

export const getMatchAll = () => storage.getItem(storage.KEYS.MATCH_ALL_TAGS, false) === true;

export const setMatchAll = (matchAll) => storage.setItem(storage.KEYS.MATCH_ALL_TAGS, matchAll);

/* ------------------------------------------------------------------ *
 * Deleting
 *
 * A tag can be deleted for videos, for stars, or for both. No video or star
 * is deleted, and each keeps all of its other tags and fields.
 * ------------------------------------------------------------------ */

/**
 * The last step of a delete: drop the tag from the list, and its cover, unless
 * something still has it. It comes last, so that if taking the tag off throws
 * (e.g. storage quota), the category is still there to try again.
 */
const forgetUnused = (tag) => {
  if (favoritesService.listAll().some((video) => video.tags.includes(tag))) return;

  const stored = readTags();
  if (stored.includes(tag)) storage.setItem(storage.KEYS.TAGS, stored.filter((existing) => existing !== tag));
  if (!starsService.withTag(tag).length) clearCategoryThumbnail(tag);
};

/** Delete a tag for videos. Stars that have it keep it. */
export const deleteVideoTag = (tag) => {
  favoritesService.removeTagEverywhere(tag);
  forgetUnused(tag);
};

/**
 * Delete a tag for stars. Videos that have it themselves keep it, but not as a
 * repeat of their own star's tag (see favoritesService).
 */
export const deleteStarTag = (tag) => {
  const names = starsService.withTag(tag).map((star) => star.Name);
  if (!names.length) return;

  starsService.removeTagEverywhere(tag);
  favoritesService.removeTagsFromVideosOf(names, [tag]);
  forgetUnused(tag);
};

/** Delete a category: the tag goes for videos and stars alike. */
export const deleteTag = (tag) => {
  deleteVideoTag(tag);
  deleteStarTag(tag);
};

/* ------------------------------------------------------------------ *
 * Category cover images
 *
 * By default a category's card picture is chosen automatically. A manual
 * pick, stored as `{ [tag]: imageUrl }`, overrides that. The URL is stored
 * rather than a video id so the cover survives untouched as long as the
 * picture is still used by some video in the category.
 * ------------------------------------------------------------------ */

const readThumbnailOverrides = () => {
  const stored = storage.getItem(storage.KEYS.CATEGORY_THUMBNAILS, {});
  return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
};

/** The manually chosen cover for a category, or null when it is automatic. */
export const getCategoryThumbnail = (tag) => readThumbnailOverrides()[tag] || null;

/** Pin a category's card image to a specific thumbnail. */
export const setCategoryThumbnail = (tag, imageUrl) => {
  storage.setItem(storage.KEYS.CATEGORY_THUMBNAILS, { ...readThumbnailOverrides(), [tag]: imageUrl });
};

/** Drop the manual pick so the category goes back to an automatic cover. */
export const clearCategoryThumbnail = (tag) => {
  const current = readThumbnailOverrides();
  if (!(tag in current)) return;

  const next = { ...current };
  delete next[tag];
  storage.setItem(storage.KEYS.CATEGORY_THUMBNAILS, next);
};

/**
 * Give as many tags as possible a thumbnail no other tag is using.
 *
 * This is a maximum bipartite matching between tags and image URLs, solved
 * with Kuhn's augmenting-path algorithm: each tag claims a free image, and if
 * every candidate is taken it asks the current holder to move to one of *its*
 * other candidates, recursively. That reshuffling is what a greedy first-come
 * pick cannot do — it is why a tag with options gives way to a tag with none.
 *
 * Deterministic: tags are processed in the caller's sorted order and each
 * tag's candidates keep the order the videos were read in, so the same data
 * always produces the same assignment.
 *
 * Manually pinned covers are seeded first and are never moved — a user's
 * explicit choice outranks the algorithm, and holding its image also stops
 * another category from taking it.
 *
 * @param {string[]} orderedTags
 * @param {Map<string, Set<string>>} candidatesByTag
 * @param {Map<string, string>} pinnedByTag
 * @returns {Map<string, string>} tag -> assigned image URL
 */
const matchDistinctThumbnails = (orderedTags, candidatesByTag, pinnedByTag) => {
  const tagByImage = new Map();
  const imageByTag = new Map();

  pinnedByTag.forEach((image, tag) => {
    // Two categories may be pinned to the same picture on purpose; both keep
    // it, and the first one recorded holds the slot against auto-assignment.
    if (!tagByImage.has(image)) tagByImage.set(image, tag);
    imageByTag.set(tag, image);
  });

  const claim = (tag, visitedImages) => {
    // A pinned category never gives up its image to make room for another.
    if (pinnedByTag.has(tag)) return false;

    for (const image of candidatesByTag.get(tag)) {
      if (visitedImages.has(image)) continue;
      visitedImages.add(image);

      const holder = tagByImage.get(image);
      // Free image, or the current holder can be rehoused elsewhere.
      if (holder === undefined || claim(holder, visitedImages)) {
        tagByImage.set(image, tag);
        imageByTag.set(tag, image);
        return true;
      }
    }
    return false;
  };

  orderedTags.forEach((tag) => {
    if (!pinnedByTag.has(tag)) claim(tag, new Set());
  });
  return imageByTag;
};

/**
 * Every category, paired with a thumbnail to represent it on the Category page.
 *
 * Thumbnails are made as distinct as the data allows. Because one video can
 * carry several tags, simply taking each tag's first image made every tag on a
 * shared video show the same picture. Instead the tag→image choice is solved
 * as a maximum bipartite matching (see `matchDistinctThumbnails`), so a tag
 * that has alternatives yields its contested image to a tag that has none.
 *
 * A tag only repeats another tag's image when it genuinely has no other
 * candidate; a tag with no usable image at all gets `imageUrl: null` and the
 * card falls back to a lettered tile.
 *
 * A manually chosen cover always wins, provided the picture is still in use
 * by a video in that category — otherwise the pick is stale (its video was
 * un-tagged or deleted) and the automatic choice takes over again.
 *
 * @returns {{name: string, imageUrl: string|null, isPinned: boolean}[]} sorted by name
 */
export const getCategories = () => {
  const overrides = readThumbnailOverrides();
  const ordered = getCategoryNames();

  /** tag -> distinct candidate image URLs, in a stable order */
  const candidatesByTag = new Map(ordered.map((name) => [name, new Set()]));
  favoritesService.listAll().forEach((video) => {
    if (!video.imageUrl) return;
    favoritesService.categoriesOf(video).forEach((tag) => candidatesByTag.get(tag).add(video.imageUrl));
  });

  // Only honour a pick that still points at a picture inside the category.
  const pinnedByTag = new Map();
  ordered.forEach((name) => {
    const pick = overrides[name];
    if (pick && candidatesByTag.get(name).has(pick)) {
      pinnedByTag.set(name, pick);
    }
  });

  const assigned = matchDistinctThumbnails(ordered, candidatesByTag, pinnedByTag);

  return ordered.map((name) => ({
    name,
    // Fall back to a shared image only when matching proved none is free —
    // showing the real (duplicated) thumbnail beats showing a blank tile.
    imageUrl: assigned.get(name) || [...candidatesByTag.get(name)][0] || null,
    isPinned: pinnedByTag.has(name),
  }));
};
