import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import * as storage from '../../utils/storage';
import Feedback from '../common/feedback';
import ScrollKeeper from '../common/ScrollKeeper';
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
  storage.setItem(storage.KEYS.STARS, [{ Name: 'Test Actor', Image_Link: '' }]);
  storage.setItem(storage.KEYS.FAVORITES, { 'test actor': videos });
  storage.setItem(storage.KEYS.TAGS, ['even', 'odd']);
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/videos']}>
      <VideosPage starName="" />
    </MemoryRouter>
  );

const cardCount = (container) => container.querySelectorAll('.video-card').length;

const openFilter = () => fireEvent.click(screen.getByRole('button', { name: 'Filter by category' }));
const tick = (tag) => fireEvent.click(screen.getByRole('checkbox', { name: tag }));
/** The tags to filter by, with a ✓ before those in use. */
const offeredTags = () =>
  within(screen.getByRole('group', { name: 'Categories' }))
    .getAllByRole('checkbox')
    .map((box) => `${box.checked ? '✓ ' : ''}${box.closest('label').textContent}`);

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

describe('a video card', () => {
  const firstCard = (container) => within(container.querySelector('.video-card'));
  const videoLink = (card) => card.getByRole('link', { name: /^Video/ });

  it('is a link, laid over the whole card (.card-link), that opens the video in a new tab', () => {
    const { container } = renderPage();
    const link = videoLink(firstCard(container));
    const number = link.textContent.replace('Video ', '');

    expect(link).toHaveClass('card-link');
    expect(link).toHaveAttribute('href', `https://example.test/watch/${number}`);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('keeps the actor, the genres and the buttons out of that link', () => {
    const { container } = renderPage();
    const card = firstCard(container);
    const link = videoLink(card);

    expect(card.getByRole('link', { name: 'Test Actor' })).toHaveAttribute('href', '/actor/test%20actor');
    expect(link).not.toContainElement(card.getByRole('link', { name: 'Test Actor' }));
    card.getAllByRole('button').forEach((button) => expect(link).not.toContainElement(button));
  });

  it('is not a link when the video has no address', () => {
    storage.setItem(storage.KEYS.FAVORITES, { 'test actor': [{ id: 1, name: 'Video 1', imageUrl: 'x' }] });
    const { container } = renderPage();
    expect(firstCard(container).queryByRole('link', { name: 'Video 1' })).toBeNull();
    expect(firstCard(container).getByText('Video 1')).toBeInTheDocument();
  });

  it('filters by a genre when it is clicked, and stops when it is clicked again', () => {
    const { container } = renderPage();
    const tag = () => firstCard(container).getByRole('button', { name: /even|odd/ });

    fireEvent.click(tag());
    expect(tag()).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('.page-count')).toHaveTextContent('60');

    fireEvent.click(tag());
    expect(container.querySelector('.page-count')).toHaveTextContent('120');
  });

  it('opens the pop-up from its edit button', () => {
    const { container } = renderPage();
    fireEvent.click(firstCard(container).getByRole('button', { name: 'Edit video' }));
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

  it("copies a video's name", async () => {
    const { container } = renderPage();
    const card = container.querySelector('.video-card');

    fireEvent.click(card.querySelector('.copy-btn'));

    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(card.querySelector('.video-name').textContent);
  });

  it("copies the actor's name on their page", async () => {
    render(
      <MemoryRouter>
        <VideosPage starName="Test Actor" starImage="x.jpg" />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copy actor name' }));

    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith('Test Actor');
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
    fireEvent.click(within(container).getByRole('button', { name: /^Sort by/ }));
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

  it("stays as added on an actor's own page, until Shuffle is pressed", () => {
    const { container } = render(
      <MemoryRouter>
        <VideosPage starName="Test Actor" />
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
    expect(container.querySelector('.page-count')).toHaveTextContent('11');
    expect(screen.getByRole('button', { name: 'Clear search' })).toHaveTextContent('“video 11”');
  });

  it('goes back to every video when the filter is cleared', () => {
    const { container } = renderWithQuery('video 11');
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(cardCount(container)).toBe(50);
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
  });

  it('says so when nothing matches', () => {
    renderWithQuery('nothing like it');
    expect(screen.getByText('No videos match “nothing like it”')).toBeInTheDocument();
  });
});

it('points to adding an actor when there is none to add a video for', () => {
  storage.removeItem(storage.KEYS.STARS);
  storage.removeItem(storage.KEYS.FAVORITES);
  renderPage();
  expect(screen.getByRole('button', { name: 'Add Video' })).toBeDisabled();
  expect(screen.getByRole('link', { name: 'Go to Actors' })).toHaveAttribute('href', '/');
});

it('finds the page as it was left when going back to it', () => {
  const StarPage = () => {
    const navigate = useNavigate();
    return <button type="button" onClick={() => navigate(-1)}>Back</button>;
  };
  const { container } = render(
    <MemoryRouter initialEntries={['/videos']}>
      <ScrollKeeper />
      <Routes>
        <Route path="/videos" element={<VideosPage starName="" />} />
        <Route path="/actor/:name" element={<StarPage />} />
      </Routes>
    </MemoryRouter>
  );
  const boxes = () => [...container.querySelectorAll('.dropdown-trigger')].map((box) => box.textContent);

  fireEvent.click(screen.getByRole('button', { name: /^Sort by/ }));
  fireEvent.click(screen.getByText('Creation Time', { selector: '.dropdown-option' }));
  fireEvent.click(screen.getByRole('button', { name: 'Test Actor 120' })); // in the sidebar
  fireEvent.click(screen.getByRole('button', { name: 'Show more (70 left)' }));
  const before = boxes();

  fireEvent.click(container.querySelector('.video-card .star-name'));
  expect(cardCount(container)).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));

  expect(cardCount(container)).toBe(100);
  expect(boxes()).toEqual(before);
  expect(screen.getByRole('button', { name: 'Show every actor' })).toHaveTextContent('Test Actor');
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

it('shows every video of the actors with a genre, and the other videos that have it', () => {
  const clip = (id, tags) => ({ id, name: `Clip ${id}`, imageUrl: 'x', url: '', tags });
  storage.setItem(storage.KEYS.STARS, [
    { Name: 'Amara', Image_Link: '', Tags: ['Dancer'] },
    { Name: 'Bea', Image_Link: '', Tags: ['Singer'] },
  ]);
  storage.setItem(storage.KEYS.FAVORITES, {
    amara: [clip(1, []), clip(2, ['odd'])],
    bea: [clip(3, ['Dancer']), clip(4, ['even'])],
  });
  const { container } = render(
    <MemoryRouter initialEntries={['/videos?genre=Dancer']}>
      <VideosPage starName="" />
    </MemoryRouter>
  );
  expect([...container.querySelectorAll('.video-name')].map((name) => name.textContent).sort()).toEqual([
    'Clip 1',
    'Clip 2',
    'Clip 3',
  ]);

  // The filter offers the tags of both, with this one ticked.
  openFilter();
  expect(offeredTags()).toEqual(['✓ Dancer', 'even', 'odd', 'Singer']);
});

describe('filtering by several genres', () => {
  const clip = (id, tags, creation) => ({ id, name: `Clip ${id}`, imageUrl: 'x', url: '', tags, creation });
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const day = (n) => new Date(2026, 0, n).toISOString();

  // "Dancer" is Amara's own tag, so all of her videos are in it. Clips 1–3 have
  // both Dancer and Beach, 4–12 only Dancer, 13–20 only Beach, 21–24 neither.
  beforeEach(() => {
    storage.setItem(storage.KEYS.STARS, [
      { Name: 'Amara', Image_Link: '', Tags: ['Dancer'] },
      { Name: 'Bea', Image_Link: '' },
      { Name: 'Cleo', Image_Link: '' },
      { Name: 'Dina', Image_Link: '', Tags: ['Dancer', 'Singer'] }, // no videos
    ]);
    storage.setItem(storage.KEYS.FAVORITES, {
      amara: range(1, 12).map((n) => clip(n, n <= 3 ? ['Beach'] : [], day(n))),
      bea: range(13, 20).map((n) => clip(n, ['Beach'], day(n))),
      cleo: range(21, 24).map((n) => clip(n, ['Night'], day(n))),
    });
  });

  const open = (address = '/videos?genre=Dancer&genre=Beach', starName = '') => {
    const Address = () => <output data-testid="address">{useLocation().search}</output>;
    return render(
      <MemoryRouter initialEntries={[address]}>
        <VideosPage starName={starName} />
        <Address />
        <Feedback />
      </MemoryRouter>
    );
  };
  const shown = (container) =>
    [...container.querySelectorAll('.video-name')].map((name) => Number(name.textContent.replace('Clip ', '')));
  const sorted = (numbers) => [...numbers].sort((a, b) => a - b);
  const stars = (container) =>
    [...container.querySelectorAll('.star-list-item')].map((item) => [...item.children].map((el) => el.textContent).join(' '));
  const address = () => decodeURIComponent(screen.getByTestId('address').textContent);
  const click = (name) => fireEvent.click(screen.getByRole('button', { name }));

  it('shows the videos with any of them, those with the most of them first', () => {
    const { container } = open();
    expect(sorted(shown(container).slice(0, 3))).toEqual([1, 2, 3]);
    expect(sorted(shown(container))).toEqual(range(1, 20));
    expect(container.querySelector('.page-count')).toHaveTextContent('20');
  });

  it('leaves the order to a date sort when there is one', () => {
    const { container } = open('/videos?genre=Dancer&genre=Beach&sort=creation');
    expect(shown(container)).toEqual(range(1, 20).reverse());
  });

  it('can show only the videos with all of them, and remembers that', () => {
    const first = open();
    click('All genres');
    expect(sorted(shown(first.container))).toEqual([1, 2, 3]);
    first.unmount();

    const { container } = open();
    expect(sorted(shown(container))).toEqual([1, 2, 3]);
    expect(screen.getByRole('button', { name: 'All genres' })).toHaveAttribute('aria-pressed', 'true');
    click('Any genre');
    expect(shown(container)).toHaveLength(20);
  });

  it('only asks any or all when there are several', () => {
    open('/videos?genre=Beach&genre=&genre=Beach'); // still one tag
    expect(screen.getAllByRole('button', { name: /^Stop filtering/ })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'All genres' })).toBeNull();
  });

  it('starts from the top of what it shows', () => {
    const scrollTo = jest.spyOn(window, 'scrollTo');
    open();
    expect(scrollTo).not.toHaveBeenCalled();
    click('All genres');
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockRestore();
  });

  it('lists the actors that have the genres or a video with them', () => {
    const { container } = open();
    expect(stars(container)).toEqual(['All Actors 20', 'Amara 12', 'Bea 8', 'Dina 0']);
    click('All genres');
    expect(stars(container)).toEqual(['All Actors 3', 'Amara 3']);

    // A star that is picked stays, to be unpicked again.
    click('Amara 3');
    click('Stop filtering by Dancer');
    click('Stop filtering by Beach');
    expect(stars(container)).toEqual(['All Actors 24', 'Amara 12', 'Bea 8', 'Cleo 4', 'Dina 0']);
    openFilter();
    tick('Night');
    expect(stars(container)).toEqual(['All Actors 4', 'Amara 0', 'Cleo 4']);
  });

  it('is set from the list, the genres on the cards and the ones beside the title', () => {
    const { container } = open('/videos');
    openFilter();
    tick('Dancer');
    tick('Night');
    expect(address()).toBe('?genre=Dancer&genre=Night');
    expect(sorted(shown(container))).toEqual([...range(1, 12), ...range(21, 24)]);

    fireEvent.click(screen.getAllByRole('button', { name: 'Beach' })[0]);
    expect(offeredTags().filter((tag) => tag.startsWith('✓'))).toEqual(['✓ Beach', '✓ Dancer', '✓ Night']);
    openFilter(); // closes it
    expect(address()).toBe('?genre=Dancer&genre=Night&genre=Beach');
    screen.getAllByRole('button', { name: 'Beach' }).forEach((tag) => expect(tag).toHaveAttribute('aria-pressed', 'true'));
    fireEvent.click(screen.getAllByRole('button', { name: 'Night' })[0]);
    expect(address()).toBe('?genre=Dancer&genre=Beach');
    click('Stop filtering by Dancer');
    expect(address()).toBe('?genre=Beach');

    openFilter();
    click('Clear');
    expect(address()).toBe('');
    expect(shown(container)).toHaveLength(24);
  });

  it('counts both of two clicks made before the page is redrawn', () => {
    open('/videos');
    openFilter();
    const [beach, night] = ['Beach', 'Night'].map((name) => screen.getByRole('checkbox', { name }));
    act(() => {
      beach.click();
      night.click();
    });
    expect(address()).toBe('?genre=Beach&genre=Night');
  });

  it('offers the videos with any of them when none has all', () => {
    const { container } = open('/videos?genre=Dancer&genre=Night');
    click('All genres');
    expect(screen.getByText('No video has all of these genres')).toBeInTheDocument();
    click('Show videos with any of the genres');
    expect(shown(container)).toHaveLength(16);
  });

  it("offers the genres of the actor's videos on an actor's page", () => {
    const videos = storage.getItem(storage.KEYS.FAVORITES);
    storage.setItem(storage.KEYS.FAVORITES, {
      ...videos,
      amara: [...videos.amara, clip(25, ['Pool']), clip(26, ['Beach', 'Pool'])],
    });
    const { container } = open('/actor/amara', 'Amara');
    openFilter();
    // Not "Dancer", which is Amara's own: every one of these videos has it.
    expect(offeredTags()).toEqual(['Beach', 'Pool']);
    tick('Beach');
    expect(shown(container)).toEqual([1, 2, 3, 26]);
    tick('Pool');
    expect(shown(container)).toEqual([26, 1, 2, 3, 25]);
    click('All genres');
    expect(shown(container)).toEqual([26]);
    expect(address()).toBe('?genre=Beach&genre=Pool');
  });

  it("is closed again on the next actor's page", () => {
    const page = (starName) => (
      <MemoryRouter>
        <VideosPage starName={starName} />
      </MemoryRouter>
    );
    const { rerender } = render(page('Bea'));
    openFilter();
    expect(offeredTags()).toEqual(['Beach']);

    rerender(page('Cleo'));
    expect(screen.queryByRole('group', { name: 'Categories' })).toBeNull();
    openFilter();
    expect(offeredTags()).toEqual(['Night']);
  });

  it("works on an actor's page with links from elsewhere", () => {
    const { container } = open('/actor/amara?genre=Dancer&genre=Beach', 'Amara');
    // In the order they were added, but for the best matches.
    expect(shown(container)).toEqual(range(1, 12));
    click('All genres');
    expect(shown(container)).toEqual([1, 2, 3]);
  });

  it('goes on with the others when one of the genres is deleted', () => {
    const { container } = open('/videos?genre=Night&genre=Beach');
    fireEvent.click(container.querySelector('.video-card .edit-btn'));
    click('Delete genres');
    click('Delete Night');
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    expect(address()).toBe('?genre=Beach');
    expect(sorted(shown(container))).toEqual([1, 2, 3, ...range(13, 20)]);
  });
});

describe('deleting a video genre from the Edit Video pop-up', () => {
  const storedTags = () => storage.getItem(storage.KEYS.FAVORITES)['test actor'].flatMap((video) => video.tags);
  const deleteTag = (tag) => {
    // "odd" is a star's tag too.
    storage.setItem(storage.KEYS.STARS, [
      { Name: 'Test Actor', Image_Link: '' },
      { Name: 'Other Actor', Image_Link: '', Tags: ['odd'] },
    ]);
    const { container } = render(
      <MemoryRouter initialEntries={[`/videos?genre=${tag}`]}>
        <VideosPage starName="" />
        <Feedback />
      </MemoryRouter>
    );
    expect(container.querySelector('.page-count')).toHaveTextContent('60');
    fireEvent.click(container.querySelector('.video-card .edit-btn'));
    fireEvent.click(screen.getByRole('button', { name: 'Delete genres' }));
    fireEvent.click(screen.getByRole('button', { name: `Delete ${tag}` }));
    const question = screen.getByRole('alertdialog');
    expect(question).toHaveTextContent('It will be removed from 60 videos. The videos themselves will not be deleted.');
    const keeps = question.textContent.includes('1 actor has this genre too and keeps it.');
    fireEvent.click(within(question).getByRole('button', { name: 'Delete' }));
    return { container, keeps };
  };

  it('takes it off every video, and shows all videos if they were filtered by it', () => {
    const { container, keeps } = deleteTag('even');
    expect(keeps).toBe(false);
    // The pop-up is still open; the video in it doesn't have the tag any more.
    expect([...container.querySelectorAll('.tag-editor-tag')].map((chip) => chip.textContent)).toEqual(['odd']);
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(new Set(storedTags())).toEqual(new Set(['odd']));
    expect(storage.getItem(storage.KEYS.TAGS)).toEqual(['odd']);
    expect(container.querySelector('.page-count')).toHaveTextContent('120');
  });

  it('leaves an actor that has it alone, and with it the category', () => {
    const { container, keeps } = deleteTag('odd');
    expect(keeps).toBe(true);
    expect(new Set(storedTags())).toEqual(new Set(['even']));
    expect(storage.getItem(storage.KEYS.STARS)[1].Tags).toEqual(['odd']);
    expect(container.querySelectorAll('.video-card')).toHaveLength(0);
  });
});

it("moves a video off an actor's page to the chosen actor", () => {
  storage.setItem(storage.KEYS.STARS, [
    { Name: 'Test Actor', Image_Link: '', Tags: ['Dancer'] },
    { Name: 'Other Actor', Image_Link: '', Tags: ['Singer'] },
  ]);
  const { container } = render(
    <MemoryRouter>
      <VideosPage starName="Test Actor" starImage="x.jpg" starTags={['Dancer']} />
    </MemoryRouter>
  );
  const shown = () => [...container.querySelectorAll('.video-name')].map((name) => name.textContent);
  expect(shown()[0]).toBe('Video 1');

  fireEvent.click(container.querySelector('.video-card .edit-btn'));
  fireEvent.click(screen.getByRole('button', { name: 'Move' }));
  // Only the other star is offered.
  expect([...container.querySelectorAll('.video-move .dropdown-option')].map((o) => o.textContent)).toEqual(['Other Actor']);
  fireEvent.click(screen.getByText('Other Actor', { selector: '.dropdown-option' }));
  fireEvent.click(screen.getByRole('button', { name: 'Move' }));

  expect(container.querySelector('.modal-dialog')).toBeNull();
  expect(shown()).not.toContain('Video 1');
  const stored = storage.getItem(storage.KEYS.FAVORITES);
  expect(stored['test actor']).toHaveLength(119);
  // It takes its own tags along, and neither star's.
  expect(stored['other actor']).toEqual([expect.objectContaining({ id: 1, name: 'Video 1', tags: ['even'] })]);
});

describe('sorting by time', () => {
  const names = (container) => [...container.querySelectorAll('.video-name')].map((name) => name.textContent);
  const open = (address) =>
    render(
      <MemoryRouter initialEntries={[address]}>
        <VideosPage starName="" />
      </MemoryRouter>
    );

  beforeEach(() => {
    const clip = (id, creation, modification) => ({ id, name: `Clip ${id}`, imageUrl: 'x', url: '', tags: [], creation, modification });
    storage.setItem(storage.KEYS.FAVORITES, {
      'test actor': [
        clip(1, '2026-01-01T10:00', '2026-03-01T10:00'),
        clip(2, '2026-02-01T10:00'), // never edited
        clip(3, '2026-01-15T10:00', '2026-06-01T10:00'),
        clip(4, '2026-04-01T10:00'), // never edited
        clip(5), // from before dates were kept
      ],
    });
  });

  it('puts the latest edit first, counting a video that was never edited from when it was added', () => {
    const { container } = open('/videos?sort=modification');
    expect(names(container)).toEqual(['Clip 3', 'Clip 4', 'Clip 1', 'Clip 2', 'Clip 5']);
  });

  it('can be turned round, and by when the videos were added', () => {
    expect(names(open('/videos?sort=modification&order=old').container)).toEqual([
      'Clip 5', 'Clip 2', 'Clip 1', 'Clip 4', 'Clip 3',
    ]);
  });

  it('sorts by when the videos were added', () => {
    const { container } = open('/videos?sort=creation');
    expect(names(container)).toEqual(['Clip 4', 'Clip 2', 'Clip 3', 'Clip 1', 'Clip 5']);
  });
});

it('opens a video saved without "https://" at its own address, and makes no link of what is not one', () => {
  storage.setItem(storage.KEYS.FAVORITES, {
    'test actor': [
      { id: 1, name: 'Bare', imageUrl: 'x', url: 'www.example.test/watch/1', tags: [] },
      { id: 2, name: 'Script', imageUrl: 'x', url: ['javascript', 'alert(1)'].join(':'), tags: [] },
    ],
  });
  renderPage();

  expect(screen.getByRole('link', { name: 'Bare' })).toHaveAttribute('href', 'https://www.example.test/watch/1');
  expect(screen.queryByRole('link', { name: 'Script' })).toBeNull();
  expect(screen.getByRole('heading', { name: 'Script' })).toBeInTheDocument();
});

/** The star's own page, where the videos are in the order they were added, with the messages shown. */
const renderStarPage = () =>
  render(
    <MemoryRouter>
      <VideosPage starName="Test Actor" />
      <Feedback />
    </MemoryRouter>
  );
const savedVideos = (star = 'test actor') => storage.getItem(storage.KEYS.FAVORITES)[star] || [];
const firstNames = (container, count = 4) =>
  [...container.querySelectorAll('.video-name')].slice(0, count).map((name) => name.textContent);
const confirmDelete = () =>
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

describe('favourites', () => {
  it('are made with the heart beside a name, and can be shown alone', () => {
    const { container } = renderStarPage();
    const firstCard = () => within(container.querySelector('.video-card'));

    fireEvent.click(firstCard().getByRole('button', { name: 'Add to favourites' }));
    expect(savedVideos()[0].isFavorite).toBe(true);
    // Not an edit of the video: its place in "Modified Time" doesn't change.
    expect(savedVideos()[0].modification).toBeUndefined();
    expect(firstCard().getByRole('button', { name: 'Remove from favourites' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Favourites' }));
    expect(firstNames(container)).toEqual(['Video 1']);
    expect(screen.getByRole('button', { name: 'Favourites' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(firstCard().getByRole('button', { name: 'Remove from favourites' }));
    expect(screen.getByText('No favourites yet')).toBeInTheDocument();
    expect('isFavorite' in savedVideos()[0]).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Show all videos' }));
    expect(cardCount(container)).toBe(50);
  });
});

describe('"Surprise me"', () => {
  it('opens one of the listed videos that has a link, another one each time', () => {
    const open = jest.spyOn(window, 'open').mockImplementation(() => null);
    const clip = (id, url) => ({ id, name: `Clip ${id}`, imageUrl: 'x', url, tags: [] });
    storage.setItem(storage.KEYS.FAVORITES, {
      'test actor': [clip(1, 'https://example.test/watch/1'), clip(2, 'example.test/watch/2'), clip(3, '')],
    });
    // On the star's own page, where the videos are in the order they were
    // added. The dice always fall the same way: only "another one each time"
    // tells the two presses apart.
    const dice = jest.spyOn(Math, 'random').mockReturnValue(0);
    const surprise = () => fireEvent.click(screen.getByRole('button', { name: 'Surprise me' }));

    try {
      renderStarPage();
      surprise();
      surprise();
      // Each of the two once, in a new tab; the one without a link never.
      expect(open.mock.calls.map(([url]) => url)).toEqual([
        'https://example.test/watch/1',
        'https://example.test/watch/2',
      ]);
      expect(open.mock.calls[0].slice(1)).toEqual(['_blank', 'noopener,noreferrer']);
      expect(screen.getAllByRole('status').pop()).toHaveTextContent(/^Opening “Clip 2”\.$/);

      // Both have had their turn: they get another.
      surprise();
      expect(open.mock.calls[2][0]).toBe('https://example.test/watch/1');
    } finally {
      dice.mockRestore();
    }
  });
});

it('puts a deleted video back where it was with Undo', () => {
  const { container } = renderStarPage();
  const secondCard = within(container.querySelectorAll('.video-card')[1]);

  fireEvent.click(secondCard.getByRole('button', { name: 'Delete video' }));
  confirmDelete();
  expect(firstNames(container)).toEqual(['Video 1', 'Video 3', 'Video 4', 'Video 5']);
  expect(screen.getByRole('status')).toHaveTextContent('Deleted “Video 2”.');

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(firstNames(container)).toEqual(['Video 1', 'Video 2', 'Video 3', 'Video 4']);
  expect(savedVideos()).toHaveLength(120);
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
});

describe('ticking several videos', () => {
  const tick = (number) => fireEvent.click(screen.getByRole('checkbox', { name: `Select Video ${number}` }));
  const bar = () => within(screen.getByRole('region', { name: 'Selected videos' }));
  const selectedCount = () => bar().getByRole('status').textContent;
  const noBar = () => screen.queryByRole('region', { name: 'Selected videos' }) === null;

  beforeEach(() => {
    storage.setItem(storage.KEYS.STARS, [
      { Name: 'Bea Noor', Image_Link: '' },
      { Name: 'Test Actor', Image_Link: '' },
    ]);
  });

  it('shows how many are ticked, and ticks a card that is clicked anywhere', () => {
    renderStarPage();
    tick(1);
    expect(selectedCount()).toBe('1 video selected');

    // The name would open the video; while some are ticked it ticks this one.
    fireEvent.click(screen.getByRole('link', { name: 'Video 2' }));
    expect(selectedCount()).toBe('2 videos selected');
    expect(screen.getByRole('checkbox', { name: 'Select Video 2' })).toBeChecked();

    // And unticks it again.
    fireEvent.click(screen.getByRole('link', { name: 'Video 2' }));
    expect(selectedCount()).toBe('1 video selected');

    // All of the list, also the ones further down that aren't drawn yet.
    fireEvent.click(bar().getByRole('button', { name: 'Select all 120' }));
    expect(selectedCount()).toBe('120 videos selected');

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(noBar()).toBe(true);
    expect(screen.getByRole('checkbox', { name: 'Select Video 1' })).not.toBeChecked();
  });

  it('unticks them when the list changes', () => {
    renderStarPage();
    tick(1);
    fireEvent.click(screen.getByRole('button', { name: 'Favourites' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show all videos' }));
    expect(noBar()).toBe(true);
  });

  it('makes them favourites together, and takes that away again', () => {
    renderStarPage();
    tick(1);
    tick(3);
    fireEvent.click(bar().getByRole('button', { name: 'Favourite' }));

    expect(savedVideos().filter((video) => video.isFavorite).map((video) => video.id)).toEqual([1, 3]);
    expect(screen.getByRole('status')).toHaveTextContent('2 videos added to your favourites.');
    expect(noBar()).toBe(true);

    tick(1);
    tick(3);
    fireEvent.click(bar().getByRole('button', { name: 'Unfavourite' }));
    expect(savedVideos().some((video) => video.isFavorite)).toBe(false);
  });

  it('gives them genres together', () => {
    renderStarPage();
    tick(1);
    tick(3);
    fireEvent.click(bar().getByRole('button', { name: 'Genres' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add genres to 2 videos' }));

    fireEvent.click(dialog.getByRole('button', { name: 'Add odd' }));
    fireEvent.change(dialog.getByPlaceholderText('New genre'), { target: { value: 'Concert' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Create Genre' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Add 2 genres' }));

    expect(savedVideos()[0].tags).toEqual(['even', 'odd', 'Concert']);
    expect(savedVideos()[2].tags).toEqual(['even', 'odd', 'Concert']);
    expect(savedVideos()[1].tags).toEqual(['odd']);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(noBar()).toBe(true);
    expect(screen.getByText('Added odd, Concert to 2 videos.')).toBeInTheDocument();
  });

  it('moves them to another actor together', () => {
    const { container } = renderStarPage();
    tick(1);
    tick(2);
    fireEvent.click(bar().getByRole('button', { name: 'Move' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Move 2 videos' }));

    // Their own star isn't offered.
    expect(dialog.queryByRole('button', { name: 'Test Actor' })).toBeNull();
    expect(dialog.getByRole('button', { name: 'Move' })).toBeDisabled();
    fireEvent.click(dialog.getByRole('button', { name: 'Bea Noor' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Move' }));

    expect(savedVideos('bea noor').map((video) => video.name)).toEqual(['Video 1', 'Video 2']);
    expect(savedVideos()).toHaveLength(118);
    expect(firstNames(container, 2)).toEqual(['Video 3', 'Video 4']);
    expect(screen.getByRole('status')).toHaveTextContent('Moved 2 videos to Bea Noor.');
  });

  it('deletes them together after asking, and Undo puts them all back', () => {
    const { container } = renderStarPage();
    tick(2);
    tick(4);
    fireEvent.click(bar().getByRole('button', { name: 'Delete' }));
    expect(savedVideos()).toHaveLength(120);
    confirmDelete();

    expect(firstNames(container)).toEqual(['Video 1', 'Video 3', 'Video 5', 'Video 6']);
    expect(savedVideos()).toHaveLength(118);
    expect(noBar()).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(firstNames(container, 5)).toEqual(['Video 1', 'Video 2', 'Video 3', 'Video 4', 'Video 5']);
  });
});
