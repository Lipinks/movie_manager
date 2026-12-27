/** Alphabetical order, ignoring case and accents. */
export const compareNames = new Intl.Collator(undefined, { sensitivity: 'base' }).compare;

/** The tags in a stored value, ignoring anything malformed in older data. */
export const toTags = (value) =>
  Array.isArray(value) ? value.filter((tag) => typeof tag === 'string' && tag.trim()) : [];

/** Each tag once, alphabetically. */
export const sortTags = (tags) => [...new Set(tags)].sort(compareNames);

/**
 * Whether something with the tags `own` belongs in a list filtered by the
 * selected ones: with `matchAll` it needs every one of them, otherwise any one
 * will do. With none selected, everything belongs.
 */
export const matchesTags = (own, selected, matchAll) => {
  if (!selected.length) return true;
  const has = (tag) => own.includes(tag);
  return matchAll ? selected.every(has) : selected.some(has);
};

/**
 * The items that have the most of the selected tags first. Those that have
 * equally many keep the order they came in.
 *
 * @param {Array} items
 * @param {(item) => string[]} tagsOf
 * @param {string[]} selected
 * @returns {Array} a new array
 */
export const bestMatchFirst = (items, tagsOf, selected) => {
  const hits = new Map(
    items.map((item) => {
      const own = tagsOf(item);
      return [item, selected.filter((tag) => own.includes(tag)).length];
    })
  );
  return [...items].sort((a, b) => hits.get(b) - hits.get(a));
};
