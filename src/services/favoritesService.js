import * as storage from '../utils/storage';
import * as starsService from './starsService';
import { toStarKey } from '../utils/starName';
import { nowInIST } from '../utils/dateUtils';
import { toTags } from '../utils/tags';

/**
 * Single owner of the favorites (videos) store.
 *
 * On disk the shape is `{ [starKey]: Video[] }`. Previously every caller
 * (StarDetails, VideosPage, StarManager) re-implemented "read the map, splice
 * my star's array, write it back" — each with its own casing rules, and each
 * mutating the object handed out by the storage cache. Everything now goes
 * through these helpers, which always build new objects before persisting.
 */

/** Monotonic id generator — Date.now() alone collides on rapid successive adds. */
let lastIssuedId = 0;
const createId = () => {
  const now = Date.now();
  lastIssuedId = now > lastIssuedId ? now : lastIssuedId + 1;
  return lastIssuedId;
};

const readMap = () => {
  const raw = storage.getItem(storage.KEYS.FAVORITES, {});
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
};

const readList = (starKey) => {
  const list = readMap()[starKey];
  return Array.isArray(list) ? list : [];
};

/** Persist one star's list, dropping the key entirely when it empties out. */
const writeList = (starKey, list) => {
  const next = { ...readMap() };
  if (list.length) next[starKey] = list;
  else delete next[starKey];
  storage.setItem(storage.KEYS.FAVORITES, next);
};

/** The whole map, as stored. Read-only — do not mutate. */
export const getAll = () => readMap();

/* ------------------------------------------------------------------ *
 * Listing
 *
 * A star's tags file all of its videos too, so a listed video carries them as
 * `starTags`, beside its own `tags` and the `starName` key it is stored under.
 * A tag that both have would only repeat itself, so it is left out of `tags`:
 * earlier versions of the app copied a star's tags onto each of its videos.
 * ------------------------------------------------------------------ */

const ownTags = (video) => toTags(video.tags);

/** star key -> that star's tags. Stars that share a name share their videos. */
const tagsByStar = () => {
  const byStar = new Map();
  starsService.getStars().forEach((star) => {
    const key = toStarKey(star.Name);
    byStar.set(key, [...new Set([...(byStar.get(key) || []), ...starsService.getTags(star)])]);
  });
  return byStar;
};

const toListed = (video, starName, starTags = []) => ({
  ...video,
  starName,
  starTags,
  tags: ownTags(video).filter((tag) => !starTags.includes(tag)),
});

/** What is stored of a listed video. */
const toStored = ({ starName, starTags, ...fields }) => fields;

/** A record with `isFavorite: true`, or without the field: nothing else is stored for it. */
const withFavorite = ({ isFavorite, ...fields }) => (isFavorite ? { ...fields, isFavorite: true } : fields);

/** Names one video among all of them: ids are only unique within a star. */
const refKey = ({ starName, id }) => `${toStarKey(starName)}::${id}`;

/** Videos belonging to one star. */
export const listForStar = (starName) => {
  const key = toStarKey(starName);
  const starTags = tagsByStar().get(key);
  return readList(key).map((video) => toListed(video, key, starTags));
};

/** Every video across every star. */
export const listAll = () => {
  const starTags = tagsByStar();
  return Object.entries(readMap()).flatMap(([key, list]) =>
    (Array.isArray(list) ? list : []).map((video) => toListed(video, key, starTags.get(key)))
  );
};

/** Every category a listed video is in: its own tags and its star's. */
export const categoriesOf = ({ tags = [], starTags = [] }) => [...tags, ...starTags];

export const isInCategory = (video, name) => categoriesOf(video).includes(name);

/**
 * Append a video to a star.
 * @returns the stored record, stamped with `starName`.
 */
export const add = (starName, video) => {
  const key = toStarKey(starName);
  const record = withFavorite({
    ...toStored(video),
    id: createId(),
    tags: ownTags(video),
    creation: nowInIST(),
  });

  writeList(key, [...readList(key), record]);
  return { ...record, starName: key };
};

/**
 * Patch an existing video in place.
 * @returns the updated record stamped with `starName`, or null when not found.
 */
export const update = (starName, id, patch) => {
  const key = toStarKey(starName);
  const list = readList(key);
  if (!list.some((video) => video.id === id)) return null;

  const merged = withFavorite({ ...list.find((video) => video.id === id), ...toStored(patch), modification: nowInIST() });

  writeList(key, list.map((video) => (video.id === id ? merged : video)));
  return { ...merged, starName: key };
};

/**
 * Move a video to another star, saving `patch` with it. It keeps its id and
 * creation time. Both lists change in one storage write, so the video can't be
 * lost or left under both stars.
 * @returns the moved record stamped with `starName`, or null when not found.
 */
export const move = (fromStar, id, toStar, patch = {}) => {
  const from = toStarKey(fromStar);
  const to = toStarKey(toStar);
  if (!to) return null;
  if (from === to) return update(fromStar, id, patch);

  const source = readList(from);
  const video = source.find((item) => item.id === id);
  if (!video) return null;

  const target = readList(to);
  const moved = withFavorite({
    ...video,
    ...toStored(patch),
    // Ids only have to be unique within a star, so older data can clash.
    id: target.some((item) => item.id === id) ? createId() : id,
    modification: nowInIST(),
  });

  const next = { ...readMap(), [to]: [...target, moved] };
  const left = source.filter((item) => item.id !== id);
  if (left.length) next[from] = left;
  else delete next[from];
  storage.setItem(storage.KEYS.FAVORITES, next);
  return { ...moved, starName: to };
};

/**
 * Move several videos to one star. Those that are filed under it already stay
 * as they are.
 * @param {{starName: string, id: number}[]} videoRefs
 * @returns {number} how many were moved
 */
export const moveMany = (videoRefs, toStar) =>
  videoRefs.filter((ref) => toStarKey(ref.starName) !== toStarKey(toStar) && move(ref.starName, ref.id, toStar)).length;

/* ------------------------------------------------------------------ *
 * Removing, and putting back
 *
 * What is removed is handed back as { starName, video, index } entries, the
 * index being the video's place in its star's list, so that an Undo can put
 * each one back where it was (see `restore`).
 * ------------------------------------------------------------------ */

/**
 * Remove several videos, of any stars, in one storage write.
 * @param {{starName: string, id: number}[]} videoRefs
 * @returns {{starName: string, video: object, index: number}[]} what was removed
 */
export const removeMany = (videoRefs) => {
  const wanted = new Set(videoRefs.map(refKey));
  const removed = [];
  const next = {};

  Object.entries(readMap()).forEach(([starKey, list]) => {
    const kept = (Array.isArray(list) ? list : []).filter((video, index) => {
      if (!wanted.has(`${starKey}::${video.id}`)) return true;
      removed.push({ starName: starKey, video, index });
      return false;
    });
    // A star's entry goes when its list empties out.
    if (kept.length) next[starKey] = kept;
  });

  if (removed.length) storage.setItem(storage.KEYS.FAVORITES, next);
  return removed;
};

/** Remove a single video from a star. Returns what was removed, like `removeMany`. */
export const remove = (starName, id) => removeMany([{ starName, id }]);

/**
 * Remove every video belonging to a star (used when the star itself is
 * deleted). Returns what was removed, like `removeMany`.
 */
export const removeStar = (starName) => {
  const key = toStarKey(starName);
  const removed = readList(key).map((video, index) => ({ starName: key, video, index }));
  if (removed.length) writeList(key, []);
  return removed;
};

/**
 * Put back what was removed. Each video goes to the place it had, unless one
 * with its id is in the list again.
 * @param {{starName: string, video: object, index: number}[]} removed
 */
export const restore = (removed) => {
  if (!removed.length) return;
  const next = { ...readMap() };

  // In the order of their places, so that each lands where it was.
  [...removed]
    .sort((a, b) => a.index - b.index)
    .forEach(({ starName, video, index }) => {
      const list = Array.isArray(next[starName]) ? [...next[starName]] : [];
      if (list.some((other) => other.id === video.id)) return;
      list.splice(Math.min(index, list.length), 0, video);
      next[starName] = list;
    });

  storage.setItem(storage.KEYS.FAVORITES, next);
};

/* ------------------------------------------------------------------ *
 * Tag membership
 *
 * A tag is metadata *about* a video, so these operations only ever rewrite
 * a video's `tags` array — never its other fields, and never the video
 * itself. They also deliberately do not stamp `modification`: re-filing a
 * video under a category is not an edit of the video's own content, and
 * stamping it would reshuffle the "sort by modified time" view.
 *
 * Each helper rewrites the whole map in a single storage write, so a bulk
 * change across many stars cannot be left half-applied. When no video changes,
 * nothing is written, and so nothing is uploaded either.
 * ------------------------------------------------------------------ */

const hasTag = (video, tag) => ownTags(video).includes(tag);

/** Rebuild every star's list through `transform`, persisting once. */
const rewriteAllVideos = (transform) => {
  const current = readMap();
  const next = {};
  let changed = false;

  Object.entries(current).forEach(([starKey, list]) => {
    next[starKey] = (Array.isArray(list) ? list : []).map((video) => {
      const result = transform(video, starKey);
      if (result !== video) changed = true;
      return result;
    });
  });

  if (changed) storage.setItem(storage.KEYS.FAVORITES, next);
};

/**
 * Tag the given videos with `tag`, leaving their existing tags untouched.
 * Videos that already carry the tag are skipped, so it cannot be duplicated.
 *
 * @param {{starName: string, id: number}[]} videoRefs
 * @param {string} tag
 */
export const addTagToVideos = (videoRefs, tag) => {
  const wanted = new Set(videoRefs.map(refKey));
  if (!wanted.size) return;

  rewriteAllVideos((video, starKey) => {
    if (!wanted.has(`${starKey}::${video.id}`) || hasTag(video, tag)) return video;
    return { ...video, tags: [...ownTags(video), tag] };
  });
};

/** Un-tag a single video. The video and its other tags are left intact. */
export const removeTagFromVideo = (starName, id, tag) => {
  const key = toStarKey(starName);

  rewriteAllVideos((video, starKey) => {
    if (starKey !== key || video.id !== id || !hasTag(video, tag)) return video;
    return { ...video, tags: video.tags.filter((existing) => existing !== tag) };
  });
};

/**
 * Take `tags` off all videos of these stars, for when the stars have them
 * themselves, or had them until now. Each video keeps its other tags.
 */
export const removeTagsFromVideosOf = (starNames, tags) => {
  const keys = new Set(starNames.map(toStarKey));

  rewriteAllVideos((video, starKey) => {
    if (!keys.has(starKey) || !tags.some((tag) => hasTag(video, tag))) return video;
    return { ...video, tags: video.tags.filter((existing) => !tags.includes(existing)) };
  });
};

/**
 * Strip `tag` from every video that carries it. Used when a category is
 * deleted — no video is removed, only the association.
 */
export const removeTagEverywhere = (tag) => {
  rewriteAllVideos((video) => {
    if (!hasTag(video, tag)) return video;
    return { ...video, tags: video.tags.filter((existing) => existing !== tag) };
  });
};

/* ------------------------------------------------------------------ *
 * Favourites: `video.isFavorite`
 *
 * Like a tag, it says something about a video rather than changing it, so it
 * doesn't stamp `modification` either.
 * ------------------------------------------------------------------ */

/**
 * Make the given videos favourites, or take that away from them.
 * @param {{starName: string, id: number}[]} videoRefs
 * @param {boolean} isFavorite
 */
export const setFavorite = (videoRefs, isFavorite) => {
  const wanted = new Set(videoRefs.map(refKey));
  if (!wanted.size) return;

  rewriteAllVideos((video, starKey) => {
    if (!wanted.has(`${starKey}::${video.id}`) || Boolean(video.isFavorite) === isFavorite) return video;
    const { isFavorite: was, ...rest } = video;
    return isFavorite ? { ...rest, isFavorite: true } : rest;
  });
};
