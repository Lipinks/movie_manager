import * as storage from '../utils/storage';
import * as tagService from './tagService';

const storedTags = () => storage.getItem(storage.KEYS.TAGS);
const video = (id, tags) => ({ id, name: `Clip ${id}`, imageUrl: `${id}.jpg`, tags });

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  storage.setItem(storage.KEYS.STARS, [
    { Name: 'Amara', Image_Link: 'a', Tags: ['Dancer', 'Singer'] },
    { Name: 'Bea', Image_Link: 'b' },
  ]);
  // "Dancer" is from when stars and videos shared this list.
  storage.setItem(storage.KEYS.TAGS, ['Dancer', 'Drama', 'Travel']);
  storage.setItem(storage.KEYS.FAVORITES, {
    amara: [video(1, ['Dancer', 'Drama']), video(2, [])],
    bea: [video(3, ['Singer', 'Drama'])],
  });
});

it('makes a category of every tag, on videos and stars alike', () => {
  expect(tagService.getCategories().map(({ name }) => name)).toEqual(['Dancer', 'Drama', 'Singer', 'Travel']);
});

it('picks a cover from the videos of the stars with that tag', () => {
  const covers = Object.fromEntries(tagService.getCategories().map(({ name, imageUrl }) => [name, imageUrl]));
  // Only Amara has it, and her other video is the one with a picture to spare.
  expect(['1.jpg', '2.jpg']).toContain(covers.Dancer);
  expect(new Set([covers.Dancer, covers.Drama, covers.Singer]).size).toBe(3);
  expect(covers.Travel).toBeNull();
});

it('offers for videos what videos have and what was made for them, not what only stars have', () => {
  expect(tagService.getTags()).toEqual(['Drama', 'Singer', 'Travel']);
});

it.each([
  ['a new tag', ' Comedy ', 'Comedy', ['Comedy', 'Dancer', 'Drama', 'Travel']],
  ['one that is there', 'drama', 'Drama', ['Dancer', 'Drama', 'Travel']],
  ["one that is a star's", 'SINGER', 'Singer', ['Dancer', 'Drama', 'Singer', 'Travel']],
])('adds %s in the spelling of its category', (_, typed, tag, list) => {
  expect(tagService.addTag(typed)).toBe(tag);
  expect(storedTags()).toEqual(list);
});

it('deleting a category takes it off videos and stars, and keeps both', () => {
  tagService.deleteTag('Singer');
  tagService.deleteTag('Drama');

  expect(storedTags()).toEqual(['Dancer', 'Travel']);
  expect(storage.getItem(storage.KEYS.STARS)).toEqual([
    { Name: 'Amara', Image_Link: 'a', Tags: ['Dancer'] },
    { Name: 'Bea', Image_Link: 'b' },
  ]);
  expect(storage.getItem(storage.KEYS.FAVORITES)).toEqual({
    amara: [video(1, ['Dancer']), video(2, [])],
    bea: [video(3, [])],
  });
});
