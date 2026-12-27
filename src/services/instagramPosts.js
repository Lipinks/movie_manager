import * as storage from '../utils/storage';
import * as instagramAuth from './instagramAuth';

/**
 * The latest post of each account on the Instagram page.
 *
 * Asked from Meta's "business discovery", in the name of the logged-in
 * Instagram account. It only covers public Creator and Business accounts, and
 * takes one request per account out of a limited number an hour. So an answer
 * is kept in this browser and used for an hour.
 *
 * https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/business-discovery
 *
 * @typedef {{image: string|null, url: string, postedAt: number, caption: string, isVideo: boolean}} Post
 * @typedef {{checkedAt: number, post?: Post|null, hidden?: boolean}} Entry
 *          `post` is null for an account with no posts; `hidden` means Meta
 *          won't show the account
 */

const API = `https://graph.facebook.com/${instagramAuth.VERSION}`;

const MAX_AGE_MS = 60 * 60 * 1000;

/** Accounts looked up at the same time. */
const AT_ONCE = 6;

/** An account can pin three older posts above its newest one. */
const POSTS_ASKED = 4;

const POST_FIELDS =
  'media_type,media_url,thumbnail_url,permalink,timestamp,caption,children{media_type,media_url,thumbnail_url}';

/**
 * Why a lookup failed. `kind` is one of KINDS, 'account' (the login has no
 * Instagram account), 'permission', 'offline' or 'other'; an 'other' one is
 * about a single account, its `username`.
 */
export class InstagramError extends Error {
  constructor(kind, message = '') {
    super(message);
    this.name = 'InstagramError';
    this.kind = kind;
    this.username = null;
  }
}

/** Meta's error codes, by what they mean here. */
const KINDS = {
  hidden: [110],
  login: [102, 190],
  limit: [4, 17, 32, 613, 80002],
};

const kindOf = (code) => {
  if (code === 10 || (code >= 200 && code < 300)) return 'permission';
  return Object.keys(KINDS).find((kind) => KINDS[kind].includes(code)) || 'other';
};

/* ------------------------------------------------------------------ *
 * What is known already
 * ------------------------------------------------------------------ */

const NONE = {};

/** @returns {Object<string, Entry>} by username; the same object until something changes */
export const getPosts = () => storage.getItem(storage.KEYS.INSTAGRAM_POSTS, NONE);

/** @returns {() => void} unsubscribe */
export const subscribe = (listener) =>
  storage.subscribe((key) => {
    if (key === storage.KEYS.INSTAGRAM_POSTS) listener();
  });

const remember = (username, entry) =>
  storage.setItem(storage.KEYS.INSTAGRAM_POSTS, { ...getPosts(), [username]: entry });

export const forget = (username) => {
  const { [username]: forgotten, ...others } = getPosts();
  if (forgotten) storage.setItem(storage.KEYS.INSTAGRAM_POSTS, others);
};

/* ------------------------------------------------------------------ *
 * Asking Meta
 * ------------------------------------------------------------------ */

const ask = async (token, path, params, signal) => {
  const query = new URLSearchParams({ ...params, access_token: token });
  let answer;
  try {
    answer = await (await fetch(`${API}/${path}?${query}`, { signal })).json();
  } catch (error) {
    if (signal.aborted) throw error;
    throw new InstagramError('offline');
  }
  if (answer.error) throw new InstagramError(kindOf(answer.error.code), answer.error.message);
  return answer;
};

/** The Instagram account of a login: the one linked to a Facebook Page of theirs. */
const findAccount = async (token, signal) => {
  const fields = 'instagram_business_account{id,username}';
  const { data = [] } = await ask(token, 'me/accounts', { fields, limit: 100 }, signal);
  const account = data.map((page) => page.instagram_business_account).find(Boolean);
  if (!account) throw new InstagramError('account');
  return account;
};

/** A video's own address can't be shown as a picture, and an album's first item stands for it. */
const pictureOf = (media) =>
  [media.children?.data?.[0], media]
    .filter(Boolean)
    .map((item) => (item.media_type === 'VIDEO' ? item.thumbnail_url : item.media_url))
    .find(Boolean) || null;

/** @returns {Post} */
const toPost = (media) => ({
  image: pictureOf(media),
  url: media.permalink,
  // Meta writes "+0000", which not every browser reads without the colon.
  postedAt: Date.parse(media.timestamp.replace(/([+-]\d\d)(\d\d)$/, '$1:$2')),
  caption: (media.caption || '').slice(0, 200),
  isVideo: media.media_type === 'VIDEO',
});

/** @returns {Promise<Entry>} */
const lookUp = async ({ token, userId }, username, signal) => {
  try {
    const fields = `business_discovery.username(${username}){media.limit(${POSTS_ASKED}){${POST_FIELDS}}}`;
    const { business_discovery: account } = await ask(token, userId, { fields }, signal);
    const posts = (account.media?.data || []).map(toPost).sort((a, b) => b.postedAt - a.postedAt);
    return { checkedAt: Date.now(), post: posts[0] || null };
  } catch (error) {
    if (error.kind !== 'hidden') throw error;
    return { checkedAt: Date.now(), hidden: true };
  }
};

/**
 * Look up the accounts whose answer is missing or old. Each one is stored as
 * it arrives. A problem that every account would have stops the rest.
 *
 * @param {string[]} usernames
 * @param {{signal: AbortSignal, since?: number}} options  `since` also counts
 *        answers from before that moment as old
 * @throws {InstagramError}
 */
export const update = async (usernames, { signal, since = 0 }) => {
  let login = instagramAuth.getLogin();
  if (!login.userId) {
    const { id, username } = await findAccount(login.token, signal);
    if (signal.aborted) return;
    login = { ...login, userId: id, username };
    instagramAuth.saveLogin(login);
  }

  const oldest = Math.max(since, Date.now() - MAX_AGE_MS);
  const known = getPosts();
  const queue = usernames.filter((username) => !(known[username]?.checkedAt >= oldest));

  let failure = null;

  const work = async () => {
    while (queue.length) {
      const username = queue.shift();
      try {
        const entry = await lookUp(login, username, signal);
        if (signal.aborted) return;
        remember(username, entry);
      } catch (error) {
        if (error.kind === 'other') {
          failure = Object.assign(error, { username });
        } else {
          queue.length = 0;
          throw error;
        }
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  if (failure) throw failure;
};
