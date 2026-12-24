/**
 * How each page in the browser's history was left, so that going back to one
 * finds it that way. Kept until the site is reloaded.
 *
 * A place is which card was at the top of the screen, and how far from its
 * edge, rather than how many pixels down the page was: cards far from the
 * screen aren't laid out, so the height above one is only an estimate.
 */
const places = new Map();
const idOf = ({ key, pathname }) => `${key} ${pathname}`;

const cardsOnPage = () => [...document.querySelectorAll('main .media-card')];

/** Call while the page is still on screen. */
export const rememberPlace = (location) => {
  const cards = cardsOnPage();
  const index = cards.findIndex((card) => card.getBoundingClientRect().bottom > 0);
  places.set(idOf(location), {
    scrollY: window.scrollY,
    cardCount: cards.length,
    index,
    top: cards[index]?.getBoundingClientRect().top,
  });
};

/** How many cards were shown, for lists that show a part at a time. */
export const cardCountAt = (location) => places.get(idOf(location))?.cardCount || 0;

export const returnToPlace = (location) => {
  const { scrollY = 0, index, top } = places.get(idOf(location)) || {};
  const card = scrollY > 0 && cardsOnPage()[index];
  if (!card) {
    window.scrollTo(0, scrollY);
    return;
  }

  const align = () => window.scrollTo(0, window.scrollY + card.getBoundingClientRect().top - top);
  align();
  // Once more after the cards around it have been drawn, at their real height.
  requestAnimationFrame(() => requestAnimationFrame(() => card.isConnected && align()));
};
