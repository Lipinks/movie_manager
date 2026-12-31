import { webcrypto } from 'crypto';
import * as storage from '../utils/storage';
import * as instagramAuth from './instagramAuth';

const { INSTAGRAM_LOGIN, INSTAGRAM_LOGIN_STATE, INSTAGRAM_POSTS } = storage.KEYS;

/** As if the browser was sent here, with Facebook's answer in the address. */
const arriveAt = (address) => {
  window.history.replaceState(null, '', address);
  return instagramAuth.finishLogin();
};
const address = () => window.location.pathname + window.location.search + window.location.hash;

beforeAll(() => {
  // The jsdom used here has none.
  Object.defineProperty(window, 'crypto', { value: webcrypto, configurable: true });
});

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
});

afterEach(() => window.history.replaceState(null, '', '/'));

describe('loginUrl', () => {
  it('asks Facebook for what reading posts takes, with a code to recognise the answer', () => {
    const url = new URL(instagramAuth.loginUrl('123456'));
    const state = storage.getRaw(INSTAGRAM_LOGIN_STATE);

    expect(state).toMatch(/^[0-9a-f]{32}$/);
    expect(url.origin + url.pathname).toBe('https://www.facebook.com/v27.0/dialog/oauth');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: '123456',
      display: 'page',
      extras: '{"setup":{"channel":"IG_API_ONBOARDING"}}',
      redirect_uri: 'http://localhost/',
      response_type: 'token',
      scope: 'instagram_basic,instagram_manage_insights,pages_show_list,pages_read_engagement',
      state,
    });
  });

  it('uses a new code each time', () => {
    const stateOf = (url) => new URL(url).searchParams.get('state');
    expect(stateOf(instagramAuth.loginUrl('123456'))).not.toBe(stateOf(instagramAuth.loginUrl('123456')));
  });

  it('can ask for a business portfolio’s permissions as well', () => {
    const url = new URL(instagramAuth.loginUrl('123456', { portfolio: true }));
    expect(url.searchParams.get('scope')).toMatch(/^instagram_basic,.*,business_management,ads_read$/);
  });
});

describe('finishLogin', () => {
  beforeEach(() => storage.setRaw(INSTAGRAM_LOGIN_STATE, 'abc'));

  it('keeps the 60-day token, and takes it out of the address', () => {
    expect(arriveAt('/?#access_token=short&expires_in=5000&long_lived_token=long&state=abc')).toBeNull();
    expect(instagramAuth.getLogin()).toEqual({ token: 'long' });
    expect(address()).toBe('/#/instagram');
  });

  it('accepts the short token when it is the only one', () => {
    expect(arriveAt('/#access_token=short&expires_in=5000&state=abc')).toBeNull();
    expect(instagramAuth.getLogin()).toEqual({ token: 'short' });
  });

  it('refuses an answer that comes without the code of the login', () => {
    expect(arriveAt('/#access_token=someone-elses&expires_in=5000')).toMatch(/couldn’t be checked/);
    expect(instagramAuth.getLogin()).toBeNull();
  });

  it('refuses a login that was not started here', () => {
    storage.removeItem(INSTAGRAM_LOGIN_STATE);
    expect(arriveAt('/#access_token=someone-elses')).toMatch(/couldn’t be checked/);
    expect(instagramAuth.getLogin()).toBeNull();
    expect(address()).toBe('/#/instagram');
  });

  it('refuses an answer to another login, and the same answer twice', () => {
    expect(arriveAt('/#access_token=token&state=other')).toMatch(/couldn’t be checked/);
    expect(arriveAt('/#access_token=token&state=abc')).toMatch(/couldn’t be checked/);
    expect(instagramAuth.getLogin()).toBeNull();
  });

  it('says that it was cancelled, and keeps an earlier login', () => {
    storage.setItem(INSTAGRAM_LOGIN, { token: 'earlier' });
    const problem = arriveAt(
      '/?error_reason=user_denied&error=access_denied&error_description=Permissions+error.&state=abc#_=_'
    );
    expect(problem).toBe('The Instagram login was cancelled.');
    expect(instagramAuth.getLogin()).toEqual({ token: 'earlier' });
    expect(address()).toBe('/#/instagram');
  });

  it('passes on what Facebook says about any other problem', () => {
    expect(arriveAt('/?error=server_error&error_description=Try+again+later&state=abc')).toBe(
      'Facebook refused the login: Try again later'
    );
  });

  it.each(['/', '/#/', '/#/videos?q=access_token=1&error=2', '/?from=mail#/star/amara'])(
    'leaves %s alone',
    (ordinary) => {
      expect(arriveAt(ordinary)).toBeNull();
      expect(address()).toBe(ordinary);
      expect(storage.getRaw(INSTAGRAM_LOGIN_STATE)).toBe('abc');
    }
  );
});

describe('leaving', () => {
  beforeEach(() => {
    storage.setItem(INSTAGRAM_LOGIN, { token: 'token' });
    storage.setItem(INSTAGRAM_POSTS, { nasa: { checkedAt: 1, post: null } });
  });

  it('logs out without leaving posts behind', () => {
    instagramAuth.logOut();
    expect(instagramAuth.getLogin()).toBeNull();
    expect(storage.getItem(INSTAGRAM_POSTS)).toBeNull();
  });

  it('keeps the posts when a login has merely ended', () => {
    const onChange = jest.fn();
    const unsubscribe = instagramAuth.subscribe(onChange);
    instagramAuth.endLogin();
    unsubscribe();

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(instagramAuth.getLogin()).toBeNull();
    expect(storage.getItem(INSTAGRAM_POSTS)).not.toBeNull();
  });
});
