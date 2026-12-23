import * as storage from '../utils/storage';
import * as favoritesService from './favoritesService';

const stored = () => storage.getItem(storage.KEYS.FAVORITES);
const video = (id, name, extra = {}) => ({ id, name, imageUrl: 'x', url: '', tags: [], creation: 'then', ...extra });

describe('moving a video to another star', () => {
  let before;

  beforeEach(() => {
    Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
    before = {
      'amara dawn': [video(1, 'One'), video(2, 'Two', { isVPN: true })],
      'bela stone': [video(3, 'Three')],
    };
    storage.setItem(storage.KEYS.FAVORITES, before);
  });

  it('takes it from one list and adds it to the other, in one write', () => {
    const writes = jest.fn();
    const unsubscribe = storage.subscribe(writes);

    const moved = favoritesService.move('amara dawn', 2, 'Bela Stone', { name: 'Two, renamed', tags: ['Drama'], starName: 'amara dawn' });
    unsubscribe();

    expect(writes).toHaveBeenCalledTimes(1);
    expect(moved.starName).toBe('bela stone');
    expect(stored()['amara dawn'].map((v) => v.name)).toEqual(['One']);
    expect(stored()['bela stone'].map((v) => v.name)).toEqual(['Three', 'Two, renamed']);
    // Everything else about it is kept, and the star isn't stored on the video.
    expect(stored()['bela stone'][1]).toMatchObject({ id: 2, isVPN: true, tags: ['Drama'], creation: 'then' });
    expect(stored()['bela stone'][1]).not.toHaveProperty('starName');
    // The object handed out by the storage cache is left alone.
    expect(before['amara dawn']).toHaveLength(2);
  });

  it('works for a star with no videos yet, and for the last video of a star', () => {
    favoritesService.move('bela stone', 3, 'Cora Lane');
    expect(stored()['cora lane'].map((v) => v.id)).toEqual([3]);
    expect(stored()).not.toHaveProperty('bela stone');
  });

  it('gives it a new id when the other star already uses the same one', () => {
    storage.setItem(storage.KEYS.FAVORITES, { 'amara dawn': [video(1, 'One')], 'bela stone': [video(1, 'Other')] });
    favoritesService.move('amara dawn', 1, 'Bela Stone');
    const ids = stored()['bela stone'].map((v) => v.id);
    expect(ids[0]).toBe(1);
    expect(new Set(ids).size).toBe(2);
  });

  it.each([
    ['the video does not exist', 99, 'Bela Stone'],
    ['no star is given', 1, ''],
  ])('changes nothing when %s', (_, id, toStar) => {
    expect(favoritesService.move('amara dawn', id, toStar)).toBeNull();
    expect(stored()).toEqual(before);
  });

  it('just saves the edits when the star is the same', () => {
    favoritesService.move('amara dawn', 1, 'Amara Dawn', { name: 'Edited' });
    expect(stored()['amara dawn'].map((v) => v.name)).toEqual(['Edited', 'Two']);
  });
});
