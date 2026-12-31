import * as storage from '../utils/storage';
import { nowInIST } from '../utils/dateUtils';
import { getStats, getTimeStats, monthsUpTo } from './statsService';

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

describe('the time on the site', () => {
  const HOUR = 60 * 60 * 1000;
  /** A moment in March 2026, in this machine's time zone. */
  const at = (day, hour, minute = 0) => new Date(2026, 2, day, hour, minute).getTime();
  const NOW = at(15, 18);

  beforeEach(() => {
    storage.setItem(storage.KEYS.CHECKINS, {
      open: at(15, 17),
      sessions: [
        { id: 1, start: at(14, 22), end: at(15, 1) }, // over midnight: two hours of one day, one of the next
        { id: 2, start: at(10, 9), end: at(10, 10, 30) },
        { id: 3, start: at(1, 9), end: at(1, 10) }, // more than two weeks ago
      ],
    });
  });

  it('is added up, the visit that is under way included up to now', () => {
    const time = getTimeStats(NOW);

    expect(time).toMatchObject({ now: NOW, open: at(15, 17), count: 3 });
    expect(time.total / HOUR).toBe(3 + 1.5 + 1 + 1);
    expect(time.sessions.map((session) => session.id)).toEqual([1, 2, 3]);
  });

  it('is counted per day for the last two weeks, a visit over midnight by its part of each day', () => {
    const { days } = getTimeStats(NOW);

    expect(days).toHaveLength(14);
    expect(days[0]).toMatchObject({ key: '2026-03-02', label: '2', month: 'Mar' });
    expect(days[13]).toMatchObject({ key: '2026-03-15', label: '15', month: 'Mar' });
    expect(days[13].name).toMatch(/15 March$/);
    expect(Object.fromEntries(days.filter((day) => day.ms).map((day) => [day.key, day.ms / HOUR]))).toEqual({
      '2026-03-10': 1.5,
      '2026-03-14': 2,
      '2026-03-15': 2, // an hour after midnight, and an hour of the visit under way
    });
  });

  it('is nothing without check-ins', () => {
    storage.removeItem(storage.KEYS.CHECKINS);
    expect(getTimeStats(NOW)).toMatchObject({ open: null, count: 0, total: 0, sessions: [] });
  });
});
