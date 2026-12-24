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

describe("a star's tags", () => {
  beforeEach(() => {
    Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
    storage.setItem(storage.KEYS.STARS, [{ Name: 'Amara Dawn', Tags: ['Dancer'] }, { Name: 'Bela Stone' }]);
    storage.setItem(storage.KEYS.FAVORITES, {
      'amara dawn': [video(1, 'One', { tags: ['Dancer', 'Drama'] }), video(2, 'Two')],
      'bela stone': [video(3, 'Three', { tags: ['Dancer'] })],
    });
  });

  it('come with each of its videos, whose own tags then leave out repeats', () => {
    const expected = [
      { id: 1, tags: ['Drama'], starTags: ['Dancer'] },
      { id: 2, tags: [], starTags: ['Dancer'] },
    ];
    expect(favoritesService.listForStar('Amara Dawn')).toEqual(expected.map(expect.objectContaining));
    expect(favoritesService.listAll()).toEqual(
      [...expected, { id: 3, tags: ['Dancer'], starTags: [] }].map(expect.objectContaining)
    );
  });

  it('are not stored on a video that is added, edited or moved', () => {
    const [one, two] = favoritesService.listForStar('Amara Dawn');
    favoritesService.add('Amara Dawn', one);
    favoritesService.update('Amara Dawn', 1, { ...one, name: 'Edited' });
    favoritesService.move('Amara Dawn', 2, 'Bela Stone', two);

    const all = Object.values(stored()).flat();
    expect(all.map((v) => v.name).sort()).toEqual(['Edited', 'One', 'Three', 'Two']);
    all.forEach((v) => {
      expect(v).not.toHaveProperty('starTags');
      expect(v).not.toHaveProperty('starName');
    });
  });

  it("can be taken off all of that star's videos, and no others", () => {
    favoritesService.removeTagsFromVideosOf(['Amara Dawn'], ['Dancer', 'Singer']);
    expect(stored()['amara dawn'].map((v) => v.tags)).toEqual([['Drama'], []]);
    expect(stored()['bela stone'].map((v) => v.tags)).toEqual([['Dancer']]);
  });

  it('leave nothing to save when no video has them', () => {
    const writes = jest.fn();
    const unsubscribe = storage.subscribe(writes);
    favoritesService.removeTagsFromVideosOf(['Amara Dawn', 'Bela Stone'], ['Singer']);
    unsubscribe();
    expect(writes).not.toHaveBeenCalled();
  });
});
