import { driveFetch, driveJson, DRIVE_API, UPLOAD_API } from '../../services/driveService';
import { withAuth } from '../../services/authService';

/**
 * The gallery's requests to Google Drive.
 *
 * Every call goes through withAuth, so an access token that has expired
 * (they last about an hour) is renewed silently, or the session ends and the
 * app returns to the login screen, instead of the gallery failing with a 401.
 */
const authedDriveJson = (url, options) => withAuth((token) => driveJson(url, { ...options, token }));
const authedDriveFetch = (url, options) => withAuth((token) => driveFetch(url, { ...options, token }));

const FOLDER_TYPE = 'application/vnd.google-apps.folder';
const IMAGE_FIELDS = 'id,name,mimeType,thumbnailLink,createdTime';

/**
 * Every file matching a Drive query, following nextPageToken. A single
 * request returns at most 1,000 files (folders defaulted to just 100), so a
 * bigger folder used to be silently cut off.
 */
const listAllFiles = async ({ q, fields, orderBy }) => {
  const files = [];
  let pageToken = null;
  do {
    const params = new URLSearchParams({ q, fields: `nextPageToken,files(${fields})`, orderBy, pageSize: '1000' });
    if (pageToken) params.set('pageToken', pageToken);
    const data = await authedDriveJson(`${DRIVE_API}/files?${params}`);
    files.push(...(data.files || []));
    pageToken = data.nextPageToken || null;
  } while (pageToken);
  return files;
};

/** The folders called "gallery", oldest first. `where` narrows the search. */
const findGalleryFolders = (where = '') =>
  authedDriveJson(
    `${DRIVE_API}/files?${new URLSearchParams({
      q: `name = 'gallery' and mimeType = '${FOLDER_TYPE}' and trashed = false${where}`,
      fields: 'files(id)',
      orderBy: 'createdTime',
    })}`
  );

/**
 * The id of the "gallery" folder, which is created the first time. The one at
 * the top of the Drive, where it is created, comes before any other folder of
 * that name; one from elsewhere is used only when there is none at the top.
 */
export const getGalleryFolderId = async () => {
  const atTop = await findGalleryFolders(" and 'root' in parents");
  const found = atTop.files?.[0] || (await findGalleryFolders()).files?.[0];
  if (found) return found.id;

  const created = await authedDriveJson(`${DRIVE_API}/files`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'gallery', mimeType: FOLDER_TYPE }),
  });
  return created.id;
};

/** @returns {Promise<{folders: object[], images: object[]}>} newest pictures first */
export const listFolder = async (folderId) => {
  const [folders, images] = await Promise.all([
    listAllFiles({
      q: `'${folderId}' in parents and mimeType='${FOLDER_TYPE}' and trashed=false`,
      fields: 'id,name',
      orderBy: 'name',
    }),
    listAllFiles({
      q: `'${folderId}' in parents and (mimeType contains 'image/') and trashed=false`,
      fields: IMAGE_FIELDS,
      orderBy: 'createdTime desc',
    }),
  ]);
  return { folders, images };
};

/** Puts one picture into a folder; returns its Drive file. */
export const uploadImage = (file, folderId) => {
  const formData = new FormData();
  formData.append(
    'metadata',
    new Blob([JSON.stringify({ name: file.name, parents: [folderId] })], { type: 'application/json' })
  );
  formData.append('file', file);
  return authedDriveJson(`${UPLOAD_API}/files?uploadType=multipart&fields=${IMAGE_FIELDS}`, {
    method: 'POST',
    body: formData,
  });
};

export const deleteImage = (id) => authedDriveFetch(`${DRIVE_API}/files/${id}`, { method: 'DELETE' });

/**
 * Downloads a picture's own file, for when Drive has no usable thumbnail. The
 * token goes in a header, so it is never placed in an <img> address.
 * @returns {Promise<string>} a blob URL; the caller revokes it
 */
export const fetchOriginal = async (id) => {
  const response = await authedDriveFetch(`${DRIVE_API}/files/${id}?alt=media`);
  return URL.createObjectURL(await response.blob());
};
