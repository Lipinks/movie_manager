import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Feedback from '../common/feedback';
import * as galleryDrive from './galleryDrive';
import Gallery from './gallery';

jest.mock('./galleryDrive');

const picture = (id) => ({ id, name: `${id}.jpg`, thumbnailLink: `https://example.test/${id}=s220` });
const drive = {
  root: { folders: [{ id: 'trips', name: 'Trips' }], images: ['a', 'b', 'c'].map(picture) },
  trips: { folders: [], images: [picture('beach')] },
  // The gallery folder after it was deleted on Drive and made again.
  remade: { folders: [], images: [picture('new')] },
};

const pictures = () => screen.queryAllByRole('button', { name: /^Open/ }).map((tile) => tile.textContent);

const openGallery = async () => {
  const page = render(
    <MemoryRouter>
      <Gallery />
      <Feedback />
    </MemoryRouter>
  );
  // It can't be pressed while the folder is loading.
  await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled());
  return page;
};

beforeEach(() => {
  sessionStorage.clear();
  galleryDrive.getGalleryFolderId.mockResolvedValue('root');
  galleryDrive.listFolder.mockImplementation(async (id) => drive[id]);
  galleryDrive.deleteImage.mockResolvedValue();
  galleryDrive.uploadImage.mockImplementation(async (file) => picture(file.name.replace('.jpg', '')));
});

it('opens a folder, and goes back up without asking Drive again', async () => {
  await openGallery();
  expect(pictures()).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);

  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Trips' })));
  expect(screen.getByRole('heading', { name: 'Trips' })).toBeInTheDocument();
  expect(pictures()).toEqual(['beach.jpg']);

  const folders = within(screen.getByRole('navigation', { name: 'Folders' }));
  await act(async () => fireEvent.click(folders.getByRole('button', { name: 'Gallery' })));
  expect(pictures()).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
  expect(galleryDrive.listFolder).toHaveBeenCalledTimes(2);
});

it('steps through the pictures with the arrow keys, and closes with Esc', async () => {
  await openGallery();
  fireEvent.click(screen.getByRole('button', { name: 'Open b.jpg' }));
  const press = (key) => fireEvent.keyDown(document.activeElement, { key });

  press('ArrowRight');
  expect(screen.getByRole('dialog', { name: 'c.jpg' })).toHaveTextContent('3 / 3');
  press('ArrowRight'); // the last one
  expect(screen.getByRole('dialog', { name: 'c.jpg' })).toBeInTheDocument();
  press('ArrowLeft');
  expect(screen.getByRole('dialog', { name: 'b.jpg' })).toBeInTheDocument();
  press('Escape');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('deletes the open picture after asking', async () => {
  await openGallery();
  fireEvent.click(screen.getByRole('button', { name: 'Open b.jpg' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete picture' }));
  expect(galleryDrive.deleteImage).not.toHaveBeenCalled();

  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Delete' })));

  expect(galleryDrive.deleteImage).toHaveBeenCalledWith('b');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(pictures()).toEqual(['a.jpg', 'c.jpg']);
});

it('puts uploaded pictures first, and says what was skipped', async () => {
  await openGallery();
  const files = [new File(['x'], 'new.jpg', { type: 'image/jpeg' }), new File(['x'], 'notes.txt', { type: 'text/plain' })];
  await act(async () => fireEvent.change(document.querySelector('input[type=file]'), { target: { files } }));

  expect(galleryDrive.uploadImage).toHaveBeenCalledTimes(1);
  expect(galleryDrive.uploadImage).toHaveBeenCalledWith(files[0], 'root');
  expect(pictures()).toEqual(['new.jpg', 'a.jpg', 'b.jpg', 'c.jpg']);
  expect(screen.getByRole('status')).toHaveTextContent('1 image uploaded.');
  expect(screen.getByRole('alert')).toHaveTextContent('1 file skipped');
});

it('can be tried again when Drive fails', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  galleryDrive.listFolder.mockRejectedValueOnce(new Error('offline'));
  await openGallery();
  expect(screen.getByText('Failed to load contents. Please try again.')).toBeInTheDocument();

  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try Again' })));
  expect(pictures()).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
});

it('looks for the gallery folder again on Refresh, in case it was made anew on Drive', async () => {
  await openGallery();
  galleryDrive.getGalleryFolderId.mockResolvedValue('remade');

  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Refresh' })));

  expect(pictures()).toEqual(['new.jpg']);
});

it('refreshes only the open folder when it is one further down', async () => {
  await openGallery();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Trips' })));

  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Refresh' })));

  expect(galleryDrive.getGalleryFolderId).toHaveBeenCalledTimes(1);
  expect(galleryDrive.listFolder).toHaveBeenLastCalledWith('trips');
});

it('asks Drive again for what was kept for more than an hour', async () => {
  const { unmount } = await openGallery();
  unmount();
  const kept = JSON.parse(sessionStorage.getItem('galleryFolder_root'));
  sessionStorage.setItem('galleryFolder_root', JSON.stringify({ ...kept, savedAt: Date.now() - 2 * 60 * 60 * 1000 }));

  await openGallery();

  // The folder itself is looked for again too, then listed again.
  expect(galleryDrive.getGalleryFolderId).toHaveBeenCalledTimes(2);
  expect(galleryDrive.listFolder).toHaveBeenCalledTimes(2);
});

it('shows a folder whose listing is too big to keep', async () => {
  const full = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
  });
  try {
    await openGallery();
    expect(pictures()).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
    expect(screen.queryByText('Failed to load contents. Please try again.')).toBeNull();
  } finally {
    full.mockRestore();
  }
});
