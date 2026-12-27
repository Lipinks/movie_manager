import * as storage from '../utils/storage';
import * as instagramPosts from './instagramPosts';

/**
 * The Instagram page's list of accounts, and the id of the Meta app its login
 * goes through (see instagramAuth.js). Both are synced to Drive, so they only
 * have to be set up once for every device.
 */

const USERNAME = /^[a-z0-9._]{1,30}$/;
const APP_ID = /^\d{6,20}$/;

/** What an instagram.com address can start with that isn't an account. */
const NOT_ACCOUNTS = ['p', 'reel', 'reels', 'tv', 'stories', 'explore', 'accounts', 'direct', 'share'];

/** The username in "nasa", "@nasa" or a profile's address; '' when there is none. */
export const toUsername = (input) => {
  const text = String(input ?? '').trim();
  const link = text.match(/instagram\.com(?:\/([^/?#\s]*))?/i);
  const name = (link ? link[1] || '' : text).replace(/^@/, '').toLowerCase();
  return USERNAME.test(name) && !NOT_ACCOUNTS.includes(name) ? name : '';
};

export const profileUrl = (username) => `https://www.instagram.com/${username}/`;

const read = () => {
  const stored = storage.getItem(storage.KEYS.INSTAGRAM, {});
  return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
};

const save = (changes) => storage.setItem(storage.KEYS.INSTAGRAM, { ...read(), ...changes });

/** The saved usernames, in the order they were added. */
export const getAccounts = () => {
  const { accounts } = read();
  return Array.isArray(accounts) ? accounts.filter((name) => name && toUsername(name) === name) : [];
};

/**
 * Add an account.
 * @returns {{accounts: string[], error: string|null}}
 */
export const addAccount = (input) => {
  const accounts = getAccounts();
  const username = toUsername(input);

  if (!String(input ?? '').trim()) return { accounts, error: 'Enter an Instagram username first.' };
  if (!username) return { accounts, error: 'That does not look like an Instagram username or profile link.' };
  if (accounts.includes(username)) return { accounts, error: `@${username} is already in your list.` };

  const next = [...accounts, username];
  save({ accounts: next });
  return { accounts: next, error: null };
};

/** Remove an account; returns the new list. */
export const removeAccount = (username) => {
  const next = getAccounts().filter((name) => name !== username);
  save({ accounts: next });
  instagramPosts.forget(username);
  return next;
};

/** The Meta app's id, or '' before it is set up. It is public, not a secret. */
export const getAppId = () => {
  const { appId } = read();
  return APP_ID.test(appId) ? String(appId) : '';
};

/** @returns {string|null} why the id was refused, or null once it is saved */
export const saveAppId = (input) => {
  const appId = String(input ?? '').trim();
  if (!appId) return 'Paste the App ID first.';
  if (!APP_ID.test(appId)) return 'An App ID has only digits, like 1234567890123456.';
  save({ appId });
  return null;
};
