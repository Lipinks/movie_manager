import { useEffect, useState } from 'react';
import './ThumbnailPreview.css';

/**
 * The picture at `imageUrl`, cropped the way its card will show it.
 *
 * @param {boolean} [portrait]  a star's card is upright; a video's is wide
 */
const ThumbnailPreview = ({ imageUrl, portrait = false, className = '' }) => {
  const [previewError, setPreviewError] = useState(false);
  const thumbnailUrl = (imageUrl || '').trim();

  useEffect(() => {
    setPreviewError(false);
  }, [thumbnailUrl]);

  return (
    <div className={`thumbnail-preview ${portrait ? 'is-portrait' : ''} ${className}`.trim()}>
      {thumbnailUrl && !previewError ? (
        <img src={thumbnailUrl} alt="Thumbnail preview" onError={() => setPreviewError(true)} />
      ) : (
        <span className="field-hint">
          {thumbnailUrl ? 'Unable to load image' : 'Paste a picture’s address to see it here'}
        </span>
      )}
    </div>
  );
};

export default ThumbnailPreview;
