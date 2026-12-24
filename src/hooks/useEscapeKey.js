import { useEffect, useRef } from 'react';

/** What Esc closes, innermost last: only the last one hears the key. */
const open = [];

const handleKeyDown = (event) => {
  if (event.key === 'Escape' && !event.defaultPrevented) open[open.length - 1]?.current?.();
};

/**
 * Call `onEscape` when Esc is pressed while the component is mounted, so a
 * pop-up can be closed from the keyboard instead of clicking Cancel. With one
 * pop-up over another (a confirmation, say), only the top one closes.
 *
 * Something that handles Esc itself (the search panel, an open dropdown) stops
 * the key before it gets here.
 *
 * @param {() => void} onEscape
 */
export const useEscapeKey = (onEscape) => {
  const latest = useRef(onEscape);
  useEffect(() => {
    latest.current = onEscape;
  });

  useEffect(() => {
    if (open.length === 0) document.addEventListener('keydown', handleKeyDown);
    open.push(latest);
    return () => {
      open.splice(open.indexOf(latest), 1);
      if (open.length === 0) document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);
};
