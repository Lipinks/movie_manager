import * as storage from '../utils/storage';

/**
 * Checking in and out: when the site was being used.
 *
 * Stored as { open, sessions }. `open` is when the visit that is under way
 * was checked in to, or null; `sessions` are the finished ones, each
 * { id, start, end }. The times are in milliseconds, as Date.now() gives them,
 * so they mean the same on every device, whatever its time zone.
 *
 * It is synced to Drive with the rest, so a visit checked in to on one device
 * can be checked out of on another.
 */

/** Monotonic id: Date.now() alone collides on rapid successive adds. */
let lastIssuedId = 0;
const createId = () => {
  const now = Date.now();
  lastIssuedId = now > lastIssuedId ? now : lastIssuedId + 1;
  return lastIssuedId;
};

const isTime = (value) => Number.isFinite(value) && value > 0;

/** What is stored, without anything malformed (hand-edited, or pulled from Drive). */
const read = () => {
  const stored = storage.getItem(storage.KEYS.CHECKINS, {});
  const { open, sessions } = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  return {
    open: isTime(open) ? open : null,
    sessions: (Array.isArray(sessions) ? sessions : []).filter(
      (session) => session && isTime(session.start) && isTime(session.end) && session.end >= session.start
    ),
  };
};

const save = (next) => storage.setItem(storage.KEYS.CHECKINS, next);

/** When the visit under way was checked in to, or null when there is none. */
export const getOpen = () => read().open;

/** The finished visits, the latest first. */
export const getSessions = () => [...read().sessions].sort((a, b) => b.start - a.start);

/**
 * Check in, unless a visit is under way already.
 * @returns {number} when the visit under way began
 */
export const checkIn = (now = Date.now()) => {
  const { open, sessions } = read();
  if (open) return open;
  save({ open: now, sessions });
  return now;
};

/**
 * Check out of the visit under way.
 * @returns {{id: number, start: number, end: number}|null} the finished visit; null when none was under way
 */
export const checkOut = (now = Date.now()) => {
  const { open, sessions } = read();
  if (!open) return null;

  // A clock that was set back must not make a visit end before it began.
  const session = { id: createId(), start: open, end: Math.max(now, open) };
  save({ open: null, sessions: [...sessions, session] });
  return session;
};

/** Take a check-in back, as if it wasn't made: the one from `start`, if it is still under way. */
export const cancelCheckIn = (start) => {
  const { open, sessions } = read();
  if (open === start) save({ open: null, sessions });
};

/**
 * Take a check-out back: the visit goes on from when it was checked in to.
 * Not while another visit is under way.
 */
export const resume = (session) => {
  const { open, sessions } = read();
  if (open || !sessions.some((other) => other.id === session.id)) return;
  save({ open: session.start, sessions: sessions.filter((other) => other.id !== session.id) });
};

/* ------------------------------------------------------------------ *
 * A check-out that was forgotten. While a visit is under way the site notes
 * every minute that it is running, in this browser only: uploading that to
 * Drive would be an upload a minute. If the notes stop for a long while (the
 * tab or the computer was closed, or went to sleep), the visit was probably
 * over when they stopped.
 * ------------------------------------------------------------------ */

/** Not running for this long during a visit, and the check-out was probably forgotten. */
export const AWAY_MS = 30 * 60 * 1000;

/** Note that the site is running now. */
export const markSeen = (now = Date.now()) => storage.setRaw(storage.KEYS.CHECKIN_SEEN, String(now));

/**
 * When the site stopped running here, if that was during the visit under way
 * and long enough ago to ask about; otherwise null. A note from before the
 * visit began says nothing about it: it was checked in to somewhere else.
 */
export const leftAt = (now = Date.now()) => {
  const open = getOpen();
  const seen = Number(storage.getRaw(storage.KEYS.CHECKIN_SEEN));
  return open && isTime(seen) && seen >= open && now - seen >= AWAY_MS ? seen : null;
};

/** @returns {string|null} what is wrong with a visit's times, if anything is */
const problemWith = (start, end, now) => {
  if (!isTime(start) || !isTime(end)) return 'Enter both times.';
  if (end <= start) return 'The check-out has to be after the check-in.';
  if (end > now) return 'The check-out can’t be in the future.';
  return null;
};

/**
 * Add a finished visit by hand, for one that wasn't checked in to.
 * @returns {{error: string|null}}
 */
export const addSession = ({ start, end }, now = Date.now()) => {
  const error = problemWith(start, end, now);
  if (error) return { error };

  const { open, sessions } = read();
  save({ open, sessions: [...sessions, { id: createId(), start, end }] });
  return { error: null };
};

/**
 * Change when a finished visit began and ended.
 * @returns {{error: string|null}}
 */
export const updateSession = (id, { start, end }, now = Date.now()) => {
  const error = problemWith(start, end, now);
  if (error) return { error };

  const { open, sessions } = read();
  save({ open, sessions: sessions.map((session) => (session.id === id ? { ...session, start, end } : session)) });
  return { error: null };
};

/** Remove a finished visit. Returns it, for putting back, or null when it isn't there. */
export const removeSession = (id) => {
  const { open, sessions } = read();
  const session = sessions.find((other) => other.id === id);
  if (!session) return null;
  save({ open, sessions: sessions.filter((other) => other.id !== id) });
  return session;
};

/** Put a removed visit back, unless it is there again. */
export const restoreSession = (session) => {
  const { open, sessions } = read();
  if (!session || sessions.some((other) => other.id === session.id)) return;
  save({ open, sessions: [...sessions, session] });
};
