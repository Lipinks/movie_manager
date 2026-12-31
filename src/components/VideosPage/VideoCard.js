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
 */
const VideoCard = ({ video, starLabel, selectedTags, onTagClick, onEdit, onDelete }) => {
  // Only a web address becomes a link; one saved without "https://" gets it.
  const url = toHttpUrl(video.url);

  return (
    <article className="media-card video-card">
      <div className="media-card-image card-image">
        <MediaImage src={video.imageUrl} fallback={String(video.name ?? '').charAt(0)} />
        {url && (
          <span className="video-play">
            <Icon name="play" size={20} />
          </span>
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
          <CopyButton text={video.name} label="video name" />
        </div>

        {starLabel && (
          <Link className="star-name" to={`/star/${encodeURIComponent(video.starName)}`}>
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
