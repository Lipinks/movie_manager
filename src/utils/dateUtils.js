/**
 * Current date-time in IST (Asia/Kolkata), formatted as 'YYYY-MM-DDTHH:mm'
 * so it matches the value shape of <input type="datetime-local">.
 *
 * Previously this logic was copy-pasted inline in StarDetails and EditVidDialog.
 */
export const nowInIST = () => {
  const options = {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  };
  const parts = new Intl.DateTimeFormat('en-CA', options).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
};

const AGES = [
  ['year', 365 * 86400],
  ['month', 30 * 86400],
  ['week', 7 * 86400],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
];
const relativeTime = new Intl.RelativeTimeFormat('en');

/**
 * How long ago something was, e.g. "3 days ago".
 * @param {number} time  in milliseconds, like Date.now()
 */
export const timeAgo = (time) => {
  const seconds = (Date.now() - time) / 1000;
  const age = AGES.find(([, length]) => seconds >= length);
  if (!age) return 'just now';
  const [unit, length] = age;
  return relativeTime.format(-Math.floor(seconds / length), unit);
};

/**
 * Human-readable rendering of a stored date string.
 */
export const formatDate = (dateString) => {
  if (!dateString) return 'No date available';
  const date = new Date(dateString);
  return isNaN(date) ? 'Invalid date' : date.toLocaleString();
};

/* ------------------------------------------------------------------ *
 * Moments in milliseconds, as Date.now() gives them, in this browser's own
 * time zone and way of writing.
 * ------------------------------------------------------------------ */

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

/** The time of day: "10:02", or "10:02 AM" where that is how it is written. */
export const formatClock = (time) => clock.format(new Date(time));

/** The day: "Tue, 29 Dec". */
export const formatDay = (time) => weekday.format(new Date(time));

/** Whether two moments are on the same day. */
export const isSameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

const twoDigits = (number) => String(number).padStart(2, '0');

/** A moment as the value of an <input type="datetime-local">: "2026-12-29T10:02". */
export const toInputTime = (time) => {
  const date = new Date(time);
  const day = [date.getFullYear(), twoDigits(date.getMonth() + 1), twoDigits(date.getDate())].join('-');
  return `${day}T${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
};

/** The moment a datetime-local field holds, or null while it is empty or half filled in. */
export const fromInputTime = (value) => {
  const time = value ? new Date(value).getTime() : NaN;
  return Number.isNaN(time) ? null : time;
};
