import * as storage from '../utils/storage';
import * as instagramService from './instagramService';

const { INSTAGRAM, INSTAGRAM_POSTS } = storage.KEYS;

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
});

it.each([
  ['nasa', 'nasa'],
  [' @NASA ', 'nasa'],
  ['some_one.99', 'some_one.99'],
  ['https://www.instagram.com/nasa/', 'nasa'],
  ['https://www.instagram.com/NASA?igsh=abc123', 'nasa'],
  ['instagram.com/nasa/reels/', 'nasa'],
  ['https://m.instagram.com/@nasa#top', 'nasa'],
])('reads the username in "%s"', (input, username) => {
  expect(instagramService.toUsername(input)).toBe(username);
});

it.each([
  '',
  'two words',
  'https://example.com/nasa',
  'https://www.instagram.com/',
  'https://www.instagram.com/p/DAbc123/',
  'https://www.instagram.com/reel/DAbc123/',
  'https://www.instagram.com/stories/nasa/1/',
  'a'.repeat(31),
  undefined,
])('finds no username in "%s"', (input) => {
  expect(instagramService.toUsername(input)).toBe('');
});

describe('the list of accounts', () => {
  it('grows at the end, and is kept with the App ID', () => {
    instagramService.saveAppId('123456');
    instagramService.addAccount('nasa');
    expect(instagramService.addAccount('https://instagram.com/esa')).toEqual({ accounts: ['nasa', 'esa'], error: null });
    expect(storage.getItem(INSTAGRAM)).toEqual({ appId: '123456', accounts: ['nasa', 'esa'] });
  });

  it('refuses nothing, nonsense and doubles', () => {
    instagramService.addAccount('nasa');
    expect(instagramService.addAccount(' ').error).toMatch(/Enter an Instagram username/);
    expect(instagramService.addAccount('not a name').error).toMatch(/does not look like/);
    expect(instagramService.addAccount('@NASA').error).toBe('@nasa is already in your list.');
    expect(instagramService.getAccounts()).toEqual(['nasa']);
  });

  it('loses an account together with its post', () => {
    ['nasa', 'esa'].forEach(instagramService.addAccount);
    storage.setItem(INSTAGRAM_POSTS, { nasa: { checkedAt: 1, post: null } });

    expect(instagramService.removeAccount('nasa')).toEqual(['esa']);
    expect(instagramService.getAccounts()).toEqual(['esa']);
    expect(storage.getItem(INSTAGRAM_POSTS)).toEqual({});
  });

  it('ignores what can’t be an account in a damaged file', () => {
    storage.setItem(INSTAGRAM, { accounts: ['nasa', null, 5, 'NOT ok', ''] });
    expect(instagramService.getAccounts()).toEqual(['nasa']);
    storage.setItem(INSTAGRAM, ['nasa']);
    expect(instagramService.getAccounts()).toEqual([]);
  });
});

describe('the App ID', () => {
  it('is saved without spaces, and keeps the accounts', () => {
    instagramService.addAccount('nasa');
    expect(instagramService.saveAppId(' 1234567890123456 ')).toBeNull();
    expect(instagramService.getAppId()).toBe('1234567890123456');
    expect(instagramService.getAccounts()).toEqual(['nasa']);
  });

  it('is refused when it isn’t one', () => {
    expect(instagramService.saveAppId('')).toMatch(/Paste the App ID/);
    expect(instagramService.saveAppId('my app')).toMatch(/only digits/);
    expect(instagramService.getAppId()).toBe('');
  });
});
