import * as storage from '../utils/storage';
import { compareNames } from '../utils/tags';
import * as starsService from './starsService';
import * as favoritesService from './favoritesService';

/**
 * Finds the pictures that don't load. The picture of every star and of every
 * video is tried once, a few at a time, the way a card shows it. Nothing is
 * tried until `start` is called, and nothing is stored: the answers last
 * until the page is reloaded.
 */

/** As many as a browser fetches from one site at a time, so the page stays usable meanwhile. */
const AT_ONCE = 6;

/** A picture that takes longer than this counts as one that doesn't load. */
export const TIMEOUT_MS = 20 * 1000;

const IDLE = { status: 'idle', checked: 0, failed: 0, total: 0 };

/** `status` is idle, running, done or stopped; the numbers count addresses, each tried once. */
let state = IDLE;
/** address -> whether it loaded. */
let answers = new Map();
/** Every address of this run, tried or still waiting: none is tried twice. */
let asked = new Set();
let waiting = [];
/** Ends each try that is under way, without an answer. */
const underWay = new Set();
/** Every star and video with its picture's address, until the data changes: each answer reads them. */
let pictures = null;
let stopFollowing = null;

const listeners = new Set();

/** @returns {() => void} unsubscribe */
export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** A new object after every change, also one in the stars or the videos. */
export const getState = () => state;

const change = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
};

const addressOf = (link) => String(link ?? '').trim();

const readPictures = () => {
  pictures = pictures || {
    stars: starsService.getStars().map((star) => ({ star, address: addressOf(star.Image_Link) })),
    videos: favoritesService
      .listAll()
      .map((video) => ({ video, address: addressOf(video.imageUrl) }))
      // By star, in the stars' own order; a star's videos stay in the order they were added.
      .sort((a, b) => compareNames(a.video.starName, b.video.starName)),
  };
  return pictures;
};

/** Whether the browser can show the picture at `address`; null when the try was ended. */
const loads = (address) =>
  new Promise((resolve) => {
    const image = new Image();
    const answer = (ok) => {
      clearTimeout(timer);
      underWay.delete(end);
      image.onload = null;
      image.onerror = null;
      // Lets go of a download that is still under way.
      image.src = '';
      resolve(ok);
    };
    const end = () => answer(null);
    const timer = setTimeout(() => answer(false), TIMEOUT_MS);

    underWay.add(end);
    image.onload = () => answer(true);
    image.onerror = () => answer(false);
    image.src = address;
  });

const tryOne = (address) =>
  loads(address).then((ok) => {
    if (ok === null) return;
    answers.set(address, ok);

    const checked = state.checked + 1;
    change({
      checked,
      failed: state.failed + (ok ? 0 : 1),
      status: checked >= state.total ? 'done' : state.status,
    });
    tryNext();
  });

const tryNext = () => {
  while (underWay.size < AT_ONCE && waiting.length) tryOne(waiting.shift());
};

/** Queue the addresses that this run hasn't had yet. @returns how many were new */
const ask = (addresses) => {
  const fresh = [...new Set(addresses)].filter((address) => address && !asked.has(address));
  fresh.forEach((address) => asked.add(address));
  waiting.push(...fresh);
  return fresh.length;
};

const allAddresses = () => {
  const { stars, videos } = readPictures();
  return [...stars, ...videos].map((picture) => picture.address);
};

const endTries = () => {
  waiting = [];
  [...underWay].forEach((end) => end());
};

/**
 * A picture that is changed after it was tried gets a try of its own, so that
 * one that was put right leaves the list.
 */
const follow = () => {
  stopFollowing =
    stopFollowing ||
    storage.subscribe((key) => {
      if (key !== storage.KEYS.STARS && key !== storage.KEYS.FAVORITES) return;
      pictures = null;

      const added = state.status === 'stopped' ? 0 : ask(allAddresses());
      change(added ? { status: 'running', total: state.total + added } : {});
      tryNext();
    });
};

/**
 * Try every picture from the start.
 * @returns false when there is no connection, so that nothing could load
 */
export const start = () => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

  endTries();
  answers = new Map();
  asked = new Set();
  pictures = null;
  follow();
  const total = ask(allAddresses());

  change({ status: total ? 'running' : 'done', checked: 0, failed: 0, total });
  tryNext();
  return true;
};

/** Leave the rest untried. What was found so far stays. */
export const stop = () => {
  if (state.status !== 'running') return;
  endTries();
  change({ status: 'stopped' });
};

/** Back to nothing tried: for signing out. */
export const reset = () => {
  endTries();
  answers = new Map();
  asked = new Set();
  pictures = null;
  stopFollowing?.();
  stopFollowing = null;
  change(IDLE);
};

/**
 * The stars and the videos without a picture, from the data as it is now:
 * `problem` is 'missing' when there is no link, 'broken' when it didn't load.
 * One whose picture was changed since is left out until the new one is tried.
 * @returns {{stars: object[], videos: object[]}}
 */
export const getProblems = () => {
  if (state.status === 'idle') return { stars: [], videos: [] };

  const withProblem = (picture) => ({
    ...picture,
    problem: !picture.address ? 'missing' : answers.get(picture.address) === false ? 'broken' : null,
  });
  const found = (list) => list.map(withProblem).filter((picture) => picture.problem);
  const { stars, videos } = readPictures();

  return { stars: found(stars), videos: found(videos) };
};
