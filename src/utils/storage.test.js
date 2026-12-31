import * as storage from './storage';

const KEY = 'storage-test';
const fromOtherTab = (key, value) => {
  if (value === undefined) localStorage.removeItem(key);
  else localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }));
};

afterEach(() => storage.removeItem(KEY));

it('reads a value again after another tab of the site has written it', () => {
  storage.setItem(KEY, ['mine']);
  const seen = [];
  const unsubscribe = storage.subscribe((key, info) => seen.push([key, info]));

  fromOtherTab(KEY, ['theirs']);
  unsubscribe();

  expect(storage.getItem(KEY)).toEqual(['theirs']);
  expect(seen).toEqual([[KEY, { fromRemote: true, fromOtherTab: true }]]);
});

it('forgets a value that another tab has removed', () => {
  storage.setItem(KEY, ['mine']);
  fromOtherTab(KEY);
  expect(storage.getItem(KEY, 'none')).toBe('none');
});

it("tells listeners whether a write is a local edit or Drive's copy", () => {
  const seen = [];
  const unsubscribe = storage.subscribe((key, info) => seen.push(info));

  storage.setItem(KEY, 1);
  storage.setItem(KEY, 2, { fromRemote: true });
  unsubscribe();

  expect(seen).toEqual([{ fromRemote: false }, { fromRemote: true }]);
});
