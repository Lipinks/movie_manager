import { useState, useMemo, useCallback } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { cardCountAt } from '../utils/historyPlace';

/**
 * Show a long list a page at a time.
 *
 * Rendering thousands of cards at once makes a page slow to open and slow to
 * filter, so callers render `visible` and offer `showMore` (see ShowMore).
 * Going back to a page shows as many as when it was left.
 *
 * @param {Array}  items     the full list, already filtered and sorted
 * @param {number} pageSize  how many to show at first, and per "show more"
 * @param {string} resetKey  when this changes (a new filter, say), the list
 *                           starts again from the first page
 * @returns {{visible: Array, remaining: number, showMore: () => void}}
 */
export const usePaged = (items, pageSize, resetKey = '') => {
  const location = useLocation();
  const cameBack = useNavigationType() === 'POP';
  const firstCount = cameBack ? Math.max(pageSize, cardCountAt(location)) : pageSize;

  // Storing the key beside the count resets the page during render when the
  // key changes, without an extra effect-driven render.
  const [page, setPage] = useState({ key: resetKey, count: firstCount });
  const count = page.key === resetKey ? page.count : firstCount;

  const showMore = useCallback(() => {
    setPage((prev) => ({
      key: resetKey,
      count: (prev.key === resetKey ? prev.count : firstCount) + pageSize,
    }));
  }, [resetKey, pageSize, firstCount]);

  const visible = useMemo(() => items.slice(0, count), [items, count]);

  return { visible, remaining: Math.max(0, items.length - count), showMore };
};
