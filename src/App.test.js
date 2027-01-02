import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import App from './App';
import * as autoSyncService from './services/autoSyncService';
import * as pictureCheck from './services/pictureCheckService';
import FakeImage, { installFakeImages } from './services/testing/fakeImage';
import * as storage from './utils/storage';

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  storage.setRaw(storage.KEYS.ACCESS_TOKEN, 'a token'); // signed in
  jest.spyOn(autoSyncService, 'start').mockImplementation(() => {});
});

afterEach(() => {
  window.location.hash = '';
});

it('does not bring a deleted category back when an actor that had it is saved', async () => {
  storage.setItem(storage.KEYS.STARS, [{ Name: 'Amara', Image_Link: 'a.jpg', Tags: ['Dancer', 'Singer'] }]);
  window.location.hash = '#/category';
  render(<App />);

  fireEvent.click(await screen.findByRole('button', { name: 'Edit category Dancer' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete Category' }));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

  window.location.hash = '#/actor/amara';
  fireEvent.click(await screen.findByRole('button', { name: /Edit Actor/ }));
  fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));

  expect(storage.getItem(storage.KEYS.STARS)).toEqual([expect.objectContaining({ Name: 'Amara', Tags: ['Singer'] })]);
});

describe('the Instagram login', () => {
  const { INSTAGRAM_LOGIN, INSTAGRAM_LOGIN_STATE } = storage.KEYS;

  beforeEach(() => {
    global.fetch = jest.fn(() => new Promise(() => {}));
    storage.setRaw(INSTAGRAM_LOGIN_STATE, 'abc');
  });

  it('comes back to the Instagram page, with nothing left in the address', async () => {
    window.location.hash = '#access_token=short&long_lived_token=long&state=abc';
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Instagram' })).toBeInTheDocument();
    expect(storage.getItem(INSTAGRAM_LOGIN)).toEqual({ token: 'long' });
    expect(window.location.hash).toBe('#/instagram');
  });

  it('says what went wrong', async () => {
    window.location.hash = '#error=access_denied&state=abc';
    render(<App />);
    expect(await screen.findByText('The Instagram login was cancelled.')).toBeInTheDocument();
  });

  it('ends when signing out of the site', async () => {
    storage.setItem(INSTAGRAM_LOGIN, { token: 'long' });
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Sync and sign out/ }));
    fireEvent.click(screen.getByRole('button', { name: /Sign out/ }));
    await screen.findByRole('button', { name: /Sign in/ });
    expect(storage.getItem(INSTAGRAM_LOGIN)).toBeNull();
  });
});

describe('signing out', () => {
  const { STARS, DRIVE_VERSIONS, SYNC_PENDING } = storage.KEYS;
  const amara = { Name: 'Amara', Image_Link: 'a.jpg' };

  const signOut = () => {
    fireEvent.click(screen.getByRole('button', { name: /Sync and sign out/ }));
    fireEvent.click(screen.getByRole('button', { name: /Sign out/ }));
  };

  beforeEach(() => {
    storage.setItem(STARS, [amara]);
    storage.setItem(DRIVE_VERSIONS, {}); // this browser has synced before
    sessionStorage.setItem('galleryFolderId', 'root');
  });

  it('takes the data out of the browser when it is all on Drive', async () => {
    render(<App />);
    signOut();

    await screen.findByRole('button', { name: /Sign in/ });
    await waitFor(() => expect(storage.getItem(STARS)).toBeNull());
    expect(storage.getItem(DRIVE_VERSIONS)).toBeNull();
    expect(sessionStorage.getItem('galleryFolderId')).toBeNull();
  });

  it('asks first, and keeps the data, while a change is not on Drive', async () => {
    storage.setRaw(SYNC_PENDING, JSON.stringify([STARS]));
    render(<App />);
    signOut();

    const question = await screen.findByRole('alertdialog');
    expect(question).toHaveTextContent('Sign out anyway?');
    fireEvent.click(within(question).getByRole('button', { name: 'Sign out' }));

    await screen.findByRole('button', { name: /Sign in/ });
    expect(storage.getItem(STARS)).toEqual([amara]);
    expect(storage.getItem(DRIVE_VERSIONS)).toEqual({});
  });
});

it('brings a deleted actor and their videos back with Undo', () => {
  const { STARS, FAVORITES } = storage.KEYS;
  storage.setItem(STARS, [
    { Name: 'Amara', Image_Link: 'a.jpg' },
    { Name: 'Bela', Image_Link: 'b.jpg' },
  ]);
  storage.setItem(FAVORITES, { amara: [{ id: 1, name: 'Night Walk', imageUrl: '1.jpg', url: '', tags: [] }] });
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Delete Amara' }));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
  expect(storage.getItem(STARS).map((star) => star.Name)).toEqual(['Bela']);
  expect(storage.getItem(FAVORITES)).toEqual({});
  expect(screen.getByRole('status')).toHaveTextContent('Deleted Amara and their 1 video.');

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(storage.getItem(STARS).map((star) => star.Name)).toEqual(['Amara', 'Bela']);
  expect(storage.getItem(FAVORITES).amara.map((video) => video.name)).toEqual(['Night Walk']);
  expect(screen.getByRole('link', { name: 'Amara' })).toBeInTheDocument();
});

it('has a Stats page, reached from the header', async () => {
  storage.setItem(storage.KEYS.STARS, [{ Name: 'Amara', Image_Link: 'a.jpg' }]);
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: 'Stats' }));

  expect(await screen.findByRole('heading', { name: 'Stats' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Stats' })).toHaveAttribute('aria-current', 'page');
});

describe('the Diagnostics page', () => {
  // A picture whose address has "bad" in it fails; the rest load.
  installFakeImages();

  beforeEach(() => {
    storage.setItem(storage.KEYS.STARS, [
      { Name: 'Amara', Image_Link: 'https://pics.test/bad-amara.jpg' },
      { Name: 'Bea', Image_Link: 'https://pics.test/bea.jpg' },
    ]);
  });

  const runFromMenu = () => {
    fireEvent.click(screen.getByRole('button', { name: /Sync and sign out/ }));
    fireEvent.click(screen.getByRole('button', { name: /Run diagnostics/ }));
  };

  it('tries no picture just by opening the site', async () => {
    render(<App />);
    await screen.findByRole('link', { name: /Amara/ });

    expect(FakeImage.tried).toEqual([]);
  });

  it('is reached from the menu, which starts the run', async () => {
    render(<App />);
    runFromMenu();

    expect(await screen.findByRole('heading', { name: 'Diagnostics' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Edit Amara' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Bea' })).toBeNull();
  });

  it('saves an actor changed from it, for the other pages too', async () => {
    render(<App />);
    runFromMenu();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Amara' }));
    fireEvent.change(screen.getByLabelText('Image link'), { target: { value: 'https://pics.test/amara.jpg' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(await screen.findByText('Every picture loads')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Home' }));
    const card = (await screen.findByRole('link', { name: /Amara/ })).closest('.media-card');
    expect(card.querySelector('img')).toHaveAttribute('src', 'https://pics.test/amara.jpg');
  });

  it('forgets what it found when signing out', async () => {
    render(<App />);
    runFromMenu();
    await screen.findByRole('button', { name: 'Edit Amara' });

    fireEvent.click(screen.getByRole('button', { name: /Sync and sign out/ }));
    fireEvent.click(screen.getByRole('button', { name: /Sign out/ }));
    await screen.findByRole('button', { name: /Sign in/ });

    expect(pictureCheck.getState().status).toBe('idle');
  });

  afterEach(() => act(() => pictureCheck.reset()));
});

it('greets with the site\'s name before signing in', () => {
  storage.removeItem(storage.KEYS.ACCESS_TOKEN);
  render(<App />);

  expect(screen.getByRole('heading', { name: 'Welcome to Movie Manager' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Sign in with Google/ })).toBeInTheDocument();
});

describe('after stars became actors and tags became genres', () => {
  beforeEach(() => {
    storage.setItem(storage.KEYS.STARS, [
      { Name: 'Amara', Image_Link: 'a.jpg', Tags: ['Dancer'] },
      { Name: 'Bea', Image_Link: 'b.jpg' },
    ]);
    storage.setItem(storage.KEYS.FAVORITES, {
      amara: [
        { id: 1, name: 'Dawn Walk', imageUrl: '1.jpg', url: 'https://example.test/1', tags: ['Drama'] },
        { id: 2, name: 'Night Walk', imageUrl: '2.jpg', url: 'https://example.test/2', tags: [] },
      ],
      bea: [{ id: 1, name: 'Duet', imageUrl: '3.jpg', url: 'https://example.test/3', tags: ['Drama'] }],
    });
    storage.setItem(storage.KEYS.TAGS, ['Drama', 'Travel']);
  });

  it('opens an actor\'s page from a link saved under its old address', async () => {
    window.location.hash = '#/star/amara';
    render(<App />);

    expect(await screen.findByRole('button', { name: /Edit Actor/ })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/actor/amara');
  });

  it('reads a filter saved under its old name, and writes it under the new one', async () => {
    window.location.hash = '#/videos?tag=Drama&star=bea';
    render(<App />);

    // Only Bea's video with Drama, not Amara's.
    expect(await screen.findByText('Duet')).toBeInTheDocument();
    expect(screen.queryByText('Dawn Walk')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show every actor' }));

    expect(await screen.findByText('Dawn Walk')).toBeInTheDocument();
    expect(window.location.hash).toBe('#/videos?genre=Drama');
  });

  it.each(['#/', '#/videos', '#/actor/amara', '#/category', '#/stats', '#/diagnostics', '#/updates', '#/youtube'])(
    'shows neither old word on %s',
    async (hash) => {
      window.location.hash = hash;
      const { container } = render(<App />);
      await screen.findByRole('heading', { level: 1 });

      // What is read and what is announced: text, names, tooltips and hints in
      // fields. Each piece on its own: run together, "Actors" and the "8" after
      // it would be one word, and a "Stars8" would slip through.
      const pieces = [];
      const texts = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) pieces.push(texts.currentNode.nodeValue);
      container.querySelectorAll('*').forEach((el) =>
        ['aria-label', 'title', 'placeholder', 'data-tooltip', 'alt'].forEach((name) => pieces.push(el.getAttribute(name) || ''))
      );
      const shown = pieces.join(' | ');

      expect(shown).not.toMatch(/\b(stars?|tags?)\b/i);
      // The page is really there: the header and its own title.
      expect(shown).toContain('Movie Manager');
    }
  );
});

describe('the check-in reminder', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const fiveMinutes = () => act(() => jest.advanceTimersByTime(5 * 60 * 1000));

  it('asks after five minutes on the site, signed in and not checked in', () => {
    storage.setItem(storage.KEYS.STARS, [{ Name: 'Amara', Image_Link: 'a.jpg' }]);
    render(<App />);
    expect(screen.queryByRole('alertdialog')).toBeNull();

    fiveMinutes();
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Check in?' })).getByRole('button', { name: 'Check in' }));

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(storage.getItem(storage.KEYS.CHECKINS).open).toEqual(expect.any(Number));
    expect(screen.getByRole('button', { name: /^Check out/ })).toBeInTheDocument();
  });

  it('asks nobody who is not signed in', () => {
    storage.removeItem(storage.KEYS.ACCESS_TOKEN);
    render(<App />);

    fiveMinutes();

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('button', { name: /Sign in with Google/ })).toBeInTheDocument();
  });
});

it('asks about a forgotten check-out when the site is opened again long after', async () => {
  const [began, lastOpen] = [Date.now() - 3 * 60 * 60 * 1000, Date.now() - 2 * 60 * 60 * 1000];
  storage.setItem(storage.KEYS.STARS, [{ Name: 'Amara', Image_Link: 'a.jpg' }]);
  storage.setItem(storage.KEYS.CHECKINS, { open: began, sessions: [] });
  storage.setRaw(storage.KEYS.CHECKIN_SEEN, String(lastOpen));
  render(<App />);

  const question = within(await screen.findByRole('alertdialog', { name: 'Still checked in?' }));
  fireEvent.click(question.getByRole('button', { name: /^Check out at / }));

  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(storage.getItem(storage.KEYS.CHECKINS)).toEqual({
    open: null,
    sessions: [expect.objectContaining({ start: began, end: lastOpen })],
  });
  expect(screen.getByText('Checked out after 1 h.')).toBeInTheDocument();
});
