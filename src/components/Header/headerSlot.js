import { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';
import { NARROW_SCREEN, useMediaQuery } from '../../hooks/useMediaQuery';

/**
 * Lets a page put its own buttons into the header (the Home page's Add Star,
 * Shuffle and Sort) while keeping their state in the page.
 *
 * App provides { slot, setSlot }; the Header hands setSlot its slot element,
 * and pages render <HeaderPageActions> into it.
 */
export const HeaderSlotContext = createContext(undefined);

/**
 * Render `children` in the header's page-actions slot. On phones, where the
 * header has no room for them, and outside an app with a header (tests, or a
 * page rendered on its own), they render in place instead.
 */
export const HeaderPageActions = ({ children }) => {
  const context = useContext(HeaderSlotContext);
  const narrow = useMediaQuery(NARROW_SCREEN);
  if (context === undefined || narrow) return children;
  // The slot appears once the header has rendered; until then, nothing.
  return context.slot ? createPortal(children, context.slot) : null;
};
