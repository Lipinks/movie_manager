import * as storage from '../utils/storage';
import { nowInIST } from '../utils/dateUtils';
import { getStats, monthsUpTo } from './statsService';

jest.mock('../utils/dateUtils', () => ({ ...jest.requireActual('../utils/dateUtils'), nowInIST: jest.fn() }));

const video = (id, extra = {}) => ({ id, name: `Clip ${id}`, imageUrl: 'x', url: '', tags: [], ...extra });

beforeEach(() => {
  nowInIST.mockReturnValue('2026-03-15T10:00');
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  storage.setItem(storage.KEYS.STARS, [
    { Name: 'Amara Dawn', Image_Link: 'a.jpg', Tags: ['Dancer'] },
    { Name: 'Bela Stone', Image_Link: 'b.jpg' },
    { Name: 'Cleo Vance', Image_Link: 'c.jpg' },
  ]);
  storage.setItem(storage.KEYS.FAVORITES, {
    'amara dawn': [
      video(1, { creation: '2026-03-01T10:00', videoDuration: '10:00', isFavorite: true, tags: ['Drama'] }),
      video(2, { creation: '2026-02-10T09:00', videoDuration: '1:00:00' }),
      video(3), // from before dates were kept, and without a duration
    ],
    'bela stone': [video(1, { creation: '2025-04-20T08:00', videoDuration: '5:00', tags: ['Drama'] })],
  });
});

it('adds up the collection', () => {
  expect(getStats().totals).toEqual({
    stars: 3,
    videos: 4,
    favorites: 1,
    categories: 2,
    seconds: 600 + 3600 + 300,
    timed: 3,
  });
});

it('ranks the stars by their videos, under the names they are spelled with', () => {
  expect(getStats().byStar).toEqual([
    { key: 'amara dawn', name: 'Amara Dawn', count: 3 },
    { key: 'bela stone', name: 'Bela Stone', count: 1 },
  ]);
});

it("ranks the categories, counting a star's tag for all of their videos", () => {
  expect(getStats().byCategory).toEqual([
    { name: 'Dancer', count: 3 },
    { name: 'Drama', count: 2 },
  ]);
});

it('counts the videos added in each of the last twelve months', () => {
  const { months, undated } = getStats();

  expect(months).toHaveLength(12);
  expect(months[0]).toEqual({ key: '2025-04', label: 'Apr', name: 'April 2025', year: 2025, count: 1 });
  expect(months[11]).toEqual({ key: '2026-03', label: 'Mar', name: 'March 2026', year: 2026, count: 1 });
  expect(months.filter((month) => month.count).map((month) => month.key)).toEqual(['2025-04', '2026-02', '2026-03']);
  expect(undated).toBe(1);
});

it('lists months across the turn of a year', () => {
  expect(monthsUpTo('2026-02', 4).map((month) => month.key)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
});
