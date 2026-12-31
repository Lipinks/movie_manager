import { useEffect } from 'react';

/** Open pop-ups; the page scrolls again once the last one closes. */
let locks = 0;

/** Whether a pop-up, or the cover shown during a Fetch or Sync, is over the page. */
export const isPopupOpen = () => locks > 0;

/**
 * Keeps the page behind a pop-up from scrolling while the pop-up is open. The
 * scrollbar's width is kept as a gap (see .scroll-locked in styles/theme.css),
 * so the page doesn't shift sideways when the scrollbar goes away.
 */
export const useScrollLock = () => {
  useEffect(() => {
    const root = document.documentElement;
    if (locks === 0) {
      root.style.setProperty('--scrollbar-gap', `${Math.max(0, window.innerWidth - root.clientWidth)}px`);
      root.classList.add('scroll-locked');
    }
    locks += 1;

    return () => {
      locks -= 1;
      if (locks === 0) {
        root.classList.remove('scroll-locked');
        root.style.removeProperty('--scrollbar-gap');
      }
    };
  }, []);
};
