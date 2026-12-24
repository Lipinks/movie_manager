import { useCallback, useSyncExternalStore } from 'react';

/** Phones and small tablets: the width where sidebars stack above the content. */
export const NARROW_SCREEN = '(max-width: 768px)';

/**
 * Whether a CSS media query matches; re-renders when that changes. Prefer
 * plain CSS: this is for markup that has to differ between screen sizes.
 */
export const useMediaQuery = (query) => {
  const subscribe = useCallback(
    (onChange) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener('change', onChange);
      return () => list?.removeEventListener('change', onChange);
    },
    [query]
  );
  return useSyncExternalStore(subscribe, () => Boolean(window.matchMedia?.(query)?.matches));
};
