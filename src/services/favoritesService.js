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
  const record = {
    ...toStored(video),
    id: createId(),
    tags: ownTags(video),
    creation: nowInIST(),
  };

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

  const merged = { ...list.find((video) => video.id === id), ...toStored(patch), modification: nowInIST() };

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
  const moved = {
    ...video,
    ...toStored(patch),
    // Ids only have to be unique within a star, so older data can clash.
    id: target.some((item) => item.id === id) ? createId() : id,
    modification: nowInIST(),
  };

  const next = { ...readMap(), [to]: [...target, moved] };
  const left = source.filter((item) => item.id !== id);
  if (left.length) next[from] = left;
  else delete next[from];
  storage.setItem(storage.KEYS.FAVORITES, next);
  return { ...moved, starName: to };
};

/** Remove a single video from a star. */
export const remove = (starName, id) => {
  const key = toStarKey(starName);
  writeList(key, readList(key).filter((video) => video.id !== id));
};

/** Remove every video belonging to a star (used when the star itself is deleted). */
export const removeStar = (starName) => {
  writeList(toStarKey(starName), []);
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
  const wanted = new Set(videoRefs.map((ref) => `${toStarKey(ref.starName)}::${ref.id}`));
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
