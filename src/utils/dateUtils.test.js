import { fromInputTime, isSameDay, timeAgo, toInputTime } from './dateUtils';

const NOW = Date.parse('2026-12-27T12:00:00Z');

beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
});
afterEach(() => jest.restoreAllMocks());

it.each([
  ['2026-12-27T11:59:30Z', 'just now'],
  ['2026-12-27T12:05:00Z', 'just now'], // a clock that is slightly off
  ['2026-12-27T11:59:00Z', '1 minute ago'],
  ['2026-12-27T09:10:00Z', '2 hours ago'],
  ['2026-12-26T12:00:00Z', '1 day ago'],
  ['2026-12-21T00:00:00Z', '6 days ago'],
  ['2026-12-13T12:00:00Z', '2 weeks ago'],
  ['2026-11-20T12:00:00Z', '1 month ago'],
  ['2024-06-01T12:00:00Z', '2 years ago'],
])('says how long ago %s was: %s', (date, text) => {
  expect(timeAgo(Date.parse(date))).toBe(text);
});

describe('moments in a datetime-local field', () => {
  it('are written in this time zone, to the minute, and read back', () => {
    const moment = new Date(2026, 11, 29, 9, 5, 40).getTime();

    expect(toInputTime(moment)).toBe('2026-12-29T09:05');
    expect(fromInputTime('2026-12-29T09:05')).toBe(new Date(2026, 11, 29, 9, 5).getTime());
  });

  it.each(['', undefined, 'not a time'])('are nothing while the field holds %j', (value) => {
    expect(fromInputTime(value)).toBeNull();
  });
});

it('tells whether two moments are on the same day', () => {
  const day = (date, hour) => new Date(2026, 11, date, hour).getTime();
  expect(isSameDay(day(29, 0), day(29, 23))).toBe(true);
  expect(isSameDay(day(29, 23), day(30, 0))).toBe(false);
});
