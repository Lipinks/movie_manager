import { refreshOpenPages } from '../../hooks/useRemoteRefresh';

/**
 * The Undo button for the message that says something was deleted:
 *
 *   notify('Deleted “Night Walk”.', 'ok', undo(() => favoritesService.restore(removed)));
 *
 * `putBack` goes through the services, not through the page that deleted: by
 * the time Undo is pressed, another page may be open. That one reads its data
 * again.
 */
export const undo = (putBack) => ({
  label: 'Undo',
  onAction: () => {
    putBack();
    refreshOpenPages();
  },
});
