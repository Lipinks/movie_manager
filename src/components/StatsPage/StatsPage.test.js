import { act, render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import * as storage from '../../utils/storage';
import { formatClock, formatDay, nowInIST } from '../../utils/dateUtils';
import Feedback from '../common/feedback';
import StatsPage from './StatsPage';

jest.mock('../../utils/dateUtils', () => ({ ...jest.requireActual('../../utils/dateUtils'), nowInIST: jest.fn() }));

const video = (id, extra = {}) => ({ id, name: `Clip ${id}`, imageUrl: 'x', url: '', tags: [], ...extra });

const renderPage = () =>
  render(
    <MemoryRouter>
      <StatsPage />
      <Feedback />
    </MemoryRouter>
  );

const tile = (label) => screen.getByText(label).closest('li');
const card = (title) => within(screen.getByRole('region', { name: title }));

beforeEach(() => {
  nowInIST.mockReturnValue('2026-03-15T10:00');
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
});

describe('with a collection', () => {
  beforeEach(() => {
    storage.setItem(storage.KEYS.STARS, [
      { Name: 'Amara Dawn', Image_Link: 'a.jpg', Tags: ['Dancer'] },
      { Name: 'Bela Stone', Image_Link: 'b.jpg' },
    ]);
    storage.setItem(storage.KEYS.FAVORITES, {
      'amara dawn': [
        video(1, { creation: '2026-03-01T10:00', videoDuration: '10:00', isFavorite: true, tags: ['Drama'] }),
        video(2, { creation: '2026-03-10T09:00', videoDuration: '1:00:00' }),
        video(3),
      ],
      'bela stone': [video(1, { creation: '2025-12-20T08:00', videoDuration: '5:00', tags: ['Drama'] })],
    });
  });

  it('leads with the totals', () => {
    renderPage();

    expect(tile('Actors')).toHaveTextContent('2');
    expect(tile('Videos')).toHaveTextContent('4');
    expect(tile('Favourites')).toHaveTextContent('125% of your videos');
    expect(tile('Categories')).toHaveTextContent('2');
    expect(tile('Watch time')).toHaveTextContent('1 h 15 minof the 3 videos with a duration');
  });

  it('ranks the actors and the categories, each row leading to its videos', () => {
    renderPage();

    const stars = card('Videos per actor').getAllByRole('link');
    expect(stars.map((row) => row.getAttribute('aria-label'))).toEqual([
      'Amara Dawn: 3 videos, 75% of your videos',
      'Bela Stone: 1 video, 25% of your videos',
    ]);
    expect(stars[0]).toHaveAttribute('href', '/actor/amara%20dawn');
    // The longest bar spans the plot; the others are in proportion.
    expect(stars.map((row) => row.querySelector('.ranked-bar').style.width)).toEqual(['100%', '33.33333333333333%']);

    const categories = card('Videos per category').getAllByRole('link');
    expect(categories.map((row) => row.textContent)).toEqual(['Dancer3', 'Drama2']);
    expect(categories[0]).toHaveAttribute('href', '/videos?genre=Dancer');
  });

  it('draws the videos added per month, with only the tallest column numbered', () => {
    renderPage();
    const chart = card('Videos added per month');

    const columns = chart.getAllByRole('img');
    expect(columns).toHaveLength(12);
    expect(columns[11]).toHaveAccessibleName('March 2026: 2 videos');
    expect(columns[8]).toHaveAccessibleName('December 2025: 1 video');
    expect(columns[10]).toHaveAccessibleName('February 2026: 0 videos');
    // What a column says when it is pointed at: the number first.
    expect(columns[11]).toHaveAttribute('data-tip', '2 videos · March 2026');
    expect(columns[11].style.getPropertyValue('--height')).toBe('100%');
    expect(columns[8].style.getPropertyValue('--height')).toBe('50%');
    expect(document.querySelectorAll('.columns-value')).toHaveLength(1);
    expect(columns[11]).toHaveTextContent('2');

    expect(chart.getByText(/1 video says nothing of when it was added/)).toBeInTheDocument();
  });

  it('gives the same numbers as a table', () => {
    renderPage();
    const chart = card('Videos added per month');

    fireEvent.click(chart.getByRole('button', { name: 'Show as a table' }));

    expect(chart.queryByRole('img')).toBeNull();
    expect(chart.getByRole('row', { name: 'March 2026 2' })).toBeInTheDocument();
    expect(chart.getAllByRole('row')).toHaveLength(13);

    fireEvent.click(chart.getByRole('button', { name: 'Show the chart' }));
    expect(chart.getAllByRole('img')).toHaveLength(12);
  });
});

it('shows the ten largest of a long list, and the rest when asked', () => {
  storage.setItem(storage.KEYS.STARS, [{ Name: 'Amara Dawn', Image_Link: 'a.jpg' }]);
  storage.setItem(storage.KEYS.FAVORITES, {
    'amara dawn': Array.from({ length: 12 }, (_, i) => video(i + 1, { tags: [`Genre ${String(i + 1).padStart(2, '0')}`] })),
  });
  renderPage();
  const categories = card('Videos per category');

  expect(categories.getAllByRole('link')).toHaveLength(10);
  fireEvent.click(categories.getByRole('button', { name: 'Show all 12' }));
  expect(categories.getAllByRole('link')).toHaveLength(12);
  fireEvent.click(categories.getByRole('button', { name: 'Show the top 10' }));
  expect(categories.getAllByRole('link')).toHaveLength(10);
});

it('says so when no video was added lately, instead of an empty chart', () => {
  storage.setItem(storage.KEYS.STARS, [{ Name: 'Amara Dawn', Image_Link: 'a.jpg' }]);
  storage.setItem(storage.KEYS.FAVORITES, { 'amara dawn': [video(1, { creation: '2024-01-01T10:00' })] });
  renderPage();

  expect(screen.getByText('No video was added in the last twelve months.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Show as a table' })).toBeNull();
});

it('points to the Actors page while there is nothing to count', () => {
  renderPage();

  expect(screen.getByText('Nothing to count yet')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Go to Actors' })).toHaveAttribute('href', '/');
});

describe('the time on the site', () => {
  /** A moment in March 2026, in this machine's time zone. */
  const at = (day, hour, minute = 0) => new Date(2026, 2, day, hour, minute).getTime();
  const savedSessions = () => storage.getItem(storage.KEYS.CHECKINS).sessions;
  const logRows = () => within(card('Check-ins').getByRole('table')).getAllByRole('row').slice(1);

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(at(15, 18));
    storage.setItem(storage.KEYS.CHECKINS, {
      open: null,
      sessions: [
        { id: 1, start: at(14, 22), end: at(15, 1) }, // past midnight
        { id: 2, start: at(10, 9), end: at(10, 10, 30) },
      ],
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('is added up, and drawn per day for the last two weeks', () => {
    renderPage();

    expect(tile('Time on the site')).toHaveTextContent('4 h 30 min2 check-ins');

    const columns = card('Time on the site per day').getAllByRole('img');
    expect(columns).toHaveLength(14);
    expect(columns[8]).toHaveAccessibleName(/10 March: 1 h 30 min$/);
    // The visit past midnight is split between its two days.
    expect(columns[12]).toHaveAccessibleName(/14 March: 2 h$/);
    expect(columns[13]).toHaveAccessibleName(/15 March: 1 h$/);
    expect(columns[9]).toHaveAccessibleName(/11 March: 0 min$/);
    expect(columns[12].style.getPropertyValue('--height')).toBe('100%');
    expect(columns[8].style.getPropertyValue('--height')).toBe('75%');
    // The tallest carries its time, and the lines are in hours.
    expect(columns[12]).toHaveTextContent('2 h');
    expect([...document.querySelectorAll('.columns-line')].map((line) => line.textContent)).toEqual(['0 h', '1 h', '2 h']);
  });

  it('gives the days as a table too', () => {
    renderPage();
    const chart = card('Time on the site per day');

    fireEvent.click(chart.getByRole('button', { name: 'Show as a table' }));

    expect(chart.getAllByRole('row')).toHaveLength(15);
    expect(chart.getByRole('row', { name: /14 March 2 h$/ })).toBeInTheDocument();
  });

  it('lists the check-ins, the latest first, one past midnight with the day it ended on', () => {
    renderPage();
    const [latest, earlier] = logRows();

    expect(latest).toHaveTextContent(`${formatDay(at(14, 22))}${formatClock(at(14, 22))}`);
    expect(latest).toHaveTextContent(`${formatDay(at(15, 1))}, ${formatClock(at(15, 1))}3 h`);
    expect(earlier).toHaveTextContent(`${formatClock(at(10, 9))}${formatClock(at(10, 10, 30))}1 h 30 min`);
  });

  it('counts a visit that is under way, minute by minute', () => {
    storage.setItem(storage.KEYS.CHECKINS, { open: at(15, 17), sessions: [] });
    renderPage();
    expect(tile('Time on the site')).toHaveTextContent('1 hchecked in now');

    act(() => jest.advanceTimersByTime(30 * 60 * 1000));

    expect(tile('Time on the site')).toHaveTextContent('1 h 30 minchecked in now');
    expect(card('Check-ins').getByRole('status')).toHaveTextContent(`Checked in since ${formatClock(at(15, 17))}: 1 h 30 min so far.`);
    expect(card('Time on the site per day').getAllByRole('img')[13]).toHaveAccessibleName(/15 March: 1 h 30 min$/);
  });

  it('changes a check-in, unless the new times make no visit', () => {
    renderPage();
    fireEvent.click(card('Check-ins').getAllByRole('button', { name: /^Change the check-in/ })[1]);
    const dialog = within(screen.getByRole('dialog', { name: 'Change a check-in' }));
    expect(dialog.getByLabelText('Checked in')).toHaveValue('2026-03-10T09:00');
    expect(dialog.getByLabelText('Checked out')).toHaveValue('2026-03-10T10:30');

    fireEvent.change(dialog.getByLabelText('Checked out'), { target: { value: '2026-03-10T08:00' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save Changes' }));
    expect(dialog.getByRole('alert')).toHaveTextContent('The check-out has to be after the check-in.');
    expect(savedSessions()).toContainEqual({ id: 2, start: at(10, 9), end: at(10, 10, 30) });

    fireEvent.change(dialog.getByLabelText('Checked out'), { target: { value: '2026-03-10T12:00' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save Changes' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(savedSessions()).toContainEqual({ id: 2, start: at(10, 9), end: at(10, 12) });
    expect(tile('Time on the site')).toHaveTextContent('6 h2 check-ins');
  });

  it('adds a check-in that was forgotten', () => {
    renderPage();
    fireEvent.click(card('Check-ins').getByRole('button', { name: 'Add one by hand' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add a check-in' }));

    fireEvent.click(dialog.getByRole('button', { name: 'Add' }));
    expect(dialog.getByRole('alert')).toHaveTextContent('Enter both times.');

    fireEvent.change(dialog.getByLabelText('Checked in'), { target: { value: '2026-03-12T20:00' } });
    fireEvent.change(dialog.getByLabelText('Checked out'), { target: { value: '2026-03-12T21:15' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Add' }));

    expect(savedSessions()).toContainEqual(expect.objectContaining({ start: at(12, 20), end: at(12, 21, 15) }));
    expect(logRows()).toHaveLength(3);
    expect(logRows()[1]).toHaveTextContent('1 h 15 min');
  });

  it('deletes a check-in, and puts it back with Undo', () => {
    renderPage();

    fireEvent.click(card('Check-ins').getAllByRole('button', { name: /^Delete the check-in/ })[0]);
    expect(savedSessions().map((session) => session.id)).toEqual([2]);
    expect(logRows()).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent(`Deleted the check-in of ${formatDay(at(14, 22))}.`);

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(savedSessions().map((session) => session.id).sort()).toEqual([1, 2]);
    expect(logRows()).toHaveLength(2);
  });

  it('is shown on its own, before there is an actor or a video', () => {
    renderPage();

    expect(screen.queryByText('Nothing to count yet')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Videos per actor' })).toBeNull();
    expect(card('Check-ins').getByRole('table')).toBeInTheDocument();
  });
});
