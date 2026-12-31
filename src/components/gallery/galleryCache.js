/**
 * What the Gallery keeps for the length of a visit, in sessionStorage: the id
 * of its folder, and the listing of each folder that was opened, so that going
 * back to one doesn't ask Drive again. The site-wide search reads the listings
 * too (see searchService).
 *
 * It is only a convenience: whatever can't be read or stored (a listing too
 * big for the browser's limit, say) is asked from Drive again.
 */

const ROOT_KEY = 'galleryFolderId';
const FOLDER_PREFIX = 'galleryFolder_';

/**
 * Drive's thumbnail links stop working after a few hours, and a tab can stay
 * open for longer than that. A listing older than this is asked for again.
 */
const MAX_AGE_MS = 60 * 60 * 1000;

const folderKey = (id) => `${FOLDER_PREFIX}${id}`;

const keptKeys = () =>
  Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.key(i)).filter(
    (key) => key === ROOT_KEY || key?.startsWith(FOLDER_PREFIX)
  );

/** @returns {{folders: object[], images: object[]}|null} null when it isn't kept, or is too old */
export const readFolder = (id) => {
  try {
    const kept = JSON.parse(sessionStorage.getItem(folderKey(id)));
    return kept && Date.now() - kept.savedAt < MAX_AGE_MS ? kept : null;
  } catch {
    return null;
  }
};

export const writeFolder = (id, { folders = [], images = [] }) => {
  const listing = JSON.stringify({ folders, images, savedAt: Date.now() });
  try {
    sessionStorage.setItem(folderKey(id), listing);
  } catch {
    // Full. The other folders make room; if that isn't enough, it goes without.
    keptKeys()
      .filter((key) => key !== ROOT_KEY)
      .forEach((key) => sessionStorage.removeItem(key));
    try {
      sessionStorage.setItem(folderKey(id), listing);
    } catch {
      // Listed again the next time it is opened.
    }
  }
};

/** Change the pictures of a kept listing. Its age stays: the links in it are no newer. */
export const updateImages = (id, change) => {
  const kept = readFolder(id);
  if (!kept) return;
  try {
    sessionStorage.setItem(folderKey(id), JSON.stringify({ ...kept, images: change(kept.images || []) }));
  } catch {
    // Better none than one that shows what is no longer so.
    sessionStorage.removeItem(folderKey(id));
  }
};

/**
 * The gallery folder's id, for as long as its listing is kept. After that it
 * is looked up again: the folder may have been deleted on Drive and made anew,
 * which gives it another id.
 */
export const readRootId = () => {
  try {
    const id = sessionStorage.getItem(ROOT_KEY);
    return id && readFolder(id) ? id : null;
  } catch {
    return null;
  }
};

export const writeRootId = (id) => {
  try {
    sessionStorage.setItem(ROOT_KEY, id);
  } catch {
    // Looked up again next time.
  }
};

/** Everything, for a sign-out. */
export const clear = () => {
  try {
    keptKeys().forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // Nothing was kept.
  }
};
