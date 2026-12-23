import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import * as storage from '../../utils/storage';
import VideosPage from './VideosPage';

/** 120 videos for one star; even ones tagged "even", odd ones "odd". */
const seedVideos = () => {
  const videos = Array.from({ length: 120 }, (_, i) => ({
    id: i + 1,
    name: `Video ${i + 1}`,
    imageUrl: `https://example.test/${i + 1}.jpg`,
    url: `https://example.test/watch/${i + 1}`,
    tags: [i % 2 === 0 ? 'even' : 'odd'],
  }));
  storage.setItem(storage.KEYS.STARS, [{ Name: 'Test Star', Image_Link: '' }]);
  storage.setItem(storage.KEYS.FAVORITES, { 'test star': videos });
  storage.setItem(storage.KEYS.TAGS, ['even', 'odd']);
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/videos']}>
      <VideosPage starName="" />
    </MemoryRouter>
  );

const cardCount = (container) => container.querySelectorAll('.video-card').length;

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  seedVideos();
});

afterEach(() => {
  delete global.IntersectionObserver;
});

it('renders 50 videos at first and 50 more on "Show more"', () => {
  const { container } = renderPage();
  expect(cardCount(container)).toBe(50);

  fireEvent.click(screen.getByRole('button', { name: 'Show more (70 left)' }));
  expect(cardCount(container)).toBe(100);

  fireEvent.click(screen.getByRole('button', { name: 'Show more (20 left)' }));
  expect(cardCount(container)).toBe(120);
  expect(screen.queryByRole('button', { name: /Show more/ })).toBeNull();
});

it('loads the next 50 by itself when the end of the list nears the screen', () => {
  let notify;
  global.IntersectionObserver = class {
    constructor(callback) {
      notify = callback;
    }
    observe() {}
    disconnect() {}
  };

  const { container } = renderPage();
  act(() => notify([{ isIntersecting: true }]));

  expect(cardCount(container)).toBe(100);
});

describe('clicking a video card', () => {
  const firstCard = (container) => container.querySelector('.video-card');
  let open;

  beforeEach(() => {
    open = jest.spyOn(window, 'open').mockImplementation(() => null);
  });

  it.each([
    ['the picture', '.card-image img'],
    ['the video name', '.video-name'],
    ['the empty space beside the name and star', '.card-content'],
    ['the space around the tags', '.video-tags-container'],
  ])('opens the video from %s', (_, selector) => {
    const { container } = renderPage();
    const number = firstCard(container).querySelector('.video-name').textContent.replace('Video ', '');

    fireEvent.click(firstCard(container).querySelector(selector));

    expect(open).toHaveBeenCalledWith(`https://example.test/watch/${number}`, '_blank', 'noopener,noreferrer');
  });

  it('follows the star link instead of opening the video', () => {
    const { container } = renderPage();
    fireEvent.click(firstCard(container).querySelector('.star-name'));
    expect(open).not.toHaveBeenCalled();
  });

  it('filters by a tag instead of opening the video', () => {
    const { container } = renderPage();
    fireEvent.click(firstCard(container).querySelector('.video-tag'));
    expect(open).not.toHaveBeenCalled();
    expect(firstCard(container).querySelector('.video-tag')).toHaveClass('highlighted');
  });

  it('edits instead of opening the video', () => {
    const { container } = renderPage();
    fireEvent.click(firstCard(container).querySelector('.edit-btn svg'));
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Edit Video' })).toBeInTheDocument();
  });
});

describe('copying names', () => {
  let writeText;

  beforeEach(() => {
    writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  });

  afterEach(() => {
    delete navigator.clipboard;
  });

  it("copies a video's name without opening the video", async () => {
    const open = jest.spyOn(window, 'open').mockImplementation(() => null);
    const { container } = renderPage();
    const card = container.querySelector('.video-card');

    fireEvent.click(card.querySelector('.copy-btn'));

    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(card.querySelector('.video-name').textContent);
    expect(open).not.toHaveBeenCalled();
  });

  it("copies the star's name on their page", async () => {
    render(
      <MemoryRouter>
        <VideosPage starName="Test Star" starImage="x.jpg" />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copy star name' }));

    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith('Test Star');
  });

  it('says so when the browser refuses', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    const { container } = renderPage();

    fireEvent.click(container.querySelector('.video-card .copy-btn'));

    expect(await screen.findByRole('button', { name: "Couldn't copy" })).toBeInTheDocument();
  });
});

describe('the order of the videos', () => {
  const inOrder = Array.from({ length: 50 }, (_, i) => `Video ${i + 1}`);
  const shown = (container) => [...container.querySelectorAll('.video-name')].map((el) => el.textContent);
  const pickSort = (container, label) => {
    fireEvent.click(container.querySelectorAll('.dropdown-trigger')[1]);
    fireEvent.click(screen.getByText(label, { selector: '.dropdown-option' }));
  };

  it('is random on the Videos page, and the same when coming back to it', () => {
    const first = renderPage();
    const before = shown(first.container);
    expect(before).not.toEqual(inOrder);
    first.unmount();

    expect(shown(renderPage().container)).toEqual(before);
  });

  it('keeps the other videos in place when one is deleted', () => {
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    const { container } = renderPage();
    const before = shown(container);

    fireEvent.click(container.querySelector('.video-card .delete-btn'));

    expect(shown(container).slice(0, 49)).toEqual(before.slice(1));
  });

  it('changes with Shuffle, which also takes over from a date sort', () => {
    const { container } = renderPage();
    const before = shown(container);
    fireEvent.click(screen.getByRole('button', { name: /Shuffle/ }));
    const reshuffled = shown(container);
    expect(reshuffled).not.toEqual(before);

    // These videos have no dates, so a date sort leaves them as added.
    pickSort(container, 'Creation Time');
    expect(shown(container)).toEqual(inOrder);

    fireEvent.click(screen.getByRole('button', { name: /Shuffle/ }));
    expect(shown(container)).not.toEqual(inOrder);
  });

  it("stays as added on a star's own page, until Shuffle is pressed", () => {
    const { container } = render(
      <MemoryRouter>
        <VideosPage starName="Test Star" />
      </MemoryRouter>
    );
    expect(shown(container)).toEqual(inOrder);

    fireEvent.click(screen.getByRole('button', { name: /Shuffle/ }));
    expect(shown(container)).not.toEqual(inOrder);
  });
});

describe('"See all" from the site search (?q=)', () => {
  const renderWithQuery = (query) =>
    render(
      <MemoryRouter initialEntries={[`/videos?q=${encodeURIComponent(query)}`]}>
        <VideosPage starName="" />
      </MemoryRouter>
    );

  it('shows only matching videos, and says what it is filtering by', () => {
    // Every word must appear: "11" is in "Video 11" and "Video 110"–"Video 119".
    const { container } = renderWithQuery('video 11');
    expect(cardCount(container)).toBe(11);
    expect(screen.getByText(/Videos matching/)).toHaveTextContent('Videos matching “video 11” (11)');
  });

  it('goes back to every video when the filter is cleared', () => {
    const { container } = renderWithQuery('video 11');
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(cardCount(container)).toBe(50);
    expect(screen.queryByText(/Videos matching/)).toBeNull();
  });
});

it('starts again from the first 50 when the category filter changes', () => {
  const { container } = renderPage();
  fireEvent.click(screen.getByRole('button', { name: 'Show more (70 left)' }));
  expect(cardCount(container)).toBe(100);

  // Clicking the first card's tag chip filters to its category: 60 videos, even or odd.
  fireEvent.click(container.querySelector('.video-tag'));

  expect(cardCount(container)).toBe(50);
  expect(screen.getByRole('button', { name: 'Show more (10 left)' })).toBeInTheDocument();
});

it("moves a video off a star's page to the chosen star", () => {
  storage.setItem(storage.KEYS.STARS, [
    { Name: 'Test Star', Image_Link: '', Tags: ['even'] },
    { Name: 'Other Star', Image_Link: '', Tags: ['odd'] },
  ]);
  const { container } = render(
    <MemoryRouter>
      <VideosPage starName="Test Star" starImage="x.jpg" starTags={['even']} />
    </MemoryRouter>
  );
  const shown = () => [...container.querySelectorAll('.video-name')].map((name) => name.textContent);
  expect(shown()[0]).toBe('Video 1');

  fireEvent.click(container.querySelector('.video-card .edit-btn'));
  fireEvent.click(screen.getByRole('button', { name: 'Move' }));
  // Only the other star is offered.
  expect([...container.querySelectorAll('.video-move .dropdown-option')].map((o) => o.textContent)).toEqual(['Other Star']);
  fireEvent.click(screen.getByText('Other Star', { selector: '.dropdown-option' }));
  fireEvent.click(screen.getByRole('button', { name: 'Move' }));

  expect(container.querySelector('.modal-dialog')).toBeNull();
  expect(shown()).not.toContain('Video 1');
  const stored = storage.getItem(storage.KEYS.FAVORITES);
  expect(stored['test star']).toHaveLength(119);
  expect(stored['other star']).toEqual([expect.objectContaining({ id: 1, name: 'Video 1', tags: ['odd'] })]);
});
