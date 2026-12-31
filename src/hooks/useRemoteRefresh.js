import { useEffect } from 'react';
import { onRemoteChange } from '../services/autoSyncService';

/** The `reload` of every page that is open. */
const openPages = new Set();

/**
 * Have the open page read its data again, after a change that didn't come
 * from the page itself: an Undo pressed in a message, perhaps after the page
 * that deleted was left for another.
 */
export const refreshOpenPages = () => openPages.forEach((reload) => reload());

/**
 * Re-read a page's data whenever auto-sync brings in changes from Drive (for
 * example, edits made on another device), and on `refreshOpenPages`.
 *
 * The page stays mounted, so open dialogs and half-typed forms are kept;
 * only the data the page shows is refreshed.
 *
 * @param {() => void} reload  must be stable (wrap it in useCallback)
 */
export const useRemoteRefresh = (reload) => {
  useEffect(() => onRemoteChange(() => reload()), [reload]);

  useEffect(() => {
    openPages.add(reload);
    return () => openPages.delete(reload);
  }, [reload]);
};
