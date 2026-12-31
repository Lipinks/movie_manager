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

describe('removing videos, and putting them back', () => {
  beforeEach(() => {
    Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
    storage.setItem(storage.KEYS.FAVORITES, {
      'amara dawn': [video(1, 'One'), video(2, 'Two'), video(3, 'Three'), video(4, 'Four')],
      'bela stone': [video(1, 'Solo')],
    });
  });
  const names = (star) => (stored()[star] || []).map((v) => v.name);

  it('removes several, of any stars, in one write, and says what and from where', () => {
    const writes = jest.fn();
    const unsubscribe = storage.subscribe(writes);

    const removed = favoritesService.removeMany([
      { starName: 'Amara Dawn', id: 2 },
      { starName: 'amara dawn', id: 4 },
      { starName: 'bela stone', id: 1 },
    ]);
    unsubscribe();

    expect(writes).toHaveBeenCalledTimes(1);
    expect(names('amara dawn')).toEqual(['One', 'Three']);
    // A star with no videos left has no entry.
    expect('bela stone' in stored()).toBe(false);
    expect(removed.map(({ starName, video: { name }, index }) => [starName, name, index])).toEqual([
      ['amara dawn', 'Two', 1],
      ['amara dawn', 'Four', 3],
      ['bela stone', 'Solo', 0],
    ]);
  });

  it('puts them back at their places', () => {
    const removed = favoritesService.removeMany([
      { starName: 'amara dawn', id: 4 },
      { starName: 'amara dawn', id: 1 },
      { starName: 'bela stone', id: 1 },
    ]);

    favoritesService.restore(removed);

    expect(names('amara dawn')).toEqual(['One', 'Two', 'Three', 'Four']);
    expect(names('bela stone')).toEqual(['Solo']);
  });

  it('does not put one back that is there again', () => {
    const removed = favoritesService.remove('amara dawn', 2);
    favoritesService.restore(removed);
    favoritesService.restore(removed);
    expect(names('amara dawn')).toEqual(['One', 'Two', 'Three', 'Four']);
  });

  it("hands back a deleted star's videos, to put back", () => {
    const removed = favoritesService.removeStar('Amara Dawn');
    expect('amara dawn' in stored()).toBe(false);

    favoritesService.restore(removed);
    expect(names('amara dawn')).toEqual(['One', 'Two', 'Three', 'Four']);
  });

  it('writes nothing when there is nothing to remove', () => {
    const writes = jest.fn();
    const unsubscribe = storage.subscribe(writes);

    expect(favoritesService.remove('amara dawn', 99)).toEqual([]);
    expect(favoritesService.removeStar('Nobody')).toEqual([]);
    favoritesService.restore([]);
    unsubscribe();

    expect(writes).not.toHaveBeenCalled();
  });

  it('moves several to one star, leaving those that are there already', () => {
    const moved = favoritesService.moveMany(
      [
        { starName: 'amara dawn', id: 2 },
        { starName: 'amara dawn', id: 3 },
        { starName: 'bela stone', id: 1 },
      ],
      'Bela Stone'
    );

    expect(moved).toBe(2);
    expect(names('amara dawn')).toEqual(['One', 'Four']);
    expect(names('bela stone')).toEqual(['Solo', 'Two', 'Three']);
  });
});

describe('favourites', () => {
  beforeEach(() => {
    Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
    storage.setItem(storage.KEYS.FAVORITES, {
      'amara dawn': [video(1, 'One'), video(2, 'Two')],
      'bela stone': [video(1, 'Solo')],
    });
  });
  const favouriteNames = () => favoritesService.listAll().filter((v) => v.isFavorite).map((v) => v.name);

  it('are marked on the videos, without counting as an edit', () => {
    favoritesService.setFavorite([{ starName: 'Amara Dawn', id: 1 }, { starName: 'bela stone', id: 1 }], true);

    expect(favouriteNames()).toEqual(['One', 'Solo']);
    expect(stored()['amara dawn'][0].modification).toBeUndefined();
  });

  it('leave nothing behind on a video when taken away', () => {
    favoritesService.setFavorite([{ starName: 'amara dawn', id: 1 }], true);
    favoritesService.setFavorite([{ starName: 'amara dawn', id: 1 }], false);

    expect(stored()['amara dawn'][0]).toEqual(video(1, 'One'));
  });

  it('write nothing when nothing changes', () => {
    const writes = jest.fn();
    const unsubscribe = storage.subscribe(writes);
    favoritesService.setFavorite([{ starName: 'amara dawn', id: 1 }], false);
    favoritesService.setFavorite([], true);
    unsubscribe();
    expect(writes).not.toHaveBeenCalled();
  });

  it('are kept when a video is edited or moved, and set from the form', () => {
    favoritesService.setFavorite([{ starName: 'amara dawn', id: 1 }], true);

    favoritesService.update('amara dawn', 1, { name: 'One, renamed' });
    expect(stored()['amara dawn'][0].isFavorite).toBe(true);

    favoritesService.update('amara dawn', 1, { isFavorite: false });
    expect('isFavorite' in stored()['amara dawn'][0]).toBe(false);

    const added = favoritesService.add('Bela Stone', { name: 'New', imageUrl: 'x', isFavorite: true });
    expect(added.isFavorite).toBe(true);
    favoritesService.move('bela stone', added.id, 'Amara Dawn');
    expect(stored()['amara dawn'].find((v) => v.name === 'New').isFavorite).toBe(true);
  });
});
