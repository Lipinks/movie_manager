import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import * as storage from '../../utils/storage';
import * as instagramAuth from '../../services/instagramAuth';
import Feedback from '../common/feedback';
import InstagramPage from './instagram';

const { INSTAGRAM, INSTAGRAM_LOGIN, INSTAGRAM_POSTS } = storage.KEYS;
const NOW = Date.parse('2026-12-27T12:00:00Z');
const APP_ID = '1234567890123456';

const latestPost = (name, fields) => ({
  business_discovery: {
    media: {
      data: [
        {
          media_type: 'IMAGE',
          media_url: `https://pictures.test/${name}.jpg`,
          permalink: `https://www.instagram.com/p/${name}/`,
          timestamp: '2026-12-24T12:00:00+0000',
          ...fields,
        },
      ],
    },
  },
});
const errorWith = (code) => ({ error: { code, message: 'What went wrong' } });

/** Meta's answers: a function of the username, or of the address for other questions. */
let answer;
/** The usernames looked up. */
let asked;

const card = (username) => screen.getByRole('link', { name: `@${username}` }).closest('.media-card');
const postLink = (username) => within(card(username)).getByRole('link', { name: `Latest post of @${username}, 3 days ago` });
const press = (name) => fireEvent.click(screen.getByRole('button', { name }));
/** Every lookup is done: the refresh button can be used again. */
const loaded = () => waitFor(() => expect(screen.getByRole('button', { name: 'Look for new posts' })).toBeEnabled());
const add = (value) => {
  fireEvent.change(screen.getByRole('textbox', { name: 'Instagram username or profile link' }), { target: { value } });
  press('Add account');
};

const openPage = () =>
  render(
    <MemoryRouter>
      <InstagramPage />
      <Feedback />
    </MemoryRouter>
  );

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  storage.setItem(INSTAGRAM, { accounts: ['nasa', 'esa'], appId: APP_ID });
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
  jest.spyOn(instagramAuth, 'startLogin').mockImplementation(() => {});

  asked = [];
  answer = (username) => latestPost(username);
  global.fetch = jest.fn(async (address) => {
    const username = new URL(address).searchParams.get('fields').match(/username\((.*?)\)/)?.[1];
    if (username) asked.push(username);
    return { json: async () => answer(username, address) };
  });
});

afterEach(() => jest.restoreAllMocks());

describe('logged out', () => {
  it('shows the accounts, and offers the login', () => {
    openPage();
    expect(card('nasa')).toHaveTextContent('n@nasa');
    expect(screen.getByRole('link', { name: '@nasa' })).toHaveAttribute('href', 'https://www.instagram.com/nasa/');
    expect(global.fetch).not.toHaveBeenCalled();

    press('Log in to Instagram');
    expect(instagramAuth.startLogin).toHaveBeenCalledWith(APP_ID, { portfolio: false });
  });

  it('goes through the set-up first when there is no App ID', () => {
    storage.setItem(INSTAGRAM, { accounts: ['nasa'] });
    openPage();
    press('Log in to Instagram');

    const dialog = within(screen.getByRole('dialog', { name: 'Set up the Instagram login' }));
    expect(dialog.getByText('http://localhost/')).toBeInTheDocument();

    fireEvent.click(dialog.getByRole('button', { name: 'Save and log in' }));
    expect(dialog.getByRole('alert')).toHaveTextContent('Paste the App ID first.');
    expect(instagramAuth.startLogin).not.toHaveBeenCalled();

    fireEvent.change(dialog.getByRole('textbox', { name: 'App ID' }), { target: { value: APP_ID } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save and log in' }));
    expect(instagramAuth.startLogin).toHaveBeenCalledWith(APP_ID);
    expect(storage.getItem(INSTAGRAM)).toEqual({ accounts: ['nasa'], appId: APP_ID });
  });

  it('lets a wrong App ID be changed', () => {
    openPage();
    press('Set-up');
    expect(screen.getByRole('textbox', { name: 'App ID' })).toHaveValue(APP_ID);
  });
});

describe('logged in', () => {
  beforeEach(() => storage.setItem(INSTAGRAM_LOGIN, { token: 'token', userId: '77', username: 'mine' }));

  it('shows each account’s latest post, which the card opens', async () => {
    openPage();
    await loaded();

    expect(postLink('nasa')).toHaveAttribute('href', 'https://www.instagram.com/p/nasa/');
    expect(postLink('nasa')).toHaveClass('card-link'); // it covers the card
    expect(card('nasa').querySelector('img')).toHaveAttribute('src', 'https://pictures.test/nasa.jpg');
    expect(screen.getByRole('link', { name: '@nasa' })).toHaveAttribute('href', 'https://www.instagram.com/nasa/');
    expect(screen.queryByRole('button', { name: 'Log in to Instagram' })).toBeNull();
  });

  it('marks videos, and says why there is no post', async () => {
    storage.setItem(INSTAGRAM, { accounts: ['film', 'private', 'new'], appId: APP_ID });
    answer = (username) =>
      ({
        film: latestPost('film', { media_type: 'VIDEO', thumbnail_url: 'https://pictures.test/still.jpg' }),
        private: errorWith(110),
        new: { business_discovery: {} },
      }[username]);
    openPage();

    await loaded();
    expect(within(card('film')).getByRole('img', { name: 'Video' })).toBeInTheDocument();
    expect(card('private')).toHaveTextContent('Personal account or wrong name');
    expect(card('new')).toHaveTextContent('No posts yet');
    expect(within(card('new')).getByRole('link')).toHaveClass('card-link');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('looks up only the account that was added', async () => {
    openPage();
    await loaded();
    add('https://www.instagram.com/jaxa_en/');
    await loaded();
    expect(postLink('jaxa_en')).toBeInTheDocument();

    expect(asked).toEqual(['nasa', 'esa', 'jaxa_en']);
    expect(storage.getItem(INSTAGRAM).accounts).toEqual(['nasa', 'esa', 'jaxa_en']);
    expect(screen.getByRole('textbox')).toHaveValue('');
  });

  it('says why an account was refused, until it is changed', async () => {
    openPage();
    add('@NASA');
    expect(screen.getByRole('alert')).toHaveTextContent('@nasa is already in your list.');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'nasa2' } });
    expect(screen.queryByRole('alert')).toBeNull();
    await loaded();
  });

  it('removes an account after asking', async () => {
    openPage();
    await loaded();
    press('Remove @nasa');
    expect(storage.getItem(INSTAGRAM).accounts).toHaveLength(2);
    press('Remove');
    expect(screen.queryByRole('link', { name: '@nasa' })).toBeNull();
    expect(storage.getItem(INSTAGRAM).accounts).toEqual(['esa']);
    await loaded();
  });

  it('asks for all posts again on refresh', async () => {
    openPage();
    await loaded();
    Date.now.mockReturnValue(NOW + 1000);
    answer = (username) => latestPost(`${username}-newer`);
    press('Look for new posts');

    await loaded();
    expect(postLink('esa')).toHaveAttribute('href', 'https://www.instagram.com/p/esa-newer/');
    expect(asked).toEqual(['nasa', 'esa', 'nasa', 'esa']);
  });

  it('logs out after asking, and takes the posts away', async () => {
    openPage();
    await loaded();
    press('@mine');
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Log out' }));

    expect(storage.getItem(INSTAGRAM_LOGIN)).toBeNull();
    expect(storage.getItem(INSTAGRAM_POSTS)).toBeNull();
    expect(card('nasa').querySelector('img')).toBeNull();
    expect(screen.getByRole('button', { name: 'Log in to Instagram' })).toBeInTheDocument();
  });

  it('keeps the posts when the login has ended, and asks to log in again', async () => {
    storage.setItem(INSTAGRAM_POSTS, {
      nasa: { checkedAt: 1, post: { image: null, url: 'https://www.instagram.com/p/old/', postedAt: NOW - 3 * 86400000 } },
    });
    answer = () => errorWith(190);
    openPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Your Instagram login has ended.');
    expect(storage.getItem(INSTAGRAM_LOGIN)).toBeNull();
    expect(postLink('nasa')).toHaveAttribute('href', 'https://www.instagram.com/p/old/');
    press('Log in again');
    expect(instagramAuth.startLogin).toHaveBeenCalledWith(APP_ID, { portfolio: false });
  });

  it('tries again after running out of requests, and forgets that problem on logging out', async () => {
    answer = () => errorWith(4);
    openPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('only so many requests an hour');

    answer = (username) => latestPost(username);
    press('Try again');
    await loaded();
    expect(postLink('esa')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();

    answer = () => errorWith(4);
    Date.now.mockReturnValue(NOW + 1000);
    press('Look for new posts');
    await screen.findByRole('alert');
    press('@mine');
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Log out' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['no Instagram account came with the login', { data: [] }, 'came without an Instagram account'],
    ['reading was not allowed', errorWith(200), 'doesn’t allow reading posts'],
  ])('asks for more permissions the next time when %s', async (_, response, message) => {
    storage.setItem(INSTAGRAM_LOGIN, { token: 'token' });
    answer = () => response;
    openPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    press('Log in again');
    expect(instagramAuth.startLogin).toHaveBeenCalledWith(APP_ID, { portfolio: true });
  });
});

it('starts with an explanation when there are no accounts', () => {
  storage.removeItem(INSTAGRAM);
  openPage();
  expect(screen.getByText('No accounts yet')).toBeInTheDocument();
});
