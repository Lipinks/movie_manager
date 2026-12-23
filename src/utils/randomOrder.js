/**
 * A random order that holds still.
 *
 * Instead of shuffling an array (and having to shuffle again whenever it
 * changes), each item gets a random rank the first time it is seen, kept in
 * `ranks`. Re-reading, editing, adding or deleting items then leaves the
 * others where they were; an empty `ranks` map deals a new order.
 *
 * @param {Array} items
 * @param {(item) => string} keyOf  identifies an item; items sharing a key
 *        stay together in their original order
 * @param {Map<string, number>} ranks  filled in for items not seen before
 * @returns {Array} a new array; the input is not changed
 */
export const orderByRank = (items, keyOf, ranks) => {
  const rankOf = (item) => {
    const key = keyOf(item);
    if (!ranks.has(key)) ranks.set(key, Math.random());
    return ranks.get(key);
  };
  return [...items].sort((a, b) => rankOf(a) - rankOf(b));
};
