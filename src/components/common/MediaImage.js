import { useState } from 'react';

/**
 * A card's picture, filling its frame. When there is no picture, or it fails
 * to load, `fallback` (a letter or two) is shown in its place instead of the
 * browser's broken-image mark.
 *
 * It loads lazily, so only pictures near the screen are downloaded.
 */
const MediaImage = ({ src, alt = '', fallback }) => {
  // The address that failed, not just "failed": a new one gets its own try.
  const [failedSrc, setFailedSrc] = useState(null);

  if (!src || src === failedSrc) {
    return <span className="media-fallback" aria-hidden="true">{fallback}</span>;
  }
  return <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailedSrc(src)} />;
};

export default MediaImage;
