import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import * as tagService from '../services/tagService';
import * as storage from '../utils/storage';

/** The address of a page filtered by these tags. */
export const pathWithTags = (page, tags) => `${page}?${new URLSearchParams(tags.map((tag) => ['genre', tag]))}`;

/**
 * An address saved before tags were shown as genres and stars as actors says
 * ?tag= and ?star=. It is read as the ?genre= and ?actor= it would be now.
 */
const OLD_NAMES = { tag: 'genre', star: 'actor' };

const withNewNames = (search) => {
  const params = new URLSearchParams(search);
  if (!Object.keys(OLD_NAMES).some((name) => params.has(name))) return search;
  return `?${new URLSearchParams([...params].map(([name, value]) => [OLD_NAMES[name] || name, value]))}`;
};

/**
 * What a page is filtered by. It lives in the address (?genre=…&genre=…&sort=…), so
 * links from other pages can set it, and going back to the page finds it as it
 * was left. Only the choice between any and all of the tags is remembered for
 * the whole browser instead.
 *
 * This is used rather than the router's useSearchParams because changes here
 * build on each other. The router draws a changed address when it gets to it;
 * a second change made before that would start from the old one and undo the
 * first, so of two tags clicked quickly only one would be selected.
 *
 * The functions keep their identity, so they can go to memoized cards.
 *
 * @returns {{
 *   filters: URLSearchParams,
 *   setFilter: (name: string, value: string) => void,  '' takes it away
 *   tags: string[],                in the order they were selected
 *   toggleTag: (tag: string) => void,
 *   clearTags: () => void,
 *   matchAll: boolean,             whether all of the tags are needed, or any
 *   setMatchAll: (matchAll: boolean) => void,
 * }}
 */
export const useFilters = () => {
  const search = withNewNames(useLocation().search);
  const navigate = useNavigate();
  const filters = useMemo(() => new URLSearchParams(search), [search]);

  /** The address with every change so far, on the screen yet or not. */
  const latest = useRef(search);
  useEffect(() => {
    latest.current = search;
  }, [search]);

  const change = useCallback(
    (edit) => {
      const next = new URLSearchParams(latest.current);
      edit(next);
      latest.current = `?${next}`;
      navigate(latest.current, { replace: true });
    },
    [navigate]
  );

  const setFilter = useCallback(
    (name, value) => change((next) => (value ? next.set(name, value) : next.delete(name))),
    [change]
  );

  // The same list for as long as the tags are the same, whatever else changes.
  const tagsKey = JSON.stringify(filters.getAll('genre'));
  const tags = useMemo(() => [...new Set(JSON.parse(tagsKey))].filter(Boolean), [tagsKey]);

  const toggleTag = useCallback(
    (tag) =>
      change((next) => {
        const before = next.getAll('genre');
        const after = before.includes(tag) ? before.filter((other) => other !== tag) : [...before, tag];
        next.delete('genre');
        after.forEach((other) => next.append('genre', other));
      }),
    [change]
  );

  const clearTags = useCallback(() => setFilter('genre', ''), [setFilter]);

  const matchAll = useSyncExternalStore(storage.subscribe, tagService.getMatchAll);

  return { filters, setFilter, tags, toggleTag, clearTags, matchAll, setMatchAll: tagService.setMatchAll };
};
