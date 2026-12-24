import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { rememberPlace, returnToPlace } from '../../utils/historyPlace';

/**
 * A page opens at its top; going back to one returns to where it was left, so
 * opening a star from the middle of the grid doesn't lose your place.
 */
const ScrollKeeper = () => {
  const location = useLocation();
  const goingBack = useNavigationType() === 'POP';
  const current = useRef(location);

  // The browser's own attempt at this would come last and undo ours, so it is
  // left to do it only when the site is reloaded.
  useEffect(() => {
    const letBrowserRestore = () => {
      window.history.scrollRestoration = 'auto';
    };
    window.history.scrollRestoration = 'manual';
    window.addEventListener('pagehide', letBrowserRestore);
    return () => window.removeEventListener('pagehide', letBrowserRestore);
  }, []);

  useLayoutEffect(() => {
    if (goingBack) returnToPlace(location);
    else window.scrollTo(0, 0);
    return () => rememberPlace(current.current);
    // Only when the page changes: a new filter on the same page leaves it be.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  useLayoutEffect(() => {
    current.current = location;
  });

  return null;
};

export default ScrollKeeper;
