/** Alphabetical order, ignoring case and accents. */
export const compareNames = new Intl.Collator(undefined, { sensitivity: 'base' }).compare;

/** The tags in a stored value, ignoring anything malformed in older data. */
export const toTags = (value) =>
  Array.isArray(value) ? value.filter((tag) => typeof tag === 'string' && tag.trim()) : [];

/** Each tag once, alphabetically. */
export const sortTags = (tags) => [...new Set(tags)].sort(compareNames);
