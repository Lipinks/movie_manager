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
