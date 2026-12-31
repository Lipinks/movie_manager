import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../common/EmptyState';
import PageHeader from '../common/PageHeader';
import { pathWithTags } from '../../hooks/useFilters';
import { useRemoteRefresh } from '../../hooks/useRemoteRefresh';
import * as statsService from '../../services/statsService';
import { formatLength } from '../../utils/duration';
import { countOf } from '../../utils/text';
import './StatsPage.css';

/** How many rows a ranked list shows before "Show all". */
const TOP = 10;

/** "8%" of a whole, and "under 1%" for what would round to nothing. */
const shareOf = (count, whole) => {
  const percent = Math.round((count / whole) * 100);
  return percent ? `${percent}%` : 'under 1%';
};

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

/**
 * Videos added in each of the last twelve months, as columns. Only the
 * tallest one carries its number; the others give theirs when pointed at or
 * reached with the keyboard, and all of them are in the table.
 */
const MonthColumns = ({ months, undated }) => {
  const [asTable, setAsTable] = useState(false);
  const most = Math.max(...months.map((month) => month.count));
  const { top, ticks } = scaleFor(most);
  const tallest = months.find((month) => month.count === most);
  const heightOf = (count) => `${(count / top) * 100}%`;

  return (
    <section className="stats-card stats-card--wide" aria-label="Videos added per month">
      <div className="stats-card-head">
        <h2 className="stats-card-title">Videos added per month</h2>
        {most > 0 && (
          <button type="button" className="btn btn--text" onClick={() => setAsTable(!asTable)}>
            {asTable ? 'Show the chart' : 'Show as a table'}
          </button>
        )}
      </div>

      {most === 0 ? (
        <p className="stats-note">No video was added in the last twelve months.</p>
      ) : asTable ? (
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Videos added</th>
            </tr>
          </thead>
          <tbody>
            {months.map((month) => (
              <tr key={month.key}>
                <th scope="row">{month.name}</th>
                <td>{month.count.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <figure className="columns">
          <div className="columns-plot">
            {ticks.map((tick) => (
              <span key={tick} className="columns-line" style={{ bottom: heightOf(tick) }} aria-hidden="true">
                <span>{tick.toLocaleString()}</span>
              </span>
            ))}
            {months.map((month) => (
              <div
                key={month.key}
                className="columns-slot"
                style={{ '--height': heightOf(month.count) }}
                tabIndex={0}
                role="img"
                aria-label={`${month.name}: ${countOf(month.count, 'video')}`}
                data-tip={`${countOf(month.count, 'video')} · ${month.name}`}
              >
                {month === tallest && <span className="columns-value">{month.count.toLocaleString()}</span>}
                <span className="columns-bar" />
              </div>
            ))}
          </div>
          <div className="columns-axis" aria-hidden="true">
            {months.map((month, i) => (
              <span key={month.key}>
                {/* Its first letter where twelve names don't fit side by side. */}
                <span className="columns-month">{month.label}</span>
                <span className="columns-month columns-month--short">{month.label.charAt(0)}</span>
                {/* The year under the first month, and where a new one begins. */}
                {(i === 0 || month.key.endsWith('-01')) && <small>{month.year}</small>}
              </span>
            ))}
          </div>
        </figure>
      )}

      {undated > 0 && (
        <p className="stats-note">
          {countOf(undated, 'video')} {undated === 1 ? 'says' : 'say'} nothing of when {undated === 1 ? 'it was' : 'they were'} added,
          and {undated === 1 ? 'is' : 'are'} not counted here.
        </p>
      )}
    </section>
  );
};

/** What the collection adds up to: headline numbers, then who and what has the most videos. */
const StatsPage = () => {
  const [stats, setStats] = useState(statsService.getStats);
  useRemoteRefresh(useCallback(() => setStats(statsService.getStats()), []));

  const { totals, byStar, byCategory, months, undated } = stats;

  return (
    <main className="page stats">
      <PageHeader title="Stats" />

      {totals.stars === 0 && totals.videos === 0 ? (
        <EmptyState icon="bar-chart" title="Nothing to count yet" hint="Add a star and their videos, and the numbers appear here.">
          <Link className="btn btn--primary" to="/">Go to Stars</Link>
        </EmptyState>
      ) : (
        <>
          <ul className="stat-tiles" aria-label="Totals">
            <StatTile label="Stars" value={totals.stars.toLocaleString()} />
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
          </ul>

          {totals.videos > 0 && (
            <div className="stats-cards">
              <RankedBars
                title="Videos per star"
                rows={byStar}
                videoCount={totals.videos}
                pathOf={(row) => `/star/${encodeURIComponent(row.key)}`}
              />
              {byCategory.length > 0 && (
                <RankedBars
                  title="Videos per category"
                  rows={byCategory}
                  videoCount={totals.videos}
                  pathOf={(row) => pathWithTags('/videos', [row.name])}
                />
              )}
              <MonthColumns months={months} undated={undated} />
            </div>
          )}
        </>
      )}
    </main>
  );
};

export default StatsPage;
