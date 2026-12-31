import { getGalleryFolderId } from './galleryDrive';

jest.mock('../../services/authService', () => ({
  withAuth: (apiCall) => apiCall('test-token'),
}));

const respond = (body) => ({ ok: true, status: 200, statusText: '', json: async () => body, text: async () => '' });

/**
 * A Drive with these "gallery" folders: `atTop` in the top of the Drive,
 * `elsewhere` inside other folders.
 */
const installDrive = ({ atTop = [], elsewhere = [] } = {}) => {
  global.fetch = jest.fn(async (rawUrl, options = {}) => {
    if (options.method === 'POST') return respond({ id: 'created' });
    const query = new URL(rawUrl).searchParams.get('q');
    const found = query.includes("'root' in parents") ? atTop : [...atTop, ...elsewhere];
    return respond({ files: found.map((id) => ({ id })) });
  });
};

const creations = () => global.fetch.mock.calls.filter(([, options = {}]) => options.method === 'POST');

afterEach(() => {
  delete global.fetch;
});

describe('getGalleryFolderId', () => {
  it('takes the folder at the top of the Drive before one of that name elsewhere', async () => {
    installDrive({ atTop: ['top'], elsewhere: ['in-another-folder'] });

    expect(await getGalleryFolderId()).toBe('top');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('takes one from elsewhere when there is none at the top', async () => {
    installDrive({ elsewhere: ['in-another-folder'] });

    expect(await getGalleryFolderId()).toBe('in-another-folder');
    expect(creations()).toHaveLength(0);
  });

  it('makes the folder when there is none at all', async () => {
    installDrive();

    expect(await getGalleryFolderId()).toBe('created');
    expect(JSON.parse(creations()[0][1].body)).toMatchObject({ name: 'gallery' });
  });
});
