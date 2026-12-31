import * as storage from '../utils/storage';
import * as authService from './authService';
import * as autoSync from './autoSyncService';
import { createFakeDrive } from './testing/fakeDrive';

jest.mock('./authService', () => ({
  withAuth: (apiCall) => apiCall('test-token'),
  hasFreshToken: jest.fn(),
  ensureValidToken: jest.fn(),
}));

/** No waiting, so tests run in milliseconds. Retries are slow unless a test needs them. */
const FAST = { pushDelayMs: 0, pullIntervalMs: 0, retryDelaysMs: [60 * 1000] };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Let pending timers fire, then wait for every queued sync to finish. */
const settle = async () => {
  await sleep(10);
  await autoSync.whenIdle();
  await sleep(0);
  await autoSync.whenIdle();
};

const setVisibility = (state, { dispatch = true } = {}) => {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  if (dispatch) document.dispatchEvent(new Event('visibilitychange'));
};

const state = () => autoSync.getStatus().state;
const localTags = () => storage.getItem(storage.KEYS.TAGS);

let drive;

/** A browser that already matches Drive: auto-sync starts tracking without changing anything. */
const startInSync = async (options = FAST) => {
  storage.setItem(storage.KEYS.TAGS, ['a']);
  drive.write('tags.json', ['a']);
  autoSync.start(options);
  await settle();
  drive.resetRequests();
};

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  drive = createFakeDrive();
  global.fetch = jest.fn(drive.handle);
  authService.hasFreshToken.mockReturnValue(true);
  authService.ensureValidToken.mockResolvedValue('test-token');
});

afterEach(async () => {
  autoSync.stop();
  await autoSync.whenIdle();
  setVisibility('visible', { dispatch: false });
  delete global.fetch;
});

describe('first sync on a browser', () => {
  it("takes Drive's copy when this browser has no data", async () => {
    drive.write('star.json', [{ Name: 'Drive Star' }]);
    drive.write('tags.json', ['drive-tag']);
    const changes = [];
    const unsubscribe = autoSync.onRemoteChange((change) => changes.push(change));

    autoSync.start(FAST);
    await settle();
    unsubscribe();

    expect(storage.getItem(storage.KEYS.STARS)).toEqual([{ Name: 'Drive Star' }]);
    expect(localTags()).toEqual(['drive-tag']);
    expect(changes[0].stars).toEqual([{ Name: 'Drive Star' }]);
    expect(drive.uploads()).toHaveLength(0);
    expect(state()).toBe('saved');
  });

  it('just starts tracking when this browser already matches Drive', async () => {
    await startInSync();

    expect(state()).toBe('saved');
    expect(storage.getItem(storage.KEYS.DRIVE_VERSIONS)).not.toBeNull();
  });

  it('overwrites nothing when the data differs, until the user presses Sync', async () => {
    storage.setItem(storage.KEYS.TAGS, ['local']);
    drive.write('tags.json', ['drive']);

    autoSync.start(FAST);
    await settle();
    expect(state()).toBe('setup');

    // Edits keep working locally, but are not uploaded over Drive's copy.
    storage.setItem(storage.KEYS.TAGS, ['local', 'more']);
    await settle();
    expect(drive.uploads()).toHaveLength(0);
    expect(drive.read('tags.json')).toEqual(['drive']);
    expect(localTags()).toEqual(['local', 'more']);

    // Clicking the indicator must not pick a side either.
    await autoSync.resume();
    expect(drive.uploads()).toHaveLength(0);

    await autoSync.syncNow();
    expect(drive.read('tags.json')).toEqual(['local', 'more']);
    expect(state()).toBe('saved');
  });

  it('takes nothing while a file of the first download fails', async () => {
    drive.write('star.json', [{ Name: 'Drive Star' }]);
    drive.write('favorites.json', { 'drive star': [{ id: 1, name: 'Clip' }] });
    drive.failingNames.add('favorites.json');

    autoSync.start(FAST);
    await settle();

    // The stars without their videos would be half of Drive's copy.
    expect(storage.getItem(storage.KEYS.STARS)).toBeNull();
    expect(storage.getItem(storage.KEYS.DRIVE_VERSIONS)).toBeNull();
    expect(state()).toBe('error');

    // So a video added now is not uploaded over the ones on Drive.
    drive.failingNames.clear();
    storage.setItem(storage.KEYS.FAVORITES, { 'new star': [{ id: 2, name: 'Mine' }] });
    await settle();
    expect(drive.read('favorites.json')).toEqual({ 'drive star': [{ id: 1, name: 'Clip' }] });
    expect(state()).toBe('setup');
  });

  it("uses Drive's copy when the user presses Fetch", async () => {
    storage.setItem(storage.KEYS.TAGS, ['local']);
    drive.write('tags.json', ['drive']);
    autoSync.start(FAST);
    await settle();

    await autoSync.fetchNow();

    expect(localTags()).toEqual(['drive']);
    expect(autoSync.hasPendingChanges()).toBe(false);
    expect(state()).toBe('saved');
  });
});

describe('uploading local edits', () => {
  it('uploads an edit shortly after it is made', async () => {
    await startInSync();

    storage.setItem(storage.KEYS.TAGS, ['a', 'b']);
    expect(state()).toBe('pending');
    await settle();

    expect(drive.read('tags.json')).toEqual(['a', 'b']);
    expect(autoSync.hasPendingChanges()).toBe(false);
    expect(state()).toBe('saved');
  });

  it('uploads only the edited file, straight to it, as compact JSON', async () => {
    await startInSync();
    storage.setItem(storage.KEYS.STARS, []); // an unrelated, unchanged document stays put
    await settle();
    drive.resetRequests();

    storage.setItem(storage.KEYS.TAGS, ['a', 'b']);
    await settle();

    // One request: no lookup first, and no other file re-sent.
    expect(drive.requests).toHaveLength(1);
    expect(drive.requests[0].method).toBe('PATCH');
    expect(drive.requests[0].body).toBe('["a","b"]');
  });

  it('writes a new file when the remembered one was deleted on Drive', async () => {
    await startInSync();
    drive.remove('tags.json');

    storage.setItem(storage.KEYS.TAGS, ['a', 'b']);
    await settle();

    expect(drive.read('tags.json')).toEqual(['a', 'b']);
    expect(state()).toBe('saved');
  });

  it('uploads straight away when the tab is hidden', async () => {
    await startInSync({ ...FAST, pushDelayMs: 60 * 1000 });

    storage.setItem(storage.KEYS.TAGS, ['a', 'b']);
    await sleep(10);
    expect(drive.read('tags.json')).toEqual(['a']);

    setVisibility('hidden');
    await settle();
    expect(drive.read('tags.json')).toEqual(['a', 'b']);
  });

  it('uploads edits left over from the last visit before checking Drive', async () => {
    // Previous visit: synced once, then edited without the upload finishing.
    storage.setItem(storage.KEYS.TAGS, ['mine']);
    storage.setItem(storage.KEYS.DRIVE_VERSIONS, {});
    storage.setRaw(storage.KEYS.SYNC_PENDING, '1');
    drive.write('tags.json', ['older']);

    autoSync.start(FAST);
    await settle();

    expect(localTags()).toEqual(['mine']);
    expect(drive.read('tags.json')).toEqual(['mine']);
  });

  it('then checks Drive for what other devices changed', async () => {
    storage.setItem(storage.KEYS.TAGS, ['mine']);
    storage.setItem(storage.KEYS.DRIVE_VERSIONS, {});
    storage.setRaw(storage.KEYS.SYNC_PENDING, JSON.stringify([storage.KEYS.TAGS]));
    drive.write('tags.json', ['older']);
    drive.write('youtube.json', ['https://www.youtube.com/embed/from-phone']);

    autoSync.start(FAST);
    await settle();

    expect(drive.read('tags.json')).toEqual(['mine']);
    expect(storage.getItem(storage.KEYS.YOUTUBE)).toEqual(['https://www.youtube.com/embed/from-phone']);
  });

  it('uploads only the documents left pending by the last visit', async () => {
    storage.setItem(storage.KEYS.TAGS, ['mine']);
    storage.setItem(storage.KEYS.YOUTUBE, ['https://www.youtube.com/embed/x']);
    storage.setItem(storage.KEYS.DRIVE_VERSIONS, {});
    storage.setRaw(storage.KEYS.SYNC_PENDING, JSON.stringify([storage.KEYS.TAGS]));

    autoSync.start(FAST);
    await settle();

    expect(drive.read('tags.json')).toEqual(['mine']);
    expect(drive.read('youtube.json')).toBeUndefined();
    expect(autoSync.hasPendingChanges()).toBe(false);
  });

  it('keeps edits and retries after a failed upload', async () => {
    await startInSync({ ...FAST, retryDelaysMs: [30] });
    drive.failingNames.add('tags.json');

    storage.setItem(storage.KEYS.TAGS, ['a', 'b']);
    await settle();
    expect(state()).toBe('error');
    expect(autoSync.hasPendingChanges()).toBe(true);

    drive.failingNames.clear();
    await sleep(60);
    await settle();
    expect(drive.read('tags.json')).toEqual(['a', 'b']);
    expect(state()).toBe('saved');
  });

  it('pauses instead of showing a sign-in popup, and resumes on click', async () => {
    await startInSync();
    authService.hasFreshToken.mockReturnValue(false);
    authService.ensureValidToken.mockRejectedValue(new Error('popup blocked'));

    storage.setItem(storage.KEYS.TAGS, ['a', 'b']);
    await settle();
    expect(state()).toBe('paused');
    expect(drive.read('tags.json')).toEqual(['a']);

    // Further edits don't keep retrying the renewal.
    storage.setItem(storage.KEYS.TAGS, ['a', 'b', 'c']);
    await settle();
    expect(authService.ensureValidToken).toHaveBeenCalledTimes(1);

    await autoSync.resume();
    expect(drive.read('tags.json')).toEqual(['a', 'b', 'c']);
    expect(state()).toBe('saved');
  });

  it('uploads only the waiting edits when sync is resumed, not the other documents', async () => {
    await startInSync();
    drive.write('star.json', [{ Name: 'From The Phone' }]);
    authService.hasFreshToken.mockReturnValue(false);
    authService.ensureValidToken.mockRejectedValue(new Error('popup blocked'));
    storage.setItem(storage.KEYS.TAGS, ['a', 'b']);
    await settle();
    expect(state()).toBe('paused');

    await autoSync.resume();

    expect(drive.read('tags.json')).toEqual(['a', 'b']);
    // The phone's stars are not replaced by this browser's empty list: they come down.
    expect(drive.read('star.json')).toEqual([{ Name: 'From The Phone' }]);
    expect(storage.getItem(storage.KEYS.STARS)).toEqual([{ Name: 'From The Phone' }]);
  });
});

describe('signing out', () => {
  it('uploads the waiting edits only, then takes the data out of the browser', async () => {
    await startInSync({ ...FAST, pushDelayMs: 60 * 1000 });
    drive.write('star.json', [{ Name: 'From The Phone' }]);
    storage.setItem(storage.KEYS.TAGS, ['a', 'b']);

    await autoSync.uploadPending();
    expect(drive.read('tags.json')).toEqual(['a', 'b']);
    expect(drive.read('star.json')).toEqual([{ Name: 'From The Phone' }]);
    expect(autoSync.hasPendingChanges()).toBe(false);

    await expect(autoSync.stopAndForget()).resolves.toBe(true);
    expect(localTags()).toBeNull();
    expect(storage.getItem(storage.KEYS.DRIVE_VERSIONS)).toBeNull();
    // Emptying the browser is not an edit to upload.
    expect(autoSync.hasPendingChanges()).toBe(false);
    expect(state()).toBe('off');
  });

  it('keeps the data while some of it is not on Drive', async () => {
    // The first sync is waiting for the user to choose a copy.
    storage.setItem(storage.KEYS.TAGS, ['local']);
    drive.write('tags.json', ['drive']);
    autoSync.start(FAST);
    await settle();
    storage.setItem(storage.KEYS.TAGS, ['local', 'more']);

    await autoSync.uploadPending();
    expect(drive.read('tags.json')).toEqual(['drive']);
    expect(autoSync.hasPendingChanges()).toBe(true);

    await expect(autoSync.stopAndForget()).resolves.toBe(false);
    expect(localTags()).toEqual(['local', 'more']);
  });

  it('lets a download that is under way finish before the data is taken out', async () => {
    await startInSync();
    drive.write('tags.json', ['a', 'from-phone']);
    const release = drive.holdDownloads();
    setVisibility('visible');
    await sleep(10);

    const forgotten = autoSync.stopAndForget();
    release();

    await expect(forgotten).resolves.toBe(true);
    await settle();
    // Not put back by the download that came in after the sign-out.
    expect(localTags()).toBeNull();
    expect(storage.getItem(storage.KEYS.DRIVE_VERSIONS)).toBeNull();
  });
});

describe('the Fetch button', () => {
  it('says which file it could not get, and gets it at the next check', async () => {
    await startInSync({ ...FAST, pushDelayMs: 60 * 1000 });
    storage.setItem(storage.KEYS.TAGS, ['a', 'not-uploaded']);
    drive.failingNames.add('tags.json');

    await expect(autoSync.fetchNow()).rejects.toThrow('tags.json could not be downloaded');
    expect(state()).toBe('error');
    // Drive's copy was asked for, so this browser's is not uploaded over it.
    expect(autoSync.hasPendingChanges()).toBe(false);

    drive.failingNames.clear();
    setVisibility('visible');
    await settle();
    expect(localTags()).toEqual(['a']);
    expect(drive.uploads()).toHaveLength(0);
    expect(state()).toBe('saved');
  });

  it('keeps what Drive has no copy of, and uploads it', async () => {
    storage.setItem(storage.KEYS.TAGS, ['local']);
    storage.setItem(storage.KEYS.YOUTUBE, ['https://www.youtube.com/embed/mine']);
    drive.write('tags.json', ['drive']);
    autoSync.start(FAST);
    await settle();

    await autoSync.fetchNow();
    await settle();

    expect(localTags()).toEqual(['drive']);
    expect(drive.read('youtube.json')).toEqual(['https://www.youtube.com/embed/mine']);
    expect(state()).toBe('saved');
  });
});

describe('another tab of the site', () => {
  it('has its change read again here, and is left to upload it', async () => {
    await startInSync();
    const changes = [];
    const unsubscribe = autoSync.onRemoteChange((change) => changes.push(change));

    // What the other tab does: it writes, and the browser tells this one.
    localStorage.setItem(storage.KEYS.TAGS, JSON.stringify(['a', 'other-tab']));
    window.dispatchEvent(new StorageEvent('storage', { key: storage.KEYS.TAGS, storageArea: localStorage }));
    await settle();
    unsubscribe();

    expect(localTags()).toEqual(['a', 'other-tab']);
    expect(changes).toEqual([{ stars: null, changedKeys: [storage.KEYS.TAGS] }]);
    expect(drive.uploads()).toHaveLength(0);
  });
});

describe("the app's own files on Drive", () => {
  const filesNamed = (name) => drive.named(name).map(({ content, marked }) => ({ content, marked }));

  it('marks a file from before the mark existed with its next upload', async () => {
    storage.setItem(storage.KEYS.TAGS, ['a']);
    drive.add('tags.json', ['a'], { marked: false });
    autoSync.start(FAST);
    await settle();

    storage.setItem(storage.KEYS.TAGS, ['a', 'b']);
    await settle();

    expect(filesNamed('tags.json')).toEqual([{ content: ['a', 'b'], marked: true }]);
  });

  it('marks the file it has been syncing with at the next check, which costs one download', async () => {
    storage.setItem(storage.KEYS.TAGS, ['a']);
    drive.add('tags.json', ['a'], { marked: false });
    autoSync.start(FAST);
    await settle();

    const downloadsOfNextCheck = async () => {
      drive.resetRequests();
      setVisibility('visible');
      await settle();
      return drive.downloads().length;
    };

    expect(await downloadsOfNextCheck()).toBe(0);
    expect(filesNamed('tags.json')).toEqual([{ content: ['a'], marked: true }]);
    // Marking moved Drive's date on, so the file comes down once more, and that is all.
    expect(await downloadsOfNextCheck()).toBe(1);
    expect(await downloadsOfNextCheck()).toBe(0);
    expect(drive.marks()).toHaveLength(0);
  });

  it("leaves another program's newer file of the same name alone", async () => {
    await startInSync();
    drive.add('tags.json', { another: 'program' }, { marked: false });

    setVisibility('visible');
    await settle();
    expect(localTags()).toEqual(['a']);

    storage.setItem(storage.KEYS.TAGS, ['a', 'b']);
    await settle();
    expect(filesNamed('tags.json')).toEqual([
      { content: ['a', 'b'], marked: true },
      { content: { another: 'program' }, marked: false },
    ]);
  });
});

describe('downloading changes from Drive', () => {
  it('downloads only the files another device changed', async () => {
    await startInSync();
    drive.write('tags.json', ['a', 'from-phone']);
    const changes = [];
    const unsubscribe = autoSync.onRemoteChange((change) => changes.push(change));

    setVisibility('visible');
    await settle();
    unsubscribe();

    expect(drive.downloads()).toHaveLength(1);
    expect(localTags()).toEqual(['a', 'from-phone']);
    expect(changes).toEqual([{ stars: null, changedKeys: [storage.KEYS.TAGS] }]);
    // A downloaded copy is not uploaded straight back.
    expect(drive.uploads()).toHaveLength(0);
  });

  it("checks with a single request and doesn't re-download its own upload", async () => {
    await startInSync();
    storage.setItem(storage.KEYS.TAGS, ['a', 'b']);
    await settle();
    drive.resetRequests();

    setVisibility('visible');
    await settle();

    expect(drive.requests).toHaveLength(1);
    expect(drive.downloads()).toHaveLength(0);
  });

  it('downloads a document this browser no longer has, even at the version it remembers', async () => {
    await startInSync();
    // Gone here, while what is remembered of Drive's file stayed.
    storage.removeItem(storage.KEYS.TAGS, { fromRemote: true });

    setVisibility('visible');
    await settle();

    expect(localTags()).toEqual(['a']);
  });

  it('keeps an edit made while a download is in flight', async () => {
    await startInSync();
    drive.write('tags.json', ['remote']);
    const release = drive.holdDownloads();

    setVisibility('visible');
    await sleep(10);
    storage.setItem(storage.KEYS.TAGS, ['local-edit']);
    release();
    await settle();

    expect(localTags()).toEqual(['local-edit']);
    expect(drive.read('tags.json')).toEqual(['local-edit']);
  });
});
