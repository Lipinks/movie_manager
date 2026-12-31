import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import * as storage from '../../utils/storage';
import { nowInIST } from '../../utils/dateUtils';
import StatsPage from './StatsPage';

jest.mock('../../utils/dateUtils', () => ({ ...jest.requireActual('../../utils/dateUtils'), nowInIST: jest.fn() }));

const video = (id, extra = {}) => ({ id, name: `Clip ${id}`, imageUrl: 'x', url: '', tags: [], ...extra });

const renderPage = () =>
  render(
    <MemoryRouter>
      <StatsPage />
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

    expect(tile('Stars')).toHaveTextContent('2');
    expect(tile('Videos')).toHaveTextContent('4');
    expect(tile('Favourites')).toHaveTextContent('125% of your videos');
    expect(tile('Categories')).toHaveTextContent('2');
    expect(tile('Watch time')).toHaveTextContent('1 h 15 minof the 3 videos with a duration');
  });

  it('ranks the stars and the categories, each row leading to its videos', () => {
    renderPage();

    const stars = card('Videos per star').getAllByRole('link');
    expect(stars.map((row) => row.getAttribute('aria-label'))).toEqual([
      'Amara Dawn: 3 videos, 75% of your videos',
      'Bela Stone: 1 video, 25% of your videos',
    ]);
    expect(stars[0]).toHaveAttribute('href', '/star/amara%20dawn');
    // The longest bar spans the plot; the others are in proportion.
    expect(stars.map((row) => row.querySelector('.ranked-bar').style.width)).toEqual(['100%', '33.33333333333333%']);

    const categories = card('Videos per category').getAllByRole('link');
    expect(categories.map((row) => row.textContent)).toEqual(['Dancer3', 'Drama2']);
    expect(categories[0]).toHaveAttribute('href', '/videos?tag=Dancer');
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
    'amara dawn': Array.from({ length: 12 }, (_, i) => video(i + 1, { tags: [`Tag ${String(i + 1).padStart(2, '0')}`] })),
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

it('points to the Stars page while there is nothing to count', () => {
  renderPage();

  expect(screen.getByText('Nothing to count yet')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Go to Stars' })).toHaveAttribute('href', '/');
});
