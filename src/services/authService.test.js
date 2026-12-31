import * as storage from '../utils/storage';
import { isSignedIn, subscribe, withAuth } from './authService';

const { ACCESS_TOKEN, TOKEN_EXPIRY } = storage.KEYS;

const refusal = (status, reason) => Object.assign(new Error('Drive request failed'), { status, reason });

beforeEach(() => {
  storage.setRaw(ACCESS_TOKEN, 'a token');
  storage.setRaw(TOKEN_EXPIRY, String(Date.now() + 60 * 60 * 1000));
});

describe('withAuth', () => {
  it.each(['storageQuotaExceeded', 'userRateLimitExceeded', 'insufficientFilePermissions', ''])(
    'passes on a 403 that is not about the token (%s), and stays signed in',
    async (reason) => {
      const call = jest.fn().mockRejectedValue(refusal(403, reason));

      await expect(withAuth(call)).rejects.toMatchObject({ status: 403 });

      expect(call).toHaveBeenCalledTimes(1);
      expect(isSignedIn()).toBe(true);
    }
  );

  it.each([
    [401, ''],
    [403, 'insufficientPermissions'],
  ])('ends the session when Drive refuses the token (%s %s) and it cannot be renewed', async (status, reason) => {
    const call = jest.fn().mockRejectedValue(refusal(status, reason));

    await expect(withAuth(call)).rejects.toBeTruthy();

    expect(isSignedIn()).toBe(false);
  });
});

it('follows a sign-out made in another tab of the site', () => {
  const seen = [];
  const unsubscribe = subscribe((token) => seen.push(token));

  localStorage.removeItem(ACCESS_TOKEN);
  window.dispatchEvent(new StorageEvent('storage', { key: ACCESS_TOKEN, storageArea: localStorage }));
  unsubscribe();

  expect(seen).toEqual([null]);
});
