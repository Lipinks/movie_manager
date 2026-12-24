import { Fragment, useState, useEffect, useCallback, useRef } from 'react';
import Viewer from './Viewer';
import { deleteImage, fetchOriginal, getGalleryFolderId, listFolder, uploadImage } from './galleryDrive';
import EmptyState from '../common/EmptyState';
import Icon from '../common/Icon';
import PageHeader from '../common/PageHeader';
import ShowMore from '../common/ShowMore';
import { askToConfirm, notify } from '../common/feedback';
import { usePaged } from '../../hooks/usePaged';
import { tileUrl } from '../../utils/driveImage';
import './gallery.css';

const IMAGES_PER_PAGE = 40;

const countOf = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;

// Session-cache helpers for a folder's { folders, images } payload.
const folderCacheKey = (id) => `galleryFolder_${id}`;
const readFolderCache = (id) => {
  const cached = sessionStorage.getItem(folderCacheKey(id));
  return cached ? JSON.parse(cached) : null;
};
const writeFolderCache = (id, data) => {
  sessionStorage.setItem(folderCacheKey(id), JSON.stringify(data));
};

/**
 * A picture in the grid. Prefers Drive's token-free thumbnail (Google caches
 * this aggressively); only when there is none, or it fails to load, does it
 * download the file itself, which is revoked on unmount. Because that is a
 * fallback, a normal grid load makes zero authenticated image requests and
 * avoids 429s.
 */
const TileImage = ({ image }) => {
  const [src, setSrc] = useState(() => tileUrl(image));
  const [failed, setFailed] = useState(false);
  const blobUrl = useRef(null);

  const loadOriginal = useCallback(async () => {
    try {
      blobUrl.current = await fetchOriginal(image.id);
      setSrc(blobUrl.current);
    } catch (err) {
      console.error(`Error loading image ${image.name}:`, err);
      setFailed(true);
    }
  }, [image.id, image.name]);

  const hasThumbnail = Boolean(image.thumbnailLink);
  useEffect(() => {
    if (!hasThumbnail) loadOriginal();
    return () => {
      if (blobUrl.current) URL.revokeObjectURL(blobUrl.current);
      blobUrl.current = null;
    };
  }, [hasThumbnail, loadOriginal]);

  if (failed) return <span className="gallery-tile-missing"><Icon name="image" size={28} strokeWidth={1.5} /></span>;
  if (!src) return <span className="gallery-tile-missing skeleton" />;
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      // The thumbnail failed: fall back to the file itself, once.
      onError={() => !blobUrl.current && loadOriginal()}
    />
  );
};

const Gallery = () => {
  /** The folders from the gallery down to the open one: [{ id, name }]. */
  const [folderPath, setFolderPath] = useState([]);
  /** What is on screen, and the folder it came from. */
  const [contents, setContents] = useState({ folderId: null, folders: [], images: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  /** { done, total } while pictures are being uploaded. */
  const [upload, setUpload] = useState(null);
  /** Index of the picture open in the viewer, or -1. */
  const [viewerIndex, setViewerIndex] = useState(-1);

  const { folders, images } = contents;
  const folder = folderPath[folderPath.length - 1];
  const { visible, remaining, showMore } = usePaged(images, IMAGES_PER_PAGE, folder?.id);

  /** image id -> blob URL of originals downloaded for the viewer. */
  const originalsRef = useRef(new Map());
  useEffect(() => {
    const originals = originalsRef.current;
    return () => {
      originals.forEach((url) => URL.revokeObjectURL(url));
      originals.clear();
    };
  }, []);

  // Clean up stale localStorage keys from old implementation
  useEffect(() => {
    localStorage.removeItem('galleryImages');
    localStorage.removeItem('galleryFolderId');
    localStorage.removeItem('galleryHasLoaded');
  }, []);

  /** Only the last folder asked for is shown, however slowly the others arrive. */
  const lastRequest = useRef(0);

  const loadFolder = useCallback(async (folderId, { fresh = false } = {}) => {
    lastRequest.current += 1;
    const request = lastRequest.current;
    const isCurrent = () => request === lastRequest.current;
    setError(null);

    const cached = fresh ? null : readFolderCache(folderId);
    if (cached) {
      setContents({ folderId, folders: cached.folders || [], images: cached.images || [] });
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const listed = await listFolder(folderId);
      writeFolderCache(folderId, listed);
      if (isCurrent()) setContents({ folderId, ...listed });
    } catch (err) {
      console.error('Error fetching folder contents:', err);
      if (isCurrent()) setError('Failed to load contents. Please try again.');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, []);

  /** Finds the gallery's own folder, then opens it. */
  const openGallery = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let rootId = sessionStorage.getItem('galleryFolderId');
      if (!rootId) {
        rootId = await getGalleryFolderId();
        sessionStorage.setItem('galleryFolderId', rootId);
      }
      setFolderPath([{ id: rootId, name: 'Gallery' }]);
      await loadFolder(rootId);
    } catch (err) {
      console.error('Error opening the gallery:', err);
      setError('Failed to open the gallery. Please try again.');
      setLoading(false);
    }
  }, [loadFolder]);

  // Runs once: it doesn't depend on the token, so a silent token renewal does
  // not reset the user back to the root folder.
  useEffect(() => {
    openGallery();
  }, [openGallery]);

  const refresh = () => (folder ? loadFolder(folder.id, { fresh: true }) : openGallery());

  const openFolder = (path) => {
    setFolderPath(path);
    loadFolder(path[path.length - 1].id);
    window.scrollTo(0, 0);
  };

  /** Change a folder's pictures, on screen (if it is still open) and in the cache. */
  const updateImages = (folderId, change) => {
    const cached = readFolderCache(folderId);
    if (cached) writeFolderCache(folderId, { ...cached, images: change(cached.images || []) });
    setContents((prev) => (prev.folderId === folderId ? { ...prev, images: change(prev.images) } : prev));
  };

  const handleUpload = async (event) => {
    const input = event.target;
    const files = Array.from(input.files);
    const imageFiles = files.filter((file) => file.type.startsWith('image/'));
    input.value = '';

    if (imageFiles.length < files.length) {
      notify(`${countOf(files.length - imageFiles.length, 'file')} skipped: not an image.`, 'error');
    }
    if (!imageFiles.length) return;

    const uploaded = [];
    const failed = [];
    for (const [done, file] of imageFiles.entries()) {
      setUpload({ done, total: imageFiles.length });
      try {
        uploaded.push(await uploadImage(file, folder.id));
      } catch (err) {
        console.error(`Error uploading ${file.name}:`, err);
        failed.push(file.name);
      }
    }
    setUpload(null);

    if (uploaded.length) {
      updateImages(folder.id, (current) => [...uploaded, ...current]);
      notify(`${countOf(uploaded.length, 'image')} uploaded.`);
    }
    if (failed.length) notify(`Failed to upload: ${failed.join(', ')}`, 'error');
  };

  const handleDelete = (image) =>
    askToConfirm({
      title: 'Delete this picture?',
      message: `“${image.name}” will be deleted from Google Drive.`,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await deleteImage(image.id);
          updateImages(folder.id, (current) => current.filter((other) => other.id !== image.id));
          const original = originalsRef.current.get(image.id);
          if (original) {
            URL.revokeObjectURL(original);
            originalsRef.current.delete(image.id);
          }
          setViewerIndex(-1);
        } catch (err) {
          console.error('Error deleting image:', err);
          notify('Failed to delete the picture. Please try again.', 'error');
        }
      },
    });

  const parents = folderPath.slice(0, -1);

  return (
    <main className="page">
      {parents.length > 0 && (
        <nav className="breadcrumb" aria-label="Folders">
          {parents.map((parent, index) => (
            <Fragment key={parent.id}>
              <button type="button" onClick={() => openFolder(folderPath.slice(0, index + 1))}>
                {index === 0 && <Icon name="chevron-left" size={15} />}
                {parent.name}
              </button>
              {index < parents.length - 1 && <span aria-hidden="true">/</span>}
            </Fragment>
          ))}
        </nav>
      )}

      <PageHeader
        title={folder?.name || 'Gallery'}
        count={loading || error ? undefined : images.length}
        actions={
          <>
            <button type="button" className="btn" onClick={refresh} disabled={loading}>
              <Icon name="refresh" size={16} />
              Refresh
            </button>
            {/* A label, so the browser's own file button can stay hidden. */}
            <label className={`btn btn--primary gallery-upload ${upload || !folder ? 'is-disabled' : ''}`.trim()}>
              {upload ? <span className="spinner spinner--small" /> : <Icon name="upload" size={16} />}
              {upload ? `Uploading ${upload.done + 1} of ${upload.total}…` : 'Upload Images'}
              <input type="file" accept="image/*" multiple onChange={handleUpload} disabled={Boolean(upload) || !folder} />
            </label>
          </>
        }
      />

      {error ? (
        <EmptyState icon="alert-triangle" title={error}>
          <button type="button" className="btn" onClick={refresh}>Try Again</button>
        </EmptyState>
      ) : loading ? (
        <div className="gallery-grid" role="status" aria-label="Loading the gallery">
          {Array.from({ length: 12 }, (_, i) => <div key={i} className="gallery-tile skeleton" />)}
        </div>
      ) : (
        <>
          {folders.length > 0 && (
            <div className="gallery-folders">
              {folders.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  className="gallery-folder"
                  onClick={() => openFolder([...folderPath, { id: child.id, name: child.name }])}
                >
                  <Icon name="folder" size={22} strokeWidth={1.7} />
                  <span>{child.name}</span>
                </button>
              ))}
            </div>
          )}

          {images.length > 0 && (
            <div className="gallery-grid">
              {visible.map((image, index) => (
                <button
                  key={image.id}
                  type="button"
                  className="gallery-tile"
                  onClick={() => setViewerIndex(index)}
                  aria-label={`Open ${image.name}`}
                >
                  <TileImage image={image} />
                  <span className="gallery-tile-name">{image.name}</span>
                </button>
              ))}
            </div>
          )}
          <ShowMore remaining={remaining} onShowMore={showMore} />

          {images.length === 0 && folders.length === 0 && (
            <EmptyState
              icon="image"
              title={parents.length > 0 ? 'This folder is empty' : 'No pictures yet'}
              hint="Use “Upload Images” to add some."
            />
          )}
        </>
      )}

      {images[viewerIndex] && (
        <Viewer
          images={images}
          index={viewerIndex}
          onStep={setViewerIndex}
          onClose={() => setViewerIndex(-1)}
          onDelete={handleDelete}
          originals={originalsRef.current}
        />
      )}
    </main>
  );
};

export default Gallery;
