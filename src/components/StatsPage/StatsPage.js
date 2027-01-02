import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../common/EmptyState';
import Icon from '../common/Icon';
import Modal from '../common/Modal';
import PageHeader from '../common/PageHeader';
import { notify } from '../common/feedback';
import { undo } from '../common/undo';
import { pathWithTags } from '../../hooks/useFilters';
import { useRemoteRefresh } from '../../hooks/useRemoteRefresh';
import * as checkinService from '../../services/checkinService';
import * as statsService from '../../services/statsService';
import { formatClock, formatDay, fromInputTime, isSameDay, toInputTime } from '../../utils/dateUtils';
import { formatLength } from '../../utils/duration';
import { countOf } from '../../utils/text';
import './StatsPage.css';

/** How many rows a list shows before "Show all". */
const TOP = 10;

const HOUR_MS = 60 * 60 * 1000;

/** How often the time of a visit that is under way is counted again. */
const RECOUNT_MS = 60 * 1000;

/** "8%" of a whole, and "under 1%" for what would round to nothing. */
const shareOf = (count, whole) => {
  const percent = Math.round((count / whole) * 100);
  return percent ? `${percent}%` : 'under 1%';
};

/** A length of time in ms, in words: "2 h 5 min". */
const lengthOf = (ms) => formatLength(ms / 1000);

/** One headline number. */
const StatTile = ({ label, value, note }) => (
  <li className="stat-tile">
    <span className="stat-label">{label}</span>
    <span className="stat-value">{value}</span>
    {note && <span className="stat-note">{note}</span>}
  </li>
);

/**
 * How many videos each star or category has: a bar per name, the largest
 * first, all from the same line so their lengths compare. Each row leads to
 * its videos.
 */
const RankedBars = ({ title, rows, videoCount, pathOf }) => {
  const [showAll, setShowAll] = useState(false);
  const longest = rows[0]?.count || 1;

  return (
    <section className="stats-card" aria-label={title}>
      <h2 className="stats-card-title">{title}</h2>
      <ol className="ranked">
        {(showAll ? rows : rows.slice(0, TOP)).map((row) => (
          <li key={row.key || row.name}>
            <Link
              className="ranked-row"
              to={pathOf(row)}
              data-tip={`${shareOf(row.count, videoCount)} of your videos`}
              aria-label={`${row.name}: ${countOf(row.count, 'video')}, ${shareOf(row.count, videoCount)} of your videos`}
            >
              <span className="ranked-name">{row.name}</span>
              <span className="ranked-plot">
                <span className="ranked-bar" style={{ width: `${(row.count / longest) * 100}%` }} />
              </span>
              <span className="ranked-value">{row.count.toLocaleString()}</span>
            </Link>
          </li>
        ))}
      </ol>
      {rows.length > TOP && (
        <button type="button" className="btn btn--text" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>
          {showAll ? `Show the top ${TOP}` : `Show all ${rows.length.toLocaleString()}`}
        </button>
      )}
    </section>
  );
};

/** A round number at or above `most`, and the lines to draw on the way up to it. */
const scaleFor = (most) => {
  const rough = most / 4;
  const power = 10 ** Math.floor(Math.log10(Math.max(rough, 1)));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough);
  const top = Math.max(step, Math.ceil(most / step) * step);
  return { top, ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step) };
};

const plainNumber = (value) => value.toLocaleString();

/**
 * Amounts over a stretch of time, as columns. Only the tallest one carries its
 * amount; the others give theirs when pointed at or reached with the keyboard,
 * and all of them are in the table.
 *
 * @param {string} title
 * @param {{key: string, label: string, short?: string, under?: string, name: string, value: number}[]} columns
 *        `short` stands in for `label` where there is little room; `under` is
 *        written below it (a year, a month)
 * @param {(value: number) => string} tell    an amount in words: "3 videos"
 * @param {(value: number) => string} [mark]  as written beside the lines
 * @param {(value: number) => string} [peak]  as written on the tallest column
 * @param {[string, string]} heads   the headings of the table's two columns
 * @param {string} empty             said in place of a chart with nothing in it
 * @param {React.ReactNode} [children]  a note under the chart
 */
const ColumnChart = ({ title, columns, tell, mark = plainNumber, peak = mark, heads, empty, children }) => {
  const [asTable, setAsTable] = useState(false);
  const most = Math.max(...columns.map((column) => column.value));
  const { top, ticks } = scaleFor(most);
  const tallest = columns.find((column) => column.value === most);
  const heightOf = (value) => `${(value / top) * 100}%`;

  return (
    <section className="stats-card stats-card--wide" aria-label={title}>
      <div className="stats-card-head">
        <h2 className="stats-card-title">{title}</h2>
        {most > 0 && (
          <button type="button" className="btn btn--text" onClick={() => setAsTable(!asTable)}>
            {asTable ? 'Show the chart' : 'Show as a table'}
          </button>
        )}
      </div>

      {most === 0 ? (
        <p className="stats-note">{empty}</p>
      ) : asTable ? (
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">{heads[0]}</th>
              <th scope="col">{heads[1]}</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((column) => (
              <tr key={column.key}>
                <th scope="row">{column.name}</th>
                <td>{peak(column.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <figure className="columns">
          <div className="columns-plot">
            {ticks.map((tick) => (
              <span key={tick} className="columns-line" style={{ bottom: heightOf(tick) }} aria-hidden="true">
                <span>{mark(tick)}</span>
              </span>
            ))}
            {columns.map((column) => (
              <div
                key={column.key}
                className="columns-slot"
                style={{ '--height': heightOf(column.value) }}
                tabIndex={0}
                role="img"
                aria-label={`${column.name}: ${tell(column.value)}`}
                data-tip={`${tell(column.value)} · ${column.name}`}
              >
                {column === tallest && <span className="columns-value">{peak(column.value)}</span>}
                <span className="columns-bar" />
              </div>
            ))}
          </div>
          <div className="columns-axis" aria-hidden="true">
            {columns.map((column) => (
              <span key={column.key}>
                {column.short ? (
                  <>
                    <span className="columns-label">{column.label}</span>
                    <span className="columns-label columns-label--short">{column.short}</span>
                  </>
                ) : (
                  column.label
                )}
                {column.under && <small>{column.under}</small>}
              </span>
            ))}
          </div>
        </figure>
      )}

      {children}
    </section>
  );
};

/** The times of a check-in, to change them or to add one that was forgotten. */
const CheckinDialog = ({ session, onSaved, onCancel }) => {
  const [start, setStart] = useState(session ? toInputTime(session.start) : '');
  const [end, setEnd] = useState(session ? toInputTime(session.end) : '');
  const [error, setError] = useState('');

  const save = () => {
    const times = { start: fromInputTime(start), end: fromInputTime(end) };
    const { error: problem } = session
      ? checkinService.updateSession(session.id, times)
      : checkinService.addSession(times);
    if (problem) setError(problem);
    else onSaved();
  };

  const field = (label, value, setValue) => (
    <label className="field">
      <span className="field-label">{label}</span>
      <input
        type="datetime-local"
        className="input"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setError('');
        }}
      />
    </label>
  );

  return (
    <Modal
      title={session ? 'Change a check-in' : 'Add a check-in'}
      onClose={onCancel}
      error={error}
      startInFirstField={!session}
      footer={
        <>
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn btn--primary" onClick={save}>{session ? 'Save Changes' : 'Add'}</button>
        </>
      }
    >
      <div className="modal-fields">
        {field('Checked in', start, setStart)}
        {field('Checked out', end, setEnd)}
      </div>
    </Modal>
  );
};

/**
 * Every check-in, the latest first: when it began and ended, and how long it
 * was. Each can be changed or deleted, and a forgotten one added by hand.
 */
const CheckinLog = ({ time, onChanged }) => {
  const [showAll, setShowAll] = useState(false);
  /** The check-in in the pop-up, or 'new' for one to add. */
  const [editing, setEditing] = useState(null);
  const { sessions, open, now } = time;

  const remove = (session) => {
    const removed = checkinService.removeSession(session.id);
    onChanged();
    notify(
      `Deleted the check-in of ${formatDay(session.start)}.`,
      'ok',
      undo(() => checkinService.restoreSession(removed))
    );
  };

  const when = (session) => `${formatDay(session.start)}, ${formatClock(session.start)}`;

  return (
    <section className="stats-card stats-card--wide" aria-label="Check-ins">
      <div className="stats-card-head">
        <h2 className="stats-card-title">Check-ins</h2>
        <button type="button" className="btn btn--text" onClick={() => setEditing('new')}>
          <Icon name="plus" size={15} />
          Add one by hand
        </button>
      </div>

      {open && (
        <p className="stats-note" role="status">
          Checked in since {formatClock(open)}
          {isSameDay(open, now) ? '' : ` on ${formatDay(open)}`}: {lengthOf(now - open)} so far.
        </p>
      )}

      {sessions.length === 0 ? (
        !open && (
          <p className="stats-note">
            None yet. Press the check-in button at the top right when you start, and again when you are done.
          </p>
        )
      ) : (
        <table className="stats-table checkin-table">
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">In</th>
              <th scope="col">Out</th>
              <th scope="col">Time</th>
              <th scope="col" aria-label="Change or delete" />
            </tr>
          </thead>
          <tbody>
            {(showAll ? sessions : sessions.slice(0, TOP)).map((session) => (
              <tr key={session.id}>
                <th scope="row">{formatDay(session.start)}</th>
                <td>{formatClock(session.start)}</td>
                <td>
                  {/* The day too, for one that went on past midnight. */}
                  {isSameDay(session.start, session.end) ? '' : `${formatDay(session.end)}, `}
                  {formatClock(session.end)}
                </td>
                <td>{lengthOf(session.end - session.start)}</td>
                <td>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setEditing(session)}
                    aria-label={`Change the check-in of ${when(session)}`}
                    title="Change"
                  >
                    <Icon name="edit" size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn--danger"
                    onClick={() => remove(session)}
                    aria-label={`Delete the check-in of ${when(session)}`}
                    title="Delete"
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {sessions.length > TOP && (
        <button type="button" className="btn btn--text" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>
          {showAll ? `Show the last ${TOP}` : `Show all ${sessions.length.toLocaleString()}`}
        </button>
      )}

      {editing && (
        <CheckinDialog
          session={editing === 'new' ? null : editing}
          onCancel={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onChanged();
          }}
        />
      )}
    </section>
  );
};

/**
 * What the collection adds up to, and the time spent on the site: headline
 * numbers, then who and what has the most videos, what was added when, and
 * the check-ins.
 */
const StatsPage = () => {
  const [stats, setStats] = useState(statsService.getStats);
  const [time, setTime] = useState(() => statsService.getTimeStats());

  const recount = useCallback(() => setTime(statsService.getTimeStats()), []);
  useRemoteRefresh(
    useCallback(() => {
      setStats(statsService.getStats());
      recount();
    }, [recount])
  );

  // A visit that is under way gets longer while the page is open.
  useEffect(() => {
    if (!time.open) return undefined;
    const timer = setInterval(recount, RECOUNT_MS);
    return () => clearInterval(timer);
  }, [time.open, recount]);

  const { totals, byStar, byCategory, months, undated } = stats;
  const nothingYet = totals.stars === 0 && totals.videos === 0 && time.count === 0 && !time.open;

  return (
    <main className="page stats">
      <PageHeader title="Stats" />

      {nothingYet ? (
        <EmptyState icon="bar-chart" title="Nothing to count yet" hint="Add an actor and their videos, and the numbers appear here.">
          <Link className="btn btn--primary" to="/">Go to Actors</Link>
        </EmptyState>
      ) : (
        <>
          <ul className="stat-tiles" aria-label="Totals">
            <StatTile label="Actors" value={totals.stars.toLocaleString()} />
            <StatTile label="Videos" value={totals.videos.toLocaleString()} />
            <StatTile
              label="Favourites"
              value={totals.favorites.toLocaleString()}
              note={totals.favorites > 0 ? `${shareOf(totals.favorites, totals.videos)} of your videos` : undefined}
            />
            <StatTile label="Categories" value={totals.categories.toLocaleString()} />
            <StatTile
              label="Watch time"
              value={formatLength(totals.seconds)}
              note={
                totals.timed < totals.videos
                  ? `of the ${countOf(totals.timed, 'video')} with a duration`
                  : undefined
              }
            />
            <StatTile
              label="Time on the site"
              value={lengthOf(time.total)}
              note={
                [time.count > 0 && countOf(time.count, 'check-in'), time.open && 'checked in now']
                  .filter(Boolean)
                  .join(', ') || undefined
              }
            />
          </ul>

          <div className="stats-cards">
            {totals.videos > 0 && (
              <>
                <RankedBars
                  title="Videos per actor"
                  rows={byStar}
                  videoCount={totals.videos}
                  pathOf={(row) => `/actor/${encodeURIComponent(row.key)}`}
                />
                {byCategory.length > 0 && (
                  <RankedBars
                    title="Videos per category"
                    rows={byCategory}
                    videoCount={totals.videos}
                    pathOf={(row) => pathWithTags('/videos', [row.name])}
                  />
                )}
                <ColumnChart
                  title="Videos added per month"
                  columns={months.map((month, i) => ({
                    key: month.key,
                    label: month.label,
                    // Its first letter where twelve names don't fit side by side.
                    short: month.label.charAt(0),
                    // The year under the first month, and where a new one begins.
                    under: i === 0 || month.key.endsWith('-01') ? String(month.year) : undefined,
                    name: month.name,
                    value: month.count,
                  }))}
                  tell={(count) => countOf(count, 'video')}
                  heads={['Month', 'Videos added']}
                  empty="No video was added in the last twelve months."
                >
                  {undated > 0 && (
                    <p className="stats-note">
                      {countOf(undated, 'video')} {undated === 1 ? 'says' : 'say'} nothing of when{' '}
                      {undated === 1 ? 'it was' : 'they were'} added, and {undated === 1 ? 'is' : 'are'} not counted here.
                    </p>
                  )}
                </ColumnChart>
              </>
            )}

            <ColumnChart
              title="Time on the site per day"
              columns={time.days.map((day, i) => ({
                key: day.key,
                label: day.label,
                // The month under the first day, and where a new one begins.
                under: i === 0 || day.label === '1' ? day.month : undefined,
                name: day.name,
                value: day.ms / HOUR_MS,
              }))}
              tell={(hours) => lengthOf(hours * HOUR_MS)}
              mark={(hours) => `${hours} h`}
              peak={(hours) => lengthOf(hours * HOUR_MS)}
              heads={['Day', 'Time on the site']}
              empty="No time was checked in during the last two weeks."
            />

            <CheckinLog time={time} onChanged={recount} />
          </div>
        </>
      )}
    </main>
  );
};

export default StatsPage;
