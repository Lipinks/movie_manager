import { useState } from 'react';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import * as storage from '../../utils/storage';
import * as pictureCheck from '../../services/pictureCheckService';
import * as starsService from '../../services/starsService';
import FakeImage, { installFakeImages } from '../../services/testing/fakeImage';
import Feedback from '../common/feedback';
import DiagnosticsPage from './DiagnosticsPage';

// Addresses with "bad" in them fail, ones with "slow" never answer, the rest load.
installFakeImages();

/** The page as App shows it: App holds the roster and saves it. */
const Page = () => {
  const [stars, setStars] = useState(starsService.getStars);
  return <DiagnosticsPage stars={stars} onStarsUpdate={(next) => setStars(starsService.saveStars(next))} />;
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <Page />
      <Feedback />
    </MemoryRouter>
  );

const run = () => fireEvent.click(screen.getByRole('button', { name: 'Run diagnostics' }));
const status = () => screen.getByRole('status').textContent;
const group = (name) => screen.queryByRole('region', { name });
const rowsOf = (name) =>
  within(group(name))
    .getAllByRole('listitem')
    .map((row) => row.textContent.replace(/Edit$/, ''));
const videosStored = () => storage.getItem(storage.KEYS.FAVORITES);

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  storage.setItem(storage.KEYS.STARS, [
    { Name: 'Amara Dawn', Image_Link: 'https://pics.test/amara.jpg', Tags: ['Dancer'] },
    { Name: 'Bea Noor', Image_Link: 'https://pics.test/bad-bea.jpg' },
    { Name: 'Cara Stone', Image_Link: '' },
  ]);
  storage.setItem(storage.KEYS.FAVORITES, {
    'amara dawn': [
      { id: 1, name: 'Dawn Walk', imageUrl: 'https://pics.test/1.jpg', url: 'https://example.test/1', tags: ['Drama'] },
      { id: 2, name: 'Night Walk', imageUrl: 'https://pics.test/bad-2.jpg', url: 'https://example.test/2', tags: [] },
    ],
    'bea noor': [{ id: 1, name: 'Solo', imageUrl: 'https://pics.test/bad-solo.jpg', url: '', tags: [] }],
  });
  storage.setItem(storage.KEYS.TAGS, ['Drama']);
});

afterEach(() => {
  act(() => pictureCheck.reset());
  localStorage.clear();
});

it('tries no picture until Run diagnostics is pressed', async () => {
  renderPage();
  await act(() => new Promise((resolve) => setTimeout(resolve, 5)));

  expect(screen.getByText('Nothing has been checked yet')).toBeInTheDocument();
  expect(FakeImage.tried).toEqual([]);
  expect(group('Actors')).toBeNull();
  expect(group('Videos')).toBeNull();
});

it('lists the actors and the videos whose picture does not load', async () => {
  renderPage();
  run();
  await waitFor(() => expect(status()).toMatch(/^Tried 5 pictures\./));

  expect(status()).toBe('Tried 5 pictures. 2 actors and 2 videos are without a picture.');
  expect(rowsOf('Actors')).toEqual(['Bea Noorhttps://pics.test/bad-bea.jpg', 'Cara StoneNo image link']);
  expect(rowsOf('Videos')).toEqual([
    'Night WalkAmara Dawnhttps://pics.test/bad-2.jpg',
    'SoloBea Noorhttps://pics.test/bad-solo.jpg',
  ]);
  // The count beside the title is of what was found.
  expect(screen.getByRole('heading', { name: 'Diagnostics' }).nextSibling).toHaveTextContent('4');
});

it('leads from a row to the actor and to the picture that failed', async () => {
  renderPage();
  run();
  const videos = within(await screen.findByRole('region', { name: 'Videos' }));

  expect(videos.getByRole('link', { name: 'Amara Dawn' })).toHaveAttribute('href', '/actor/Amara%20Dawn');
  expect(videos.getByRole('link', { name: 'https://pics.test/bad-2.jpg' })).toHaveAttribute('target', '_blank');
});

it('shows a link that is no web address as text, not as a link', async () => {
  // Put together here, as the lint rule against script addresses reads this file too.
  const script = ['javascript', 'bad()'].join(':');
  storage.setItem(storage.KEYS.STARS, [{ Name: 'Amara Dawn', Image_Link: script }]);
  renderPage();
  run();
  const stars = within(await screen.findByRole('region', { name: 'Actors' }));

  expect(stars.getByText(script)).toBeInTheDocument();
  expect(stars.queryByRole('link')).toBeNull();
});

it('shows how far it is, and stops when told to', async () => {
  storage.setItem(storage.KEYS.FAVORITES, {
    'amara dawn': Array.from({ length: 8 }, (_, i) => ({ id: i, name: `Clip ${i}`, imageUrl: `https://pics.test/slow-${i}.jpg` })),
  });
  renderPage();
  run();

  // The two stars' pictures answer; the videos' never do.
  await waitFor(() => expect(status()).toBe('Tried 2 of 10 pictures…'));
  expect(screen.getByRole('progressbar', { name: 'Pictures tried' })).toHaveAttribute('aria-valuenow', '2');
  expect(screen.queryByRole('button', { name: 'Run diagnostics' })).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Stop' }));

  expect(status()).toBe('Stopped after 2 of 10 pictures. 2 actors and 0 videos are without a picture.');
  expect(screen.queryByRole('progressbar')).toBeNull();
  expect(screen.getByRole('button', { name: 'Run diagnostics' })).toBeInTheDocument();
  expect(FakeImage.open).toBe(0);
});

describe('giving another picture from the list', () => {
  const openRow = async (name) => {
    renderPage();
    run();
    fireEvent.click(await screen.findByRole('button', { name: `Edit ${name}` }));
    return within(screen.getByRole('dialog'));
  };

  it('saves a video with its new picture, and takes it off the list', async () => {
    const dialog = await openRow('Night Walk');
    expect(dialog.getByRole('heading', { name: 'Edit Video' })).toBeInTheDocument();
    expect(dialog.getByLabelText('Image link')).toHaveValue('https://pics.test/bad-2.jpg');

    fireEvent.change(dialog.getByLabelText('Image link'), { target: { value: 'https://pics.test/new.jpg' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(rowsOf('Videos')).toEqual(['SoloBea Noorhttps://pics.test/bad-solo.jpg']));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(videosStored()['amara dawn'][1]).toMatchObject({
      id: 2,
      name: 'Night Walk',
      imageUrl: 'https://pics.test/new.jpg',
      url: 'https://example.test/2',
    });
    expect(videosStored()['amara dawn'][0]).toMatchObject({ id: 1, imageUrl: 'https://pics.test/1.jpg' });
    await waitFor(() => expect(status()).toBe('Tried 6 pictures. 2 actors and 1 video are without a picture.'));
  });

  it('keeps a video on the list when its new picture fails too', async () => {
    const dialog = await openRow('Night Walk');

    fireEvent.change(dialog.getByLabelText('Image link'), { target: { value: 'https://pics.test/bad-new.jpg' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() =>
      expect(rowsOf('Videos')).toEqual([
        'Night WalkAmara Dawnhttps://pics.test/bad-new.jpg',
        'SoloBea Noorhttps://pics.test/bad-solo.jpg',
      ])
    );
  });

  it('saves an actor with its new picture, and takes it off the list', async () => {
    const dialog = await openRow('Bea Noor');
    expect(dialog.getByRole('heading', { name: 'Edit Actor' })).toBeInTheDocument();

    fireEvent.change(dialog.getByLabelText('Image link'), { target: { value: 'https://pics.test/bea.jpg' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(rowsOf('Actors')).toEqual(['Cara StoneNo image link']));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(starsService.getStars().map((star) => star.Image_Link)).toEqual([
      'https://pics.test/amara.jpg',
      'https://pics.test/bea.jpg',
      '',
    ]);
    // The other stars are as they were.
    expect(starsService.getStars()[0]).toEqual({ Name: 'Amara Dawn', Image_Link: 'https://pics.test/amara.jpg', Tags: ['Dancer'] });
  });

  it('gives an actor without a link its first picture', async () => {
    const dialog = await openRow('Cara Stone');

    fireEvent.change(dialog.getByLabelText('Image link'), { target: { value: 'https://pics.test/cara.jpg' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(rowsOf('Actors')).toEqual(['Bea Noorhttps://pics.test/bad-bea.jpg']));
  });

  it('takes a genre the actor was given off their videos, as the actor page does', async () => {
    const dialog = await openRow('Bea Noor');
    act(() =>
      storage.setItem(storage.KEYS.FAVORITES, {
        ...videosStored(),
        'bea noor': [{ id: 1, name: 'Solo', imageUrl: 'https://pics.test/bad-solo.jpg', url: '', tags: ['Dancer'] }],
      })
    );

    fireEvent.click(dialog.getByRole('button', { name: 'Add Dancer' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Save Changes' }));

    expect(starsService.getStars()[1].Tags).toEqual(['Dancer']);
    expect(videosStored()['bea noor'][0].tags).toEqual([]);
  });

  it('leaves everything as it was when the pop-up is cancelled', async () => {
    const before = JSON.stringify([storage.getItem(storage.KEYS.STARS), videosStored()]);
    const dialog = await openRow('Night Walk');

    fireEvent.change(dialog.getByLabelText('Image link'), { target: { value: 'https://pics.test/new.jpg' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(JSON.stringify([storage.getItem(storage.KEYS.STARS), videosStored()])).toBe(before);
    expect(rowsOf('Videos')).toHaveLength(2);
  });
});

it('says so when every picture loads', async () => {
  storage.setItem(storage.KEYS.STARS, [{ Name: 'Amara Dawn', Image_Link: 'https://pics.test/amara.jpg' }]);
  storage.setItem(storage.KEYS.FAVORITES, {
    'amara dawn': [{ id: 1, name: 'Dawn Walk', imageUrl: 'https://pics.test/1.jpg' }],
  });
  renderPage();
  run();

  expect(await screen.findByText('Every picture loads')).toBeInTheDocument();
  expect(status()).toBe('Tried 2 pictures. 0 actors and 0 videos are without a picture.');
  expect(group('Actors')).toBeNull();
  expect(group('Videos')).toBeNull();
});

it('doubts the connection when every picture fails', async () => {
  storage.setItem(storage.KEYS.STARS, []);
  storage.setItem(storage.KEYS.FAVORITES, {
    'amara dawn': Array.from({ length: 5 }, (_, i) => ({ id: i, name: `Clip ${i}`, imageUrl: `https://pics.test/bad-${i}.jpg` })),
  });
  renderPage();
  run();

  await waitFor(() => expect(status()).toMatch(/Every picture failed, so the trouble may be the internet connection\.$/));
});

it('does not doubt the connection over a few pictures', async () => {
  storage.setItem(storage.KEYS.STARS, []);
  storage.setItem(storage.KEYS.FAVORITES, {
    'amara dawn': Array.from({ length: 4 }, (_, i) => ({ id: i, name: `Clip ${i}`, imageUrl: `https://pics.test/bad-${i}.jpg` })),
  });
  renderPage();
  run();

  await waitFor(() => expect(status()).toBe('Tried 4 pictures. 0 actors and 4 videos are without a picture.'));
});

it('says that there is no connection, and tries nothing', () => {
  const onLine = jest.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
  try {
    renderPage();
    run();

    expect(screen.getByText('There is no internet connection, so no picture can be tried now.')).toBeInTheDocument();
    expect(screen.getByText('Nothing has been checked yet')).toBeInTheDocument();
    expect(FakeImage.tried).toEqual([]);
  } finally {
    onLine.mockRestore();
  }
});

it('keeps what was found while another page is open', async () => {
  const { unmount } = renderPage();
  run();
  await screen.findByRole('region', { name: 'Videos' });
  unmount();
  FakeImage.reset();

  renderPage();

  expect(rowsOf('Videos')).toHaveLength(2);
  expect(FakeImage.tried).toEqual([]);
});
