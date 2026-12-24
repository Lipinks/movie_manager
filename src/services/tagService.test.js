import * as storage from '../utils/storage';
import { deleteTag } from './tagService';

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
});

it('deleting a category takes it off the videos, keeps them, and leaves the stars alone', () => {
  storage.setItem(storage.KEYS.TAGS, ['Drama', 'Travel']);
  storage.setItem(storage.KEYS.STARS, [{ Name: 'Amara', Image_Link: 'a', Tags: ['Drama', 'Travel'] }]);
  storage.setItem(storage.KEYS.FAVORITES, { amara: [{ id: 1, name: 'Clip', tags: ['Drama', 'Travel'] }] });
  const starsBefore = localStorage.getItem(storage.KEYS.STARS);

  deleteTag('Drama');

  expect(storage.getItem(storage.KEYS.TAGS)).toEqual(['Travel']);
  expect(storage.getItem(storage.KEYS.FAVORITES)).toEqual({ amara: [{ id: 1, name: 'Clip', tags: ['Travel'] }] });
  expect(localStorage.getItem(storage.KEYS.STARS)).toBe(starsBefore);
});
