import * as starsService from './starsService';
import * as favoritesService from './favoritesService';
import * as tagService from './tagService';
import * as updatesService from './updatesService';
import * as instagramService from './instagramService';
import * as instagramPosts from './instagramPosts';
import { toStarKey, toDisplayName } from '../utils/starName';
import { getHostname } from '../utils/url';
import { SHOW_INSTAGRAM } from '../features';

/**
 * Search across the whole app: stars, videos, categories, Instagram accounts,
 * Updates sites and Gallery photos.
 *
 * Everything except the Gallery is already in memory, so searching is a
 * plain scan with no index or network. It starts at MIN_QUERY_LENGTH letters;
 * measured on 3,000 videos, a keystroke then costs about 0.3 ms. Gallery
 * photos live only in Drive, so only the folders opened this visit (the
 * Gallery's session cache) are searched.
 */

/** Case- and accent-insensitive form used for all matching. */
export const normalize = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

const wordsOf = (query) => normalize(query).split(/\s+/).filter(Boolean);

/**
 * Searching starts once this many letters are typed. One or two letters
 * match nearly everything, and ranking thousands of results made each
 * keystroke stutter (a 1-letter search took ~66 ms on 3,000 videos).
 */
export const MIN_QUERY_LENGTH = 3;

/** True when the query has enough letters (spaces don't count) to search. */
export const isLongEnough = (query) => normalize(query).replace(/\s+/g, '').length >= MIN_QUERY_LENGTH;

/** Searchable text of a video: its name, its star and its categories. */
const videoText = (video) =>
  normalize([video.name, video.starName, ...favoritesService.categoriesOf(video)].join(' '));

/**
 * True when a video matches every word of `query`, in any of its fields.
 * Used by the Videos page for "See all" results.
 */
export const videoMatches = (video, query) => {
  const words = wordsOf(query);
  if (!words.length) return true;
  const text = videoText(video);
  return words.every((word) => text.includes(word));
};

/* ------------------------------------------------------------------ *
 * Index
 * ------------------------------------------------------------------ */

/** Photos from the Gallery folders opened this visit (see gallery.js's cache). */
const readGalleryCache = () => {
  const rootId = sessionStorage.getItem('galleryFolderId');
  const folders = [];
  for (let i = 0; i < sessionStorage.length; i += 1) {
    const key = sessionStorage.key(i);
    if (!key?.startsWith('galleryFolder_')) continue;
    try {
      folders.push({ id: key.slice('galleryFolder_'.length), ...JSON.parse(sessionStorage.getItem(key)) });
    } catch {
      // A damaged cache entry just isn't searched.
    }
  }

  const folderNames = new Map([[rootId, 'Gallery']]);
  folders.forEach((folder) => (folder.folders || []).forEach((sub) => folderNames.set(sub.id, sub.name)));

  return folders.flatMap((folder) =>
    (folder.images || []).map((image) => ({ ...image, folderName: folderNames.get(folder.id) || 'Gallery' }))
  );
};

const entry = (id, title, fields, payload) => ({
  id,
  title,
  titleText: normalize(title),
  text: normalize([title, ...fields].join(' ')),
  ...payload,
});

/**
 * Snapshot of everything searchable. Built when the search panel opens, so it
 * always reflects the latest edits and anything auto-sync brought in.
 */
export const buildIndex = () => {
  const videos = favoritesService.listAll();
  const stars = starsService.getStars();

  // Videos only know their star's lowercased name; show it as it was typed.
  const starNames = new Map(stars.map((star) => [toStarKey(star.Name), star.Name]));
  const nameOfStar = (key) => starNames.get(key) || toDisplayName(key);

  const videoCountByStar = new Map();
  const videoCountByTag = new Map();
  videos.forEach((video) => {
    videoCountByStar.set(video.starName, (videoCountByStar.get(video.starName) || 0) + 1);
    favoritesService.categoriesOf(video).forEach((tag) => videoCountByTag.set(tag, (videoCountByTag.get(tag) || 0) + 1));
  });

  return {
    stars: stars.map((star, i) =>
      entry(`star-${i}`, star.Name, star.Tags || [], {
        imageUrl: star.Image_Link,
        starKey: toStarKey(star.Name),
        videoCount: videoCountByStar.get(toStarKey(star.Name)) || 0,
      })
    ),
    videos: videos.map((video) =>
      entry(`video-${video.starName}-${video.id}`, video.name, [video.starName, ...favoritesService.categoriesOf(video)], {
        imageUrl: video.imageUrl,
        url: video.url,
        starName: nameOfStar(video.starName),
        tags: favoritesService.categoriesOf(video),
      })
    ),
    categories: tagService.getCategoryNames().map((tag) =>
      entry(`category-${tag}`, tag, [], { videoCount: videoCountByTag.get(tag) || 0 })
    ),
    instagram: instagramService.getAccounts().map((username) =>
      entry(`instagram-${username}`, username, [`@${username}`], {
        url: instagramService.profileUrl(username),
        imageUrl: instagramPosts.getPosts()[username]?.post?.image,
      })
    ),
    updates: updatesService.getSites().map((site) =>
      entry(`site-${site.id}`, site.name, [getHostname(site.url)], {
        url: site.url,
        hostname: getHostname(site.url),
        isVPN: Boolean(site.isVPN),
      })
    ),
    gallery: readGalleryCache().map((image) =>
      entry(`photo-${image.id}`, image.name, [image.folderName], { image, folderName: image.folderName })
    ),
  };
};

/* ------------------------------------------------------------------ *
 * Search
 * ------------------------------------------------------------------ */

export const GROUPS = [
  { key: 'stars', label: 'Actors' },
  { key: 'videos', label: 'Videos' },
  { key: 'categories', label: 'Categories' },
  SHOW_INSTAGRAM && { key: 'instagram', label: 'Instagram' },
  { key: 'updates', label: 'Updates' },
  { key: 'gallery', label: 'Gallery' },
].filter(Boolean);

/** Alphabetical order on the already-normalized names: a plain comparison, far
 * cheaper per call than localeCompare when sorting hundreds of results. */
const byTitle = (a, b) => (a.titleText < b.titleText ? -1 : a.titleText > b.titleText ? 1 : 0);

/** Higher is better: the name starting with the query beats a match elsewhere. */
const score = (item, phrase, words) => {
  if (item.titleText.startsWith(phrase)) return 3;
  const titleWords = item.titleText.split(/\s+/);
  if (words.every((word) => titleWords.some((titleWord) => titleWord.startsWith(word)))) return 2;
  if (words.every((word) => item.titleText.includes(word))) return 1;
  return 0; // matched through another field (a star, a tag, a folder)
};

/**
 * @param {ReturnType<typeof buildIndex>} index
 * @param {string} query  every word must appear somewhere in the item
 * @returns {{key: string, label: string, total: number, items: object[]}[]}
 *          groups with at least one match, each sorted best first; empty
 *          until the query has MIN_QUERY_LENGTH letters
 */
export const search = (index, query) => {
  if (!isLongEnough(query)) return [];
  const phrase = normalize(query);
  const words = wordsOf(query);

  return GROUPS.map(({ key, label }) => {
    const items = (index[key] || [])
      .filter((item) => words.every((word) => item.text.includes(word)))
      .map((item) => ({ item, rank: score(item, phrase, words) }))
      .sort((a, b) => b.rank - a.rank || byTitle(a.item, b.item))
      .map(({ item }) => item);
    return { key, label, total: items.length, items };
  }).filter((group) => group.total > 0);
};
