import { toStarKey } from '../../utils/starName';
import { orderByRank } from '../../utils/randomOrder';

/**
 * The order the Home page shows stars in.
 *
 * It starts random each time the site is opened. Every star gets a random
 * rank that is kept until the site is reloaded, so going to a star and back,
 * or adding, editing or deleting one, leaves the other cards where they were.
 * Display only: the stored roster is never reordered.
 *
 * @typedef {{mode: 'random'|'name', ranks: Map<string, number>}} StarOrder
 */

/** @type {StarOrder} */
let current = { mode: 'random', ranks: new Map() };

/** @returns {StarOrder} the order in use for this visit */
export const getStarOrder = () => current;

/** Deal every star a new random position. */
export const shuffleStarOrder = () => {
  current = { mode: 'random', ranks: new Map() };
  return current;
};

/** Switch to A–Z, until the next shuffle or reload. */
export const sortStarOrderByName = () => {
  current = { ...current, mode: 'name' };
  return current;
};

const byName = (a, b) =>
  String(a.star?.Name ?? '').localeCompare(String(b.star?.Name ?? ''), undefined, { sensitivity: 'base' });

/**
 * @param {{star: object}[]} entries  stars in roster order
 * @param {StarOrder} order
 * @returns a new array in display order
 */
export const arrangeStars = (entries, { mode, ranks }) => {
  if (mode === 'name') return [...entries].sort(byName);
  return orderByRank(entries, ({ star }) => toStarKey(star?.Name), ranks);
};
