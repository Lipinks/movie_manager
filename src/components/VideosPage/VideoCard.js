import { memo } from 'react';
import { Link } from 'react-router-dom';
import CopyButton from '../common/CopyButton';
import Icon from '../common/Icon';
import MediaImage from '../common/MediaImage';
import { toHttpUrl } from '../../utils/url';

/**
 * One video. Its name is a link stretched over the whole card (.card-link), so
 * a click anywhere opens the video, and a middle- or Ctrl-click opens it in the
 * background. The star, tags and buttons sit above it and do their own thing.
 *
 * Memoized: a page shows 50 or more of these, so the callbacks passed in must
 * keep their identity between renders.
 *
 * @param {object} video
 * @param {string} [starLabel]  the star's name; left out on the star's own page
 * @param {string[]} selectedTags  the ones the page is filtered by
 * @param {boolean} [isSelected]  ticked, to do something with several at once
 * @param {boolean} [selecting]   some video is ticked: a click anywhere on a
 *                                card then ticks it, instead of opening it
 */
const VideoCard = ({
  video,
  starLabel,
  selectedTags,
  isSelected = false,
  selecting = false,
  onTagClick,
  onEdit,
  onDelete,
  onFavorite,
  onSelect,
}) => {
  // Only a web address becomes a link; one saved without "https://" gets it.
  const url = toHttpUrl(video.url);
  const isFavorite = Boolean(video.isFavorite);

  const tickInstead = (event) => {
    // The circle is a checkbox, and ticks by itself.
    if (event.target.closest('.card-pick')) return;
    event.preventDefault();
    event.stopPropagation();
    onSelect(video);
  };

  return (
    <article
      className={`media-card video-card ${isSelected ? 'is-selected' : ''}`.trim()}
      onClickCapture={selecting ? tickInstead : undefined}
    >
      <div className="media-card-image card-image">
        <MediaImage src={video.imageUrl} fallback={String(video.name ?? '').charAt(0)} />
        {url && (
          <span className="video-play">
            <Icon name="play" size={20} />
          </span>
        )}
        {onSelect && (
          <label className="card-pick" title={isSelected ? undefined : 'Select'}>
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => onSelect(video)}
              aria-label={`Select ${video.name}`}
            />
            <span className="pick-mark">
              <Icon name="check" size={14} strokeWidth={3} />
            </span>
          </label>
        )}
      </div>

      <div className="card-badges">
        {video.videoDuration && <span className="badge">{video.videoDuration}</span>}
        {video.isVPN && <span className="badge badge--vpn">VPN</span>}
      </div>

      <div className="card-content">
        <div className="video-name-row">
          <h3 className="video-name" title={video.name}>
            {url ? (
              <a className="card-link" href={url} target="_blank" rel="noopener noreferrer">
                {video.name}
              </a>
            ) : (
              video.name
            )}
          </h3>
          {onFavorite && (
            <button
              type="button"
              className={`favorite-btn ${isFavorite ? 'is-favorite' : ''}`.trim()}
              onClick={() => onFavorite(video)}
              aria-pressed={isFavorite}
              aria-label={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
              title={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
            >
              <Icon name="heart" size={14} />
            </button>
          )}
          <CopyButton text={video.name} label="video name" />
        </div>

        {starLabel && (
          <Link className="star-name" to={`/actor/${encodeURIComponent(video.starName)}`}>
            {starLabel}
          </Link>
        )}

        {video.tags?.length > 0 && (
          <div className="video-tags">
            {video.tags.map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  className={`video-tag ${active ? 'is-active' : ''}`.trim()}
                  aria-pressed={active}
                  onClick={() => onTagClick(tag)}
                  title={active ? `Stop filtering by ${tag}` : `Filter by ${tag}`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="card-actions">
        <button type="button" className="action-btn edit-btn" onClick={() => onEdit(video)} title="Edit video" aria-label="Edit video">
          <Icon name="edit" size={15} />
        </button>
        <button type="button" className="action-btn delete-btn" onClick={() => onDelete(video)} title="Delete video" aria-label="Delete video">
          <Icon name="trash" size={15} />
        </button>
      </div>
    </article>
  );
};

export default memo(VideoCard);
