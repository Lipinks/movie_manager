import * as storage from '../utils/storage';
import * as favoritesService from './favoritesService';
import * as pictureCheck from './pictureCheckService';
import * as starsService from './starsService';
import FakeImage, { installFakeImages } from './testing/fakeImage';

installFakeImages();

const seed = () => {
  storage.setItem(storage.KEYS.STARS, [
    { Name: 'Amara Dawn', Image_Link: 'https://pics.test/amara.jpg' },
    { Name: 'Bea Noor', Image_Link: 'https://pics.test/bad-bea.jpg' },
    { Name: 'Cara Stone', Image_Link: '' },
  ]);
  storage.setItem(storage.KEYS.FAVORITES, {
    'amara dawn': [
      { id: 1, name: 'Dawn Walk', imageUrl: 'https://pics.test/1.jpg' },
      { id: 2, name: 'Night Walk', imageUrl: 'https://pics.test/bad-2.jpg' },
    ],
    'bea noor': [
      // The same picture as Dawn Walk's, and as the star's own.
      { id: 1, name: 'Duet', imageUrl: 'https://pics.test/1.jpg' },
      { id: 2, name: 'Solo', imageUrl: 'https://pics.test/bad-bea.jpg' },
    ],
  });
};

/** Resolves once the run is no longer under way. */
const finished = () =>
  new Promise((resolve) => {
    const check = () => {
      if (pictureCheck.getState().status === 'running') return false;
      unsubscribe();
      resolve();
      return true;
    };
    const unsubscribe = pictureCheck.subscribe(check);
    check();
  });

const names = () => {
  const { stars, videos } = pictureCheck.getProblems();
  return {
    stars: stars.map(({ star, problem }) => `${star.Name}: ${problem}`),
    videos: videos.map(({ video, problem }) => `${video.name}: ${problem}`),
  };
};

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  seed();
});

afterEach(() => {
  pictureCheck.reset();
  localStorage.clear();
});

it('tries nothing, and lists nothing, until it is started', async () => {
  await new Promise((resolve) => setTimeout(resolve, 5));

  expect(FakeImage.tried).toEqual([]);
  expect(pictureCheck.getState()).toEqual({ status: 'idle', checked: 0, failed: 0, total: 0 });
  expect(names()).toEqual({ stars: [], videos: [] });
});

it('lists the stars and the videos whose picture fails or is missing', async () => {
  expect(pictureCheck.start()).toBe(true);
  expect(pictureCheck.getState().status).toBe('running');
  await finished();

  expect(names()).toEqual({
    stars: ['Bea Noor: broken', 'Cara Stone: missing'],
    videos: ['Night Walk: broken', 'Solo: broken'],
  });
  expect(pictureCheck.getState()).toEqual({ status: 'done', checked: 4, failed: 2, total: 4 });
});

it('lists the videos by star, and a star\'s own in the order they were added', async () => {
  storage.setItem(storage.KEYS.FAVORITES, {
    'cara stone': [{ id: 1, name: 'Zebra', imageUrl: 'https://pics.test/bad-z.jpg' }],
    'amara dawn': [
      { id: 1, name: 'Second', imageUrl: 'https://pics.test/bad-s.jpg' },
      { id: 2, name: 'First', imageUrl: 'https://pics.test/bad-f.jpg' },
    ],
  });

  pictureCheck.start();
  await finished();

  expect(names().videos).toEqual(['Second: broken', 'First: broken', 'Zebra: broken']);
});

it('tries each address once, however many use it', async () => {
  pictureCheck.start();
  await finished();

  expect([...FakeImage.tried].sort()).toEqual([
    'https://pics.test/1.jpg',
    'https://pics.test/amara.jpg',
    'https://pics.test/bad-2.jpg',
    'https://pics.test/bad-bea.jpg',
  ]);
});

it('tries a few at a time, not all at once', async () => {
  storage.setItem(storage.KEYS.FAVORITES, {
    'amara dawn': Array.from({ length: 40 }, (_, i) => ({ id: i, name: `Clip ${i}`, imageUrl: `https://pics.test/${i}.jpg` })),
  });

  pictureCheck.start();
  await finished();

  expect(pictureCheck.getState().checked).toBe(42);
  expect(FakeImage.most).toBe(6);
});

it('tells its listeners as the answers come in', async () => {
  const seen = [];
  const unsubscribe = pictureCheck.subscribe(() => seen.push(pictureCheck.getState().checked));

  pictureCheck.start();
  await finished();
  unsubscribe();

  expect(seen).toEqual([0, 1, 2, 3, 4]);
});

describe('a picture that never answers', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('counts as one that does not load, after a while', async () => {
    storage.setItem(storage.KEYS.STARS, [{ Name: 'Amara Dawn', Image_Link: 'https://pics.test/slow.jpg' }]);
    storage.removeItem(storage.KEYS.FAVORITES);

    pictureCheck.start();
    jest.advanceTimersByTime(pictureCheck.TIMEOUT_MS - 1);
    await Promise.resolve();
    expect(pictureCheck.getState().status).toBe('running');

    jest.advanceTimersByTime(1);
    await Promise.resolve();

    expect(pictureCheck.getState()).toEqual({ status: 'done', checked: 1, failed: 1, total: 1 });
    expect(names().stars).toEqual(['Amara Dawn: broken']);
    expect(FakeImage.open).toBe(0);
  });
});

describe('stopping', () => {
  it('leaves the rest untried and keeps what was found', async () => {
    storage.setItem(storage.KEYS.FAVORITES, {
      'amara dawn': Array.from({ length: 30 }, (_, i) => ({ id: i, name: `Clip ${i}`, imageUrl: `https://pics.test/bad-${i}.jpg` })),
    });

    pictureCheck.start();
    await new Promise((resolve) => {
      const unsubscribe = pictureCheck.subscribe(() => {
        if (pictureCheck.getState().checked < 8) return;
        unsubscribe();
        resolve();
      });
    });
    pictureCheck.stop();
    const { checked } = pictureCheck.getState();
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(pictureCheck.getState()).toMatchObject({ status: 'stopped', checked, total: 32 });
    expect(checked).toBeLessThan(32);
    expect(FakeImage.open).toBe(0);
    expect(pictureCheck.getProblems().videos.length).toBeGreaterThan(0);
  });

  it('starts from nothing when it is run again', async () => {
    pictureCheck.start();
    await finished();
    starsService.saveStars([{ Name: 'Amara Dawn', Image_Link: 'https://pics.test/amara.jpg' }]);
    storage.removeItem(storage.KEYS.FAVORITES);
    await finished();
    FakeImage.reset();

    pictureCheck.start();
    await finished();

    expect(FakeImage.tried).toEqual(['https://pics.test/amara.jpg']);
    expect(pictureCheck.getState()).toEqual({ status: 'done', checked: 1, failed: 0, total: 1 });
    expect(names()).toEqual({ stars: [], videos: [] });
  });
});

describe('after a picture is changed', () => {
  beforeEach(async () => {
    pictureCheck.start();
    await finished();
    FakeImage.reset();
  });

  it('takes a video off the list once its new picture loads', async () => {
    favoritesService.update('amara dawn', 2, { imageUrl: 'https://pics.test/new.jpg' });
    expect(pictureCheck.getState()).toMatchObject({ status: 'running', total: 5 });
    await finished();

    expect(FakeImage.tried).toEqual(['https://pics.test/new.jpg']);
    expect(names().videos).toEqual(['Solo: broken']);
    expect(pictureCheck.getState()).toEqual({ status: 'done', checked: 5, failed: 2, total: 5 });
  });

  it('keeps a star on the list when the new picture fails too', async () => {
    starsService.saveStars(
      starsService.getStars().map((star) => (star.Name === 'Bea Noor' ? { ...star, Image_Link: 'https://pics.test/bad-again.jpg' } : star))
    );
    // Not listed while its new picture is being tried.
    expect(names().stars).toEqual(['Cara Stone: missing']);
    await finished();

    expect(names().stars).toEqual(['Bea Noor: broken', 'Cara Stone: missing']);
  });

  it('lists a star that gets a picture that was already found broken, without trying it again', async () => {
    starsService.saveStars(
      starsService.getStars().map((star) => (star.Name === 'Cara Stone' ? { ...star, Image_Link: 'https://pics.test/bad-2.jpg' } : star))
    );
    await finished();

    expect(FakeImage.tried).toEqual([]);
    expect(names().stars).toEqual(['Bea Noor: broken', 'Cara Stone: broken']);
  });

  it('tells its listeners of a change that brings nothing new to try', () => {
    const listener = jest.fn();
    const unsubscribe = pictureCheck.subscribe(listener);
    const before = pictureCheck.getState();

    favoritesService.remove('amara dawn', 2);
    unsubscribe();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(pictureCheck.getState()).not.toBe(before);
    expect(names().videos).toEqual(['Solo: broken']);
  });

  it('leaves other data alone', () => {
    const before = pictureCheck.getState();
    storage.setItem(storage.KEYS.TAGS, ['Drama']);
    expect(pictureCheck.getState()).toBe(before);
  });
});

it('does not start without a connection', async () => {
  const onLine = jest.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
  try {
    expect(pictureCheck.start()).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 5));

    expect(FakeImage.tried).toEqual([]);
    expect(pictureCheck.getState().status).toBe('idle');
  } finally {
    onLine.mockRestore();
  }
});

it('forgets everything when it is reset, as at signing out', async () => {
  pictureCheck.start();
  await finished();

  pictureCheck.reset();
  favoritesService.update('amara dawn', 2, { imageUrl: 'https://pics.test/new.jpg' });
  await new Promise((resolve) => setTimeout(resolve, 5));

  expect(pictureCheck.getState()).toEqual({ status: 'idle', checked: 0, failed: 0, total: 0 });
  expect(names()).toEqual({ stars: [], videos: [] });
  expect(FakeImage.tried).not.toContain('https://pics.test/new.jpg');
});
