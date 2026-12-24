import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '../common/Icon';
import { fetchOriginal } from './galleryDrive';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useScrollLock } from '../../hooks/useScrollLock';
import { viewerUrl } from '../../utils/driveImage';

/** A swipe shorter than this is a tap or a wobble. */
const SWIPE_PX = 50;

/**
 * The picture in the full-screen viewer: the screen-sized rendition when
 * there is one, otherwise the original file (downloaded with the access
 * token, shown via a blob URL). Downloaded originals are kept in `originals`
 * so stepping back to a picture doesn't download it again; the Gallery
 * revokes them when it unmounts.
 */
const ViewerImage = ({ image, originals }) => {
  const sizedUrl = viewerUrl(image);
  const [src, setSrc] = useState(() => sizedUrl || originals.get(image.id) || null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const loadOriginal = useCallback(async () => {
    const cached = originals.get(image.id);
    if (cached) {
      setSrc(cached);
      return;
    }
    try {
      const url = await fetchOriginal(image.id);
      originals.set(image.id, url);
      setSrc(url);
    } catch (err) {
      console.error('Error loading full image:', err);
      setFailed(true);
    }
  }, [image.id, originals]);

  useEffect(() => {
    if (!src) loadOriginal();
  }, [src, loadOriginal]);

  const handleError = () => {
    // The rendition failed: clearing src makes the effect fetch the original.
    if (src === sizedUrl) setSrc(null);
    else setFailed(true);
  };

  if (failed) return <p>This picture couldn’t be loaded.</p>;

  return (
    <>
      {!loaded && <div className="spinner" role="status" aria-label="Loading picture" />}
      {src && (
        <img src={src} alt={image.name} onLoad={() => setLoaded(true)} onError={handleError} hidden={!loaded} />
      )}
    </>
  );
};

/**
 * One picture over the whole screen. Arrow keys, the side buttons and swiping
 * step through `images`; Esc or a click beside the picture closes it.
 *
 * @param {object[]} images
 * @param {number}   index
 * @param {(index: number) => void} onStep
 * @param {Function} onClose
 * @param {(image: object) => void} onDelete
 * @param {Map<string, string>} originals  see ViewerImage
 */
const Viewer = ({ images, index, onStep, onClose, onDelete, originals }) => {
  const ref = useRef(null);
  const touchStart = useRef(null);
  const image = images[index];
  const hasPrevious = index > 0;
  const hasNext = index < images.length - 1;
  useEscapeKey(onClose);
  useScrollLock();

  useEffect(() => {
    const opener = document.activeElement;
    ref.current.focus({ preventScroll: true });
    return () => opener?.focus?.({ preventScroll: true });
  }, []);

  // Warm the browser cache with the neighbouring pictures, so stepping to the
  // next or previous one shows it straight away.
  useEffect(() => {
    [index - 1, index + 1].forEach((i) => {
      const url = viewerUrl(images[i]);
      if (url) new Image().src = url;
    });
  }, [images, index]);

  const step = (by) => {
    if (by < 0 ? hasPrevious : hasNext) onStep(index + by);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowLeft') step(-1);
    else if (event.key === 'ArrowRight') step(1);
  };

  const handleTouchEnd = (event) => {
    const moved = event.changedTouches[0].clientX - (touchStart.current ?? event.changedTouches[0].clientX);
    touchStart.current = null;
    if (Math.abs(moved) > SWIPE_PX) step(moved > 0 ? -1 : 1);
  };

  return (
    <div
      ref={ref}
      className="viewer"
      role="dialog"
      aria-modal="true"
      aria-label={image.name}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
    >
      <div className="viewer-bar">
        <span className="viewer-name">{image.name}</span>
        <span className="viewer-count">{index + 1} / {images.length}</span>
        <button type="button" className="viewer-btn" onClick={() => onDelete(image)} aria-label="Delete picture" title="Delete">
          <Icon name="trash" size={18} />
        </button>
        <button type="button" className="viewer-btn" onClick={onClose} aria-label="Close" title="Close (Esc)">
          <Icon name="x" size={20} />
        </button>
      </div>

      <div
        className="viewer-stage"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
        onTouchStart={(event) => {
          // Two fingers are a pinch, not a swipe.
          touchStart.current = event.touches.length === 1 ? event.touches[0].clientX : null;
        }}
        onTouchEnd={handleTouchEnd}
      >
        <ViewerImage key={image.id} image={image} originals={originals} />

        {hasPrevious && (
          <button type="button" className="viewer-btn viewer-step is-previous" onClick={() => step(-1)} aria-label="Previous picture">
            <Icon name="chevron-left" size={26} />
          </button>
        )}
        {hasNext && (
          <button type="button" className="viewer-btn viewer-step is-next" onClick={() => step(1)} aria-label="Next picture">
            <Icon name="chevron-right" size={26} />
          </button>
        )}
      </div>
    </div>
  );
};

export default Viewer;
