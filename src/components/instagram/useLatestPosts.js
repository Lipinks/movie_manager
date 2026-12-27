import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import * as instagramAuth from '../../services/instagramAuth';
import * as instagramPosts from '../../services/instagramPosts';

/**
 * The latest posts of the accounts on show, kept up to date while someone is
 * logged in.
 *
 * @param {string[]} usernames  only these are looked up
 * @returns {{
 *   login: object|null,
 *   posts: Object<string, import('../../services/instagramPosts').Entry>,
 *   isLoading: boolean,
 *   problem: import('../../services/instagramPosts').InstagramError|null,
 *   refresh: () => void,
 * }}
 */
export const useLatestPosts = (usernames) => {
  const login = useSyncExternalStore(instagramAuth.subscribe, instagramAuth.getLogin);
  const posts = useSyncExternalStore(instagramPosts.subscribe, instagramPosts.getPosts);
  const [isLoading, setIsLoading] = useState(false);
  const [problem, setProblem] = useState(null);
  /** When "refresh" was last pressed: older answers are asked for again. */
  const [since, setSince] = useState(0);

  const token = login?.token;
  const names = usernames.join(' ');

  useEffect(() => {
    if (!token) return undefined;

    const controller = new AbortController();
    const { signal } = controller;
    const finish = (error) => {
      if (signal.aborted) return;
      setIsLoading(false);
      setProblem(error);
      if (error?.kind === 'login') instagramAuth.endLogin();
    };

    setIsLoading(true);
    setProblem(null);
    instagramPosts.update(names.split(' ').filter(Boolean), { signal, since }).then(() => finish(null), finish);

    return () => {
      controller.abort();
      setIsLoading(false);
    };
  }, [token, names, since]);

  const refresh = useCallback(() => setSince(Date.now()), []);

  // After logging out, only that the login had ended still matters.
  const isCurrent = login || problem?.kind === 'login';
  return { login, posts, isLoading, problem: isCurrent ? problem : null, refresh };
};
