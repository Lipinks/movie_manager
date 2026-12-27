import * as storage from '../utils/storage';

/**
 * The Instagram login.
 *
 * Reading other accounts' posts takes Meta's "Facebook Login for Business":
 * people log in with the Facebook account their Instagram account is linked
 * to. (The login with only an Instagram password can't read other accounts,
 * and needs a server.) It works like this:
 *
 *   1. The browser goes to Facebook, and comes back to this site's address
 *      with the answer after the "#", where this app's own pages are named.
 *   2. `finishLogin` takes it from there before the app reads the address.
 *
 * The token in it lasts about 60 days. When Meta stops accepting it, the page
 * asks to log in again.
 *
 * https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/business-login-for-instagram
 */

/** The version of Meta's API used for the login and the lookups. */
export const VERSION = 'v27.0';

const PERMISSIONS = ['instagram_basic', 'instagram_manage_insights', 'pages_show_list', 'pages_read_engagement'];

/** Also needed when the Facebook Page belongs to a Meta business portfolio. */
const PORTFOLIO_PERMISSIONS = ['business_management', 'ads_read'];

/**
 * `userId` and `username` say whose login it is. They are found out with the
 * first lookup (see instagramPosts.js).
 * @returns {{token: string, userId?: string, username?: string}|null}
 */
export const getLogin = () => storage.getItem(storage.KEYS.INSTAGRAM_LOGIN, null);

/**
 * @param {() => void} listener  called when someone logs in or out
 * @returns {() => void} unsubscribe
 */
export const subscribe = (listener) =>
  storage.subscribe((key) => {
    if (key === storage.KEYS.INSTAGRAM_LOGIN) listener();
  });

export const saveLogin = (login) => storage.setItem(storage.KEYS.INSTAGRAM_LOGIN, login);

/** Meta no longer accepts the login. The posts already looked up stay on show. */
export const endLogin = () => storage.removeItem(storage.KEYS.INSTAGRAM_LOGIN);

export const logOut = () => {
  endLogin();
  storage.removeItem(storage.KEYS.INSTAGRAM_POSTS);
};

/** Where Facebook sends people back to. The Meta app must list exactly this address. */
export const returnAddress = () => new URL(`${process.env.PUBLIC_URL || ''}/`, window.location.origin).href;

const createState = () =>
  Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');

/**
 * The address of Facebook's login window.
 * @param {string} appId
 * @param {{portfolio?: boolean}} [options]  ask for the business portfolio permissions too
 */
export const loginUrl = (appId, { portfolio = false } = {}) => {
  const state = createState();
  storage.setRaw(storage.KEYS.INSTAGRAM_LOGIN_STATE, state);

  return `https://www.facebook.com/${VERSION}/dialog/oauth?${new URLSearchParams({
    client_id: appId,
    display: 'page',
    // Lets the window also switch the account to a professional one and link it to a Page.
    extras: JSON.stringify({ setup: { channel: 'IG_API_ONBOARDING' } }),
    redirect_uri: returnAddress(),
    response_type: 'token',
    scope: [...PERMISSIONS, ...(portfolio ? PORTFOLIO_PERMISSIONS : [])].join(','),
    state,
  })}`;
};

/** Leave for Facebook's login window. */
export const startLogin = (appId, options) => window.location.assign(loginUrl(appId, options));

/**
 * Take Facebook's answer out of the address, if there is one, and go to the
 * Instagram page.
 * @returns {string|null} what went wrong, if anything did
 */
export const finishLogin = () => {
  const { pathname, search, hash } = window.location;
  // This app's own addresses start with "#/". A cancelled login comes after "?".
  const answer = new URLSearchParams(`${search.slice(1)}&${hash.startsWith('#/') ? '' : hash.slice(1)}`);
  const token = answer.get('long_lived_token') || answer.get('access_token');
  const error = answer.get('error');
  if (!token && !error) return null;

  // Neither the address bar nor the Back button should keep a token.
  window.history.replaceState(null, '', `${pathname}#/instagram`);

  // Only an answer to a login started in this browser counts, not a link made by someone else.
  const state = storage.getRaw(storage.KEYS.INSTAGRAM_LOGIN_STATE);
  storage.removeItem(storage.KEYS.INSTAGRAM_LOGIN_STATE);
  if (!state || (answer.has('state') && answer.get('state') !== state)) {
    return 'That Instagram login couldn’t be checked. Please log in again.';
  }

  if (token) {
    saveLogin({ token });
    return null;
  }
  if (error === 'access_denied') return 'The Instagram login was cancelled.';
  return `Facebook refused the login: ${answer.get('error_description') || error}`;
};
