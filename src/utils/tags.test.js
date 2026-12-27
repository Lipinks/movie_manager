import { bestMatchFirst, matchesTags } from './tags';

describe('matchesTags', () => {
  const own = ['Beach', 'Night'];

  it.each([
    // selected, with any of them, with all of them
    [['Beach'], true, true],
    [['Beach', 'Night'], true, true],
    [['Beach', 'City'], true, false],
    [['City'], false, false],
    [['City', 'Snow'], false, false],
  ])('%j', (selected, any, all) => {
    expect(matchesTags(own, selected, false)).toBe(any);
    expect(matchesTags(own, selected, true)).toBe(all);
  });

  it('lets everything through when nothing is selected', () => {
    expect(matchesTags([], [], false)).toBe(true);
    expect(matchesTags([], [], true)).toBe(true);
  });
});

it('puts what has the most of the selected tags first, otherwise keeping the order', () => {
  const items = [['a'], ['b', 'a'], ['x'], ['c', 'b', 'a'], ['b'], ['a', 'c', 'x']];
  const before = [...items];
  expect(bestMatchFirst(items, (item) => item, ['a', 'b', 'c'])).toEqual([
    ['c', 'b', 'a'],
    ['b', 'a'],
    ['a', 'c', 'x'],
    ['a'],
    ['b'],
    ['x'],
  ]);
  expect(items).toEqual(before);
});
