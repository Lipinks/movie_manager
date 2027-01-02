import * as storage from '../utils/storage';
import * as checkinService from './checkinService';

/** A moment on 15 March 2026 (or another day of that month), in this machine's time zone. */
const at = (hour, minute = 0, day = 15) => new Date(2026, 2, day, hour, minute).getTime();
const stored = () => storage.getItem(storage.KEYS.CHECKINS);

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
});

describe('checking in and out', () => {
  it('records a visit from the check-in to the check-out', () => {
    expect(checkinService.getOpen()).toBeNull();

    expect(checkinService.checkIn(at(10))).toBe(at(10));
    expect(checkinService.getOpen()).toBe(at(10));
    expect(checkinService.getSessions()).toEqual([]);

    const session = checkinService.checkOut(at(12, 5));
    expect(session).toMatchObject({ start: at(10), end: at(12, 5) });
    expect(checkinService.getOpen()).toBeNull();
    expect(checkinService.getSessions()).toEqual([session]);
  });

  it('keeps the visit that is under way when checked in to again', () => {
    checkinService.checkIn(at(10));
    expect(checkinService.checkIn(at(11))).toBe(at(10));
    expect(checkinService.getOpen()).toBe(at(10));
  });

  it('does nothing on a check-out without a check-in', () => {
    expect(checkinService.checkOut(at(10))).toBeNull();
    expect(stored()).toBeNull();
  });

  it('never ends a visit before it began, if the clock was set back', () => {
    checkinService.checkIn(at(10));
    expect(checkinService.checkOut(at(9))).toMatchObject({ start: at(10), end: at(10) });
  });

  it('lists the latest visit first, each under its own id', () => {
    checkinService.checkIn(at(8));
    checkinService.checkOut(at(9));
    checkinService.checkIn(at(13));
    checkinService.checkOut(at(14));

    const sessions = checkinService.getSessions();
    expect(sessions.map((session) => session.start)).toEqual([at(13), at(8)]);
    expect(sessions[0].id).not.toBe(sessions[1].id);
  });
});

describe('taking it back', () => {
  it('forgets a check-in, but only the one it is asked about', () => {
    checkinService.checkIn(at(10));
    checkinService.cancelCheckIn(at(9));
    expect(checkinService.getOpen()).toBe(at(10));

    checkinService.cancelCheckIn(at(10));
    expect(checkinService.getOpen()).toBeNull();
    expect(checkinService.getSessions()).toEqual([]);
  });

  it('goes on with a visit after a check-out is taken back', () => {
    checkinService.checkIn(at(10));
    const session = checkinService.checkOut(at(11));

    checkinService.resume(session);

    expect(checkinService.getOpen()).toBe(at(10));
    expect(checkinService.getSessions()).toEqual([]);
  });

  it('leaves a check-out alone when another visit is under way by then', () => {
    checkinService.checkIn(at(10));
    const session = checkinService.checkOut(at(11));
    checkinService.checkIn(at(12));

    checkinService.resume(session);

    expect(checkinService.getOpen()).toBe(at(12));
    expect(checkinService.getSessions()).toEqual([session]);
  });
});

describe('changing the log by hand', () => {
  const NOW = at(18);

  it.each([
    [{ start: null, end: at(11) }, 'Enter both times.'],
    [{ start: at(10), end: null }, 'Enter both times.'],
    [{ start: at(11), end: at(10) }, 'The check-out has to be after the check-in.'],
    [{ start: at(11), end: at(11) }, 'The check-out has to be after the check-in.'],
    [{ start: at(17), end: at(19) }, 'The check-out can’t be in the future.'],
  ])('refuses times that make no visit: %j', (times, error) => {
    expect(checkinService.addSession(times, NOW)).toEqual({ error });
    expect(stored()).toBeNull();
  });

  it('adds a visit that was not checked in to, beside the one under way', () => {
    checkinService.checkIn(at(17));

    expect(checkinService.addSession({ start: at(9), end: at(10, 30) }, NOW)).toEqual({ error: null });

    expect(checkinService.getOpen()).toBe(at(17));
    expect(checkinService.getSessions()).toEqual([expect.objectContaining({ start: at(9), end: at(10, 30) })]);
  });

  it('changes when one visit began and ended, unless the new times make none', () => {
    checkinService.addSession({ start: at(9), end: at(10) }, NOW);
    checkinService.addSession({ start: at(13), end: at(14) }, NOW);
    const [afternoon, { id }] = checkinService.getSessions();

    expect(checkinService.updateSession(id, { start: at(8), end: at(7) }, NOW).error).toBeTruthy();
    expect(checkinService.getSessions()).toEqual([afternoon, { id, start: at(9), end: at(10) }]);

    expect(checkinService.updateSession(id, { start: at(8), end: at(12) }, NOW)).toEqual({ error: null });
    // The other visit is as it was.
    expect(checkinService.getSessions()).toEqual([afternoon, { id, start: at(8), end: at(12) }]);
  });

  it('removes a visit, and puts it back once', () => {
    checkinService.addSession({ start: at(9), end: at(10) }, NOW);
    checkinService.addSession({ start: at(13), end: at(14) }, NOW);
    const [, morning] = checkinService.getSessions();

    expect(checkinService.removeSession(morning.id)).toEqual(morning);
    expect(checkinService.getSessions()).toHaveLength(1);
    expect(checkinService.removeSession(morning.id)).toBeNull();

    checkinService.restoreSession(morning);
    checkinService.restoreSession(morning);
    expect(checkinService.getSessions().map((session) => session.start)).toEqual([at(13), at(9)]);
  });
});

it('ignores what is not a visit in what is stored', () => {
  const good = { id: 2, start: at(10), end: at(11) };
  storage.setItem(storage.KEYS.CHECKINS, {
    open: 'yesterday',
    sessions: [null, 'a visit', { id: 1, start: at(12) }, { id: 3, start: at(12), end: at(10) }, good],
  });
  expect(checkinService.getOpen()).toBeNull();
  expect(checkinService.getSessions()).toEqual([good]);

  storage.setItem(storage.KEYS.CHECKINS, ['not', 'it']);
  expect(checkinService.getSessions()).toEqual([]);
  // And a check-in still works from there.
  expect(checkinService.checkIn(at(10))).toBe(at(10));
});

describe('a check-out that was forgotten', () => {
  const MINUTE = 60 * 1000;
  const start = Date.UTC(2027, 0, 2, 20, 0);

  beforeEach(() => {
    checkinService.checkIn(start);
  });

  it('is not suspected before the site has been noted as running', () => {
    expect(checkinService.leftAt(start + 24 * 60 * MINUTE)).toBeNull();
  });

  it('is suspected once the site has not run for half an hour, from when it last did', () => {
    checkinService.markSeen(start + 90 * MINUTE);

    expect(checkinService.AWAY_MS).toBe(30 * MINUTE);
    expect(checkinService.leftAt(start + 120 * MINUTE - 1)).toBeNull();
    expect(checkinService.leftAt(start + 120 * MINUTE)).toBe(start + 90 * MINUTE);
  });

  it('is not suspected from a note made before the visit began', () => {
    checkinService.markSeen(start - MINUTE);
    expect(checkinService.leftAt(start + 24 * 60 * MINUTE)).toBeNull();
  });

  it('is not suspected when there is no visit under way', () => {
    checkinService.markSeen(start + 90 * MINUTE);
    checkinService.checkOut(start + 91 * MINUTE);

    expect(checkinService.leftAt(start + 24 * 60 * MINUTE)).toBeNull();
  });

  it('copes with a note that is no time at all, or from a clock that was set back', () => {
    storage.setRaw(storage.KEYS.CHECKIN_SEEN, 'yesterday');
    expect(checkinService.leftAt(start + 24 * 60 * MINUTE)).toBeNull();

    checkinService.markSeen(start + 90 * MINUTE);
    expect(checkinService.leftAt(start + 60 * MINUTE)).toBeNull();
  });

  it('keeps the note in this browser only: nothing is told of it, so nothing uploads it', () => {
    const listener = jest.fn();
    const unsubscribe = storage.subscribe(listener);

    checkinService.markSeen(start + MINUTE);
    unsubscribe();

    expect(listener).not.toHaveBeenCalled();
    expect(storage.getItem(storage.KEYS.CHECKINS)).toEqual({ open: start, sessions: [] });
  });
});
