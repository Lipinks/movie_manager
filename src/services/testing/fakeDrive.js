/**
 * In-memory stand-in for the Google Drive endpoints the sync code calls, for
 * tests. Files hold parsed JSON, and every write bumps a fake modifiedTime the
 * way Drive does. Install with `global.fetch = jest.fn(drive.handle)`.
 */

/** The mark the app puts on its own files (see driveSyncService). */
const APP_MARK = { movieManager: 'document' };

/** jsdom 16 has no Blob.text(), so read blobs the old way. */
const readBlobText = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: '',
  json: async () => body,
  text: async () => JSON.stringify(body),
});

export const createFakeDrive = () => {
  const files = new Map();
  const requests = [];
  /** Names of files whose download or upload should fail with HTTP 500. */
  const failingNames = new Set();
  let clock = 0;
  let nextId = 1;
  let downloadGate = null;

  const stamp = () => new Date(Date.UTC(2026, 0, 1) + (clock += 1) * 1000).toISOString();
  const meta = (file) => ({
    id: file.id,
    name: file.name,
    modifiedTime: file.modifiedTime,
    ...(file.appProperties && { appProperties: file.appProperties }),
  });
  /** As Drive lists them: the newest first. */
  const newestFirst = () => [...files.values()].sort((a, b) => (a.modifiedTime < b.modifiedTime ? 1 : -1));
  const byName = (name) => newestFirst().find((file) => file.name === name);

  /**
   * Put a new file on Drive, beside any other of its name.
   * @param {{marked?: boolean}} [options]  marked: one of the app's own, as the
   *        app makes them now; otherwise one from before the mark existed, or
   *        another program's
   */
  const add = (name, content, { marked = true } = {}) => {
    const file = { id: `file${nextId++}`, name, content, modifiedTime: stamp() };
    if (marked) file.appProperties = APP_MARK;
    files.set(file.id, file);
    return file;
  };

  /** Create or replace a file, as another device would. */
  const write = (name, content, options) => {
    const existing = byName(name);
    if (!existing) return add(name, content, options);
    existing.content = content;
    existing.modifiedTime = stamp();
    return existing;
  };

  const handle = async (rawUrl, options = {}) => {
    const url = new URL(rawUrl);
    const method = options.method || 'GET';
    requests.push({ method, url });

    if (method === 'GET' && url.pathname === '/drive/v3/files') {
      return jsonResponse({ files: newestFirst().map(meta) });
    }

    // A change to what Drive knows about a file: here, the app's mark.
    const details = url.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
    if (method === 'PATCH' && details) {
      const file = files.get(details[1]);
      if (!file) return jsonResponse({ error: 'not found' }, 404);
      const { appProperties } = JSON.parse(options.body);
      file.appProperties = { ...file.appProperties, ...appProperties };
      file.modifiedTime = stamp();
      return jsonResponse({ id: file.id });
    }

    const download = url.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
    if (method === 'GET' && download) {
      if (downloadGate) await downloadGate;
      const file = files.get(download[1]);
      if (!file) return jsonResponse({}, 404);
      if (failingNames.has(file.name)) return jsonResponse({ error: 'boom' }, 500);
      return jsonResponse(file.content);
    }

    const update = url.pathname.match(/^\/upload\/drive\/v3\/files\/([^/]+)$/);
    if (method === 'PATCH' && update) {
      const file = files.get(update[1]);
      if (!file) return jsonResponse({ error: 'not found' }, 404);
      if (failingNames.has(file.name)) return jsonResponse({ error: 'boom' }, 500);
      const text = await readBlobText(options.body);
      requests[requests.length - 1].body = text;
      file.content = JSON.parse(text);
      file.modifiedTime = stamp();
      return jsonResponse(meta(file));
    }

    if (method === 'POST' && url.pathname === '/upload/drive/v3/files') {
      const { name, appProperties } = JSON.parse(await readBlobText(options.body.get('metadata')));
      if (failingNames.has(name)) return jsonResponse({ error: 'boom' }, 500);
      const text = await readBlobText(options.body.get('file'));
      requests[requests.length - 1].body = text;
      return jsonResponse(meta(add(name, JSON.parse(text), { marked: Boolean(appProperties) })));
    }

    return jsonResponse({ error: `unexpected ${method} ${url.pathname}` }, 400);
  };

  return {
    handle,
    add,
    write,
    /** Delete a file, as if removed from Drive by hand. */
    remove: (name) => files.delete(byName(name)?.id),
    /** What the newest file of that name holds. */
    read: (name) => byName(name)?.content,
    /** The files of that name, newest first: { id, content, marked }. */
    named: (name) =>
      newestFirst()
        .filter((file) => file.name === name)
        .map((file) => ({ id: file.id, content: file.content, marked: Boolean(file.appProperties) })),
    failingNames,
    requests,
    downloads: () => requests.filter((r) => r.method === 'GET' && r.url.searchParams.get('alt') === 'media'),
    uploads: () => requests.filter((r) => r.url.pathname.startsWith('/upload/')),
    marks: () => requests.filter((r) => r.method === 'PATCH' && r.url.pathname.startsWith('/drive/')),
    resetRequests: () => {
      requests.length = 0;
    },
    /** Make downloads wait until the returned function is called. */
    holdDownloads: () => {
      let release;
      downloadGate = new Promise((resolve) => {
        release = resolve;
      });
      return () => {
        downloadGate = null;
        release();
      };
    },
  };
};
