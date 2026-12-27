import { render, screen, fireEvent, within } from '@testing-library/react';
import App from './App';
import * as autoSyncService from './services/autoSyncService';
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
