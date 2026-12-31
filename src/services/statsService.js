import * as checkinService from './checkinService';
import * as favoritesService from './favoritesService';
import * as starsService from './starsService';
import * as tagService from './tagService';
import { nowInIST, toInputTime } from '../utils/dateUtils';
import { toSeconds } from '../utils/duration';
import { toStarKey, toDisplayName } from '../utils/starName';
import { compareNames } from '../utils/tags';

/**
 * The numbers behind the Stats page, counted from what the other services
 * hold. Nothing of it is stored.
 */

/** How many months the chart of added videos goes back, the current one included. */
const MONTHS_SHOWN = 12;

const shortMonth = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });
const fullMonth = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/**
 * The `count` months up to `latest` ("YYYY-MM"), oldest first.
 * @returns {{key: string, label: string, name: string, year: number}[]}
 */
export const monthsUpTo = (latest, count) => {
  const [year, month] = latest.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(Date.UTC(year, month - count + i, 1));
    return {
      key: date.toISOString().slice(0, 7),
      label: shortMonth.format(date),
      name: fullMonth.format(date),
      year: date.getUTCFullYear(),
    };
  });
};

/** The largest first; equal ones by name. */
const ranked = (rows) => [...rows].sort((a, b) => b.count - a.count || compareNames(a.name, b.name));

const countUp = (counts, key) => counts.set(key, (counts.get(key) || 0) + 1);

/**
 * @returns {{
 *   totals: {stars: number, videos: number, favorites: number, categories: number, seconds: number, timed: number},
 *   byStar: {key: string, name: string, count: number}[],  largest first
 *   byCategory: {name: string, count: number}[],           largest first
 *   months: {key: string, label: string, name: string, year: number, count: number}[],  oldest first
 *   undated: number,   videos that say nothing of when they were added
 * }}
 *   `timed` is how many videos have a duration; `seconds` is their sum.
 */
export const getStats = () => {
  const stars = starsService.getStars();
  const videos = favoritesService.listAll();

  const perStar = new Map();
  const perCategory = new Map();
  const perMonth = new Map();
  const totals = { stars: stars.length, videos: videos.length, favorites: 0, categories: 0, seconds: 0, timed: 0 };
  let undated = 0;

  videos.forEach((video) => {
    countUp(perStar, video.starName);
    favoritesService.categoriesOf(video).forEach((name) => countUp(perCategory, name));

    // Kept as "YYYY-MM-DDTHH:mm" in one time zone, so the month is read off it.
    const month = /^\d{4}-\d{2}/.exec(String(video.creation ?? ''))?.[0];
    if (month) countUp(perMonth, month);
    else undated += 1;

    const length = toSeconds(video.videoDuration);
    if (length) {
      totals.seconds += length;
      totals.timed += 1;
    }
    if (video.isFavorite) totals.favorites += 1;
  });

  totals.categories = tagService.getCategoryNames().length;

  // Videos are filed under a lowercased name; this is how the star spells it.
  const spelled = new Map(stars.map((star) => [toStarKey(star.Name), star.Name]));

  return {
    totals,
    byStar: ranked([...perStar].map(([key, count]) => ({ key, name: spelled.get(key) || toDisplayName(key), count }))),
    byCategory: ranked([...perCategory].map(([name, count]) => ({ name, count }))),
    months: monthsUpTo(nowInIST().slice(0, 7), MONTHS_SHOWN).map((month) => ({
      ...month,
      count: perMonth.get(month.key) || 0,
    })),
    undated,
  };
};

/* ------------------------------------------------------------------ *
 * Time on the site, from the check-ins
 * ------------------------------------------------------------------ */

/** How many days the chart of the time on the site goes back, today included. */
const DAYS_SHOWN = 14;

const dayName = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const monthOfDay = new Intl.DateTimeFormat('en', { month: 'short' });

/**
 * The `count` days up to the one `now` falls on, oldest first, as this
 * browser's time zone has them.
 * @returns {{key: string, label: string, month: string, name: string, start: number, end: number}[]}
 */
export const daysUpTo = (now, count) => {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  return Array.from({ length: count }, (_, i) => {
    const start = new Date(today);
    start.setDate(today.getDate() - (count - 1 - i));
    // By the calendar, not by adding 24 hours: a day can have 23 or 25.
    const end = new Date(start);
    end.setDate(start.getDate() + 1);
    return {
      key: toInputTime(start).slice(0, 10),
      label: String(start.getDate()),
      month: monthOfDay.format(start),
      name: dayName.format(start),
      start: start.getTime(),
      end: end.getTime(),
    };
  });
};

/** How much of a visit falls between two moments, in milliseconds. */
const overlap = (visit, start, end) => Math.max(0, Math.min(visit.end, end) - Math.max(visit.start, start));

/**
 * @returns {{
 *   now: number,
 *   open: number|null,   when the visit under way began
 *   count: number,       finished visits
 *   total: number,       ms on the site, the visit under way included up to now
 *   days: {key: string, label: string, month: string, name: string, ms: number}[],  oldest first
 *   sessions: {id: number, start: number, end: number}[],  the latest first
 * }}
 *   A visit over midnight counts for each day by the part that fell on it.
 */
export const getTimeStats = (now = Date.now()) => {
  const sessions = checkinService.getSessions();
  const open = checkinService.getOpen();
  const visits = open ? [...sessions, { start: open, end: Math.max(now, open) }] : sessions;

  return {
    now,
    open,
    count: sessions.length,
    total: visits.reduce((sum, visit) => sum + (visit.end - visit.start), 0),
    days: daysUpTo(now, DAYS_SHOWN).map(({ start, end, ...day }) => ({
      ...day,
      ms: visits.reduce((sum, visit) => sum + overlap(visit, start, end), 0),
    })),
    sessions,
  };
};
