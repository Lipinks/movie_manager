import * as storage from '../utils/storage';

/**
 * The saved YouTube embed list.
 *
 * URL parsing lives here rather than in the component so it is pure,
 * reusable and independently testable.
 *
 * What is played is always an address made here from the video's id, on
 * YouTube's own site. A saved entry is never used as the player's address as
 * it is: it comes from a paste, or from a file on Drive.
 */

const HOSTS = [
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
];

/** The letters a video id is made of. */
const VIDEO_ID = /^[\w-]+$/;

/** A YouTube address, with or without "https://", as a URL; null when it isn't one. */
const toYoutubeUrl = (address) => {
  const text = String(address ?? '').trim();
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    return HOSTS.includes(url.hostname.toLowerCase()) ? url : null;
  } catch {
    return null;
  }
};

/**
 * The id of the video an address is for, in any of YouTube's forms:
 * watch?v=…, youtu.be/…, /embed/…, /shorts/… and /live/…
 */
export const getVideoId = (address) => {
  const url = toYoutubeUrl(address);
  if (!url) return null;

  const [first, second] = url.pathname.split('/').filter(Boolean);
  let id = null;
  if (url.hostname.toLowerCase() === 'youtu.be') id = first;
  else if (first === 'watch') id = url.searchParams.get('v');
  else if (['embed', 'shorts', 'live', 'v'].includes(first)) id = second;

  return id && VIDEO_ID.test(id) ? id : null;
};

const embedUrl = (id) => `https://www.youtube.com/embed/${id}`;

/**
 * The address to save for a raw paste: a link to the video, or its <iframe>
 * embed code. '' when there is no YouTube video in it.
 */
export const extractEmbedUrl = (input) => {
  const trimmed = String(input ?? '').trim();
  const address = trimmed.startsWith('<iframe') ? trimmed.match(/src=["']([^"']+)["']/)?.[1] : trimmed;
  const id = getVideoId(address);
  return id ? embedUrl(id) : '';
};

/**
 * The address the player loads for a saved entry, starting by itself and where
 * the entry says to start. '' when the entry is not a YouTube video.
 */
export const playerUrl = (saved) => {
  const id = getVideoId(saved);
  if (!id) return '';
  const start = Number.parseInt(toYoutubeUrl(saved).searchParams.get('start'), 10);
  return `${embedUrl(id)}?autoplay=1${start > 0 ? `&start=${start}` : ''}`;
};

export const getVideos = () => {
  const stored = storage.getItem(storage.KEYS.YOUTUBE, []);
  return Array.isArray(stored) ? stored.filter((entry) => typeof entry === 'string') : [];
};

/**
 * Add a video.
 * @returns {{videos: string[], error: string|null}}
 */
export const addVideo = (rawInput) => {
  const videos = getVideos();
  const url = extractEmbedUrl(rawInput);

  if (!String(rawInput ?? '').trim()) return { videos, error: 'Enter a YouTube URL first.' };
  if (!url) return { videos, error: 'That does not look like a valid YouTube URL.' };
  if (videos.some((saved) => extractEmbedUrl(saved) === url)) {
    return { videos, error: 'This video is already in your collection.' };
  }

  const next = [...videos, url];
  storage.setItem(storage.KEYS.YOUTUBE, next);
  return { videos: next, error: null };
};

/** Remove the video at `index`; returns the new list. */
export const removeVideoAt = (index) => {
  const next = getVideos().filter((_, i) => i !== index);
  storage.setItem(storage.KEYS.YOUTUBE, next);
  return next;
};

/** Put a removed video back at `index`, unless it is in the list again; returns the list. */
export const restoreVideoAt = (url, index) => {
  const videos = getVideos();
  if (videos.includes(url)) return videos;

  const next = [...videos];
  next.splice(Math.min(index, next.length), 0, url);
  storage.setItem(storage.KEYS.YOUTUBE, next);
  return next;
};
