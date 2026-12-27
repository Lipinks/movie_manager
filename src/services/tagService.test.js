import * as storage from '../utils/storage';
import { SYNCED_KEYS } from './driveSyncService';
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

it('remembers whether all of the selected tags are needed, in this browser only', () => {
  expect(tagService.getMatchAll()).toBe(false);
  tagService.setMatchAll(true);
  storage.invalidate(storage.KEYS.MATCH_ALL_TAGS); // read again, as when the site is opened
  expect(tagService.getMatchAll()).toBe(true);
  expect(SYNCED_KEYS).not.toContain(storage.KEYS.MATCH_ALL_TAGS);
});

describe('deleting a tag from one list', () => {
  const starTags = () => storage.getItem(storage.KEYS.STARS).map((star) => star.Tags);
  const videoTags = () => Object.values(storage.getItem(storage.KEYS.FAVORITES)).flat().map((v) => v.tags);
  const categories = () => tagService.getCategories().map(({ name }) => name);

  it('of video tags leaves it on the stars', () => {
    tagService.setCategoryThumbnail('Singer', '1.jpg');
    tagService.deleteVideoTag('Singer');

    expect(videoTags()).toEqual([['Dancer', 'Drama'], [], ['Drama']]);
    expect(starTags()).toEqual([['Dancer', 'Singer'], undefined]);
    expect(tagService.getTags()).not.toContain('Singer');
    expect(categories()).toContain('Singer');
    expect(tagService.getCategoryThumbnail('Singer')).toBe('1.jpg');
  });

  it("of star tags leaves it on other stars' videos", () => {
    tagService.deleteStarTag('Singer');

    expect(starTags()).toEqual([['Dancer'], undefined]);
    expect(videoTags()).toEqual([['Dancer', 'Drama'], [], ['Singer', 'Drama']]);
    expect(tagService.getTags()).toContain('Singer');
  });

  it('removes every trace of a tag that nothing else has', () => {
    // Amara's video repeats her tag, and the list has it: both are from
    // earlier versions, and would make it look like a video tag now.
    tagService.setCategoryThumbnail('Dancer', '1.jpg');
    tagService.deleteStarTag('Dancer');
    tagService.deleteVideoTag('Travel'); // not on any video

    expect(videoTags()).toEqual([['Drama'], [], ['Singer', 'Drama']]);
    expect(storedTags()).toEqual(['Drama']);
    expect(categories()).toEqual(['Drama', 'Singer']);
    expect(tagService.getCategoryThumbnail('Dancer')).toBeNull();
  });

  it('of star tags does nothing to a tag that no star has', () => {
    tagService.deleteStarTag('Travel');
    expect(storedTags()).toContain('Travel');
  });
});
