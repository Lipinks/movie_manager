import * as storage from '../utils/storage';
import * as instagramPosts from './instagramPosts';

const { INSTAGRAM_LOGIN, INSTAGRAM_POSTS } = storage.KEYS;
const NOW = Date.parse('2026-12-27T12:00:00Z');
const HOUR = 60 * 60 * 1000;

const media = (fields) => ({
  media_type: 'IMAGE',
  media_url: 'https://pictures.test/post.jpg',
  permalink: 'https://www.instagram.com/p/post/',
  timestamp: '2026-12-24T12:00:00+0000',
  ...fields,
});
const accountWith = (...posts) => ({ business_discovery: { media: { data: posts } } });
const errorWith = (code, message = 'What went wrong') => ({ error: { code, message } });

/** Answers per username; "me/accounts" for the login's own Pages. */
let answers;
let asked;
const signal = () => new AbortController().signal;

const update = (usernames, options) => instagramPosts.update(usernames, { signal: signal(), ...options });
const entryOf = (username) => instagramPosts.getPosts()[username];

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  storage.setItem(INSTAGRAM_LOGIN, { token: 'token', userId: '77', username: 'me' });
  jest.spyOn(Date, 'now').mockReturnValue(NOW);

  answers = {};
  asked = [];
  global.fetch = jest.fn(async (address) => {
    const { pathname, searchParams } = new URL(address);
    const path = pathname.replace('/v27.0/', '');
    const username = searchParams.get('fields').match(/username\((.*?)\)/)?.[1];
    asked.push(username || path);
    return { json: async () => answers[username || path] ?? accountWith(media()) };
  });
});

afterEach(() => jest.restoreAllMocks());

it('looks up the latest post of each account', async () => {
  answers.nasa = accountWith(media({ caption: 'Liftoff' }));
  answers.empty = { business_discovery: { id: '5' } };
  await update(['nasa', 'empty']);

  expect(entryOf('nasa')).toEqual({
    checkedAt: NOW,
    post: {
      image: 'https://pictures.test/post.jpg',
      url: 'https://www.instagram.com/p/post/',
      postedAt: Date.parse('2026-12-24T12:00:00Z'),
      caption: 'Liftoff',
      isVideo: false,
    },
  });
  expect(entryOf('empty')).toEqual({ checkedAt: NOW, post: null });

  const [address] = global.fetch.mock.calls[0];
  expect(address).toContain('https://graph.facebook.com/v27.0/77?');
  expect(new URL(address).searchParams.get('access_token')).toBe('token');
});

it('is not fooled by an older post pinned to the top', async () => {
  answers.nasa = accountWith(
    media({ permalink: 'pinned', timestamp: '2024-01-01T00:00:00+0000' }),
    media({ permalink: 'latest', timestamp: '2026-12-26T00:00:00+0000' }),
    media({ permalink: 'before', timestamp: '2026-12-25T00:00:00+0000' })
  );
  await update(['nasa']);
  expect(entryOf('nasa').post.url).toBe('latest');
});

it('picks something that can be shown as a picture', async () => {
  const video = { media_type: 'VIDEO', media_url: 'clip.mp4', thumbnail_url: 'clip.jpg' };
  answers.video = accountWith(media(video));
  answers.album = accountWith(
    media({ media_type: 'CAROUSEL_ALBUM', media_url: 'album.jpg', children: { data: [video, media()] } })
  );
  answers.bare = accountWith(media({ media_type: 'CAROUSEL_ALBUM', media_url: 'album.jpg' }));
  answers.hidden = accountWith(media({ media_type: 'VIDEO', media_url: 'clip.mp4' }));
  await update(['video', 'album', 'bare', 'hidden']);

  const picture = (username) => [entryOf(username).post.image, entryOf(username).post.isVideo];
  expect(picture('video')).toEqual(['clip.jpg', true]);
  expect(picture('album')).toEqual(['clip.jpg', false]);
  expect(picture('bare')).toEqual(['album.jpg', false]);
  expect(picture('hidden')).toEqual([null, true]);
});

it('asks again after an hour, or when told to', async () => {
  await update(['nasa']);
  Date.now.mockReturnValue(NOW + HOUR);
  await update(['nasa', 'esa']);
  expect(asked).toEqual(['nasa', 'esa']);

  Date.now.mockReturnValue(NOW + HOUR + 1);
  await update(['nasa', 'esa']);
  expect(asked).toEqual(['nasa', 'esa', 'nasa']);

  await update(['nasa', 'esa'], { since: NOW + HOUR + 1 });
  expect(asked).toEqual(['nasa', 'esa', 'nasa', 'esa']);
});

it('remembers that an account can’t be shown', async () => {
  answers.private = errorWith(110, 'Invalid user id');
  await update(['private', 'nasa']);
  expect(entryOf('private')).toEqual({ checkedAt: NOW, hidden: true });
  expect(entryOf('nasa').post).not.toBeNull();
});

describe('whose login it is', () => {
  const pages = (...accounts) => ({ data: accounts.map((account) => ({ id: 'page', ...account })) });

  beforeEach(() => storage.setItem(INSTAGRAM_LOGIN, { token: 'token' }));

  it('is found out once, from the Pages of the login', async () => {
    answers['me/accounts'] = pages({}, { instagram_business_account: { id: '99', username: 'mine' } });
    await update(['nasa']);
    await update(['esa']);

    expect(asked).toEqual(['me/accounts', 'nasa', 'esa']);
    expect(storage.getItem(INSTAGRAM_LOGIN)).toEqual({ token: 'token', userId: '99', username: 'mine' });
    expect(global.fetch.mock.calls[1][0]).toContain('/v27.0/99?');
  });

  it('is a problem when no Page has an Instagram account', async () => {
    answers['me/accounts'] = pages({}, {});
    await expect(update(['nasa'])).rejects.toMatchObject({ kind: 'account' });
    expect(asked).toEqual(['me/accounts']);
  });

  it('is not saved again after logging out meanwhile', async () => {
    answers['me/accounts'] = pages({ instagram_business_account: { id: '99', username: 'mine' } });
    const controller = new AbortController();
    const updating = instagramPosts.update(['nasa'], { signal: controller.signal });
    controller.abort();
    storage.removeItem(INSTAGRAM_LOGIN);
    await updating;

    expect(storage.getItem(INSTAGRAM_LOGIN)).toBeNull();
    expect(asked).toEqual(['me/accounts']);
  });
});

describe('problems', () => {
  const many = Array.from({ length: 20 }, (_, i) => `account${i}`);

  it.each([
    ['login', 190],
    ['login', 102],
    ['limit', 4],
    ['limit', 17],
    ['limit', 80002],
    ['permission', 10],
    ['permission', 200],
  ])('of the kind "%s" (code %i) stop the other lookups', async (kind, code) => {
    answers.account0 = errorWith(code);
    await expect(update(many)).rejects.toMatchObject({ kind, message: 'What went wrong' });
    // The ones under way may finish and take one more each, but not go on to the end.
    await new Promise((resolve) => setTimeout(resolve));
    expect(asked.length).toBeLessThan(12);
  });

  it('with one account don’t stop the others', async () => {
    answers.account3 = errorWith(1, 'Please reduce the amount of data');
    await expect(update(many)).rejects.toMatchObject({
      kind: 'other',
      username: 'account3',
      message: 'Please reduce the amount of data',
    });
    expect(Object.keys(instagramPosts.getPosts())).toHaveLength(19);
  });

  it('include being offline', async () => {
    global.fetch.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(update(['nasa'])).rejects.toMatchObject({ kind: 'offline' });
  });

  it('don’t include leaving the page, after which nothing is stored', async () => {
    const controller = new AbortController();
    const updating = instagramPosts.update(['nasa'], { signal: controller.signal });
    controller.abort();
    await updating;
    expect(entryOf('nasa')).toBeUndefined();
  });
});

it('forgets one account', () => {
  storage.setItem(INSTAGRAM_POSTS, { nasa: { checkedAt: 1, post: null }, esa: { checkedAt: 2, post: null } });
  instagramPosts.forget('nasa');
  expect(instagramPosts.getPosts()).toEqual({ esa: { checkedAt: 2, post: null } });
});
