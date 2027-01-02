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

it('does not bring a deleted category back when a star that had it is saved', async () => {
  storage.setItem(storage.KEYS.STARS, [{ Name: 'Amara', Image_Link: 'a.jpg', Tags: ['Dancer', 'Singer'] }]);
  window.location.hash = '#/category';
  render(<App />);

  fireEvent.click(await screen.findByRole('button', { name: 'Edit category Dancer' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete Category' }));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

  window.location.hash = '#/star/amara';
  fireEvent.click(await screen.findByRole('button', { name: /Edit Star/ }));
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

it('brings a deleted star and their videos back with Undo', () => {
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

  it('saves a star changed from it, for the other pages too', async () => {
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
