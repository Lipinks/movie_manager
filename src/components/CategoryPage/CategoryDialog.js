import { useState, useMemo, useCallback, useLayoutEffect, useRef } from 'react';
import * as favoritesService from '../../services/favoritesService';
import * as starsService from '../../services/starsService';
import * as tagService from '../../services/tagService';
import EmptyState from '../common/EmptyState';
import Icon from '../common/Icon';
import MediaImage from '../common/MediaImage';
import Modal from '../common/Modal';
import ShowMore from '../common/ShowMore';
import { askToConfirm, notify } from '../common/feedback';
import { usePaged } from '../../hooks/usePaged';
import './CategoryDialog.css';

/** Tiles rendered at first and per "show more" in each list. */
const VIDEOS_PER_PAGE = 50;

/**
 * Category management: un-tag videos, tag more videos, or delete the category
 * outright.
 *
 * Everything here changes only the *relationship* between a video and this
 * category — the tag operations live in favoritesService and never touch a
 * video's other fields, and no code path deletes a video.
 *
 * Videos of a star with this tag are in the category through the star, so
 * they can't be taken out one by one.
 */

const videoKey = (video) => `${video.starName}::${video.id}`;

const count = (number, noun) => `${number} ${noun}${number === 1 ? '' : 's'}`;

const listFormat = new Intl.ListFormat('en-GB');

/** Names the stars, or the first few of them when there are many. */
const nameStars = (stars) => {
  const names = stars.map((star) => star.Name);
  return listFormat.format(names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more stars`] : names);
};

/** A small video tile, for both lists. */
const VideoThumb = ({ video, className = '', children }) => (
  <div className={`media-card category-video ${className}`.trim()}>
    <div className="media-card-image">
      <MediaImage src={video.imageUrl} fallback={(video.name || '?').charAt(0)} />
    </div>
    <div className="category-video-name" title={video.name}>{video.name}</div>
    {children}
  </div>
);

const CategoryDialog = ({ categoryName, onClose, onChanged, onDeleted }) => {
  const [videos, setVideos] = useState(() => favoritesService.listAll());
  const [stars] = useState(() => starsService.withTag(categoryName));
  const [cover, setCover] = useState(() => tagService.getCategoryThumbnail(categoryName));
  const [mode, setMode] = useState('manage'); // or 'add'
  const adding = mode === 'add';
  const [selected, setSelected] = useState(() => new Set());

  // Each list is read from its start, however far down the other one was.
  const topRef = useRef(null);
  useLayoutEffect(() => {
    topRef.current.closest('.modal-scroll').scrollTop = 0;
  }, [mode]);

  const assigned = useMemo(
    () => videos.filter((video) => favoritesService.isInCategory(video, categoryName)),
    [videos, categoryName]
  );
  const available = useMemo(
    () => videos.filter((video) => !favoritesService.isInCategory(video, categoryName)),
    [videos, categoryName]
  );

  // The "add" list holds every video outside this category, which can be
  // thousands, so both lists render a page at a time.
  const assignedPage = usePaged(assigned, VIDEOS_PER_PAGE, mode);
  const availablePage = usePaged(available, VIDEOS_PER_PAGE, mode);

  // A stored pick only counts while a video in this category still uses that
  // picture — if its video was un-tagged the category silently reverts to an
  // automatic cover, so the UI must say so rather than claim one is pinned.
  const pinnedVideo = useMemo(
    () => assigned.find((video) => video.imageUrl && video.imageUrl === cover) || null,
    [assigned, cover]
  );

  /**
   * Run a persistence action, refresh from the store, and say how it went.
   * @returns {boolean} whether it succeeded
   */
  const commit = useCallback(
    (action, successText) => {
      try {
        action();
        setVideos(favoritesService.listAll());
        setCover(tagService.getCategoryThumbnail(categoryName));
        notify(successText);
        onChanged?.();
        return true;
      } catch (error) {
        console.error('[CategoryDialog] Action failed:', error);
        notify(
          error?.message ? `Could not save the change: ${error.message}` : 'Could not save the change.',
          'error'
        );
        return false;
      }
    },
    [onChanged, categoryName]
  );

  const handleSetCover = (video) => {
    commit(
      () => tagService.setCategoryThumbnail(categoryName, video.imageUrl),
      `“${video.name}” is now the cover for ${categoryName}.`
    );
  };

  const handleClearCover = () => {
    commit(
      () => tagService.clearCategoryThumbnail(categoryName),
      `${categoryName} is back to picking its cover automatically.`
    );
  };

  const handleRemoveVideo = (video) => {
    commit(
      () => favoritesService.removeTagFromVideo(video.starName, video.id, categoryName),
      `Removed “${video.name}” from ${categoryName}. The video itself was kept.`
    );
  };

  const handleSaveSelection = () => {
    const picked = available.filter((video) => selected.has(videoKey(video)));
    if (!picked.length) return;

    const ok = commit(
      () => favoritesService.addTagToVideos(picked, categoryName),
      `Added ${count(picked.length, 'video')} to ${categoryName}.`
    );

    if (ok) {
      setSelected(new Set());
      setMode('manage');
    }
  };

  const handleDeleteCategory = () => {
    const tagged = assigned.filter((video) => video.tags.includes(categoryName)).length;
    const users = [tagged && count(tagged, 'video'), stars.length && count(stars.length, 'star')].filter(Boolean);
    const impact = users.length ? `It will be removed from ${users.join(' and ')}.` : 'No videos or stars are using it.';

    askToConfirm({
      title: `Delete the category “${categoryName}”?`,
      message: `${impact}\nThe videos and stars themselves will not be deleted.`,
      confirmLabel: 'Delete',
      onConfirm: () => {
        if (commit(() => tagService.deleteTag(categoryName), `Deleted the category ${categoryName}.`)) {
          onDeleted?.(categoryName);
        }
      },
    });
  };

  const toggleSelected = (video) => {
    const key = videoKey(video);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const cancelSelection = () => {
    setSelected(new Set());
    setMode('manage');
  };

  const manageButtons = (
    <>
      <button type="button" className="btn btn--danger-quiet modal-buttons-start" onClick={handleDeleteCategory}>
        <Icon name="trash" size={15} />
        Delete Category
      </button>
      <button type="button" className="btn btn--primary" onClick={() => setMode('add')}>
        <Icon name="plus" size={16} strokeWidth={2.4} />
        Add Videos
      </button>
    </>
  );

  const addButtons = (
    <>
      <button type="button" className="btn" onClick={cancelSelection}>Cancel</button>
      <button type="button" className="btn btn--primary" onClick={handleSaveSelection} disabled={selected.size === 0}>
        {selected.size === 0 ? 'Add' : `Add ${count(selected.size, 'video')}`}
      </button>
    </>
  );

  const assignedVideos = () => (
    <>
      <p className="category-cover-hint">
        {pinnedVideo ? (
          <>
            The card shows “{pinnedVideo.name}”.
            <button type="button" className="btn btn--text" onClick={handleClearCover}>Use an automatic cover</button>
          </>
        ) : (
          <span>
            The card’s picture is chosen automatically. To choose it yourself, press{' '}
            <Icon name="star" size={13} className="category-cover-icon" /> on a video.
          </span>
        )}
      </p>

      <div className="card-grid card-grid--compact">
        {assignedPage.visible.map((video) => {
          const isCover = pinnedVideo != null && video.imageUrl === pinnedVideo.imageUrl;
          return (
            <VideoThumb key={videoKey(video)} video={video} className={isCover ? 'is-cover' : ''}>
              {isCover && <span className="badge category-cover-badge">Cover</span>}
              <div className="card-actions">
                <button
                  type="button"
                  className="action-btn"
                  onClick={() => (isCover ? handleClearCover() : handleSetCover(video))}
                  disabled={!video.imageUrl}
                  title={
                    !video.imageUrl
                      ? 'This video has no thumbnail'
                      : isCover
                      ? 'Use an automatic cover instead'
                      : `Use as the ${categoryName} cover`
                  }
                  aria-pressed={isCover}
                  aria-label={`Use ${video.name} as the ${categoryName} cover`}
                >
                  <Icon name="star" size={14} />
                </button>
                {video.tags.includes(categoryName) && (
                  <button
                    type="button"
                    className="action-btn delete-btn"
                    onClick={() => handleRemoveVideo(video)}
                    title={`Remove from ${categoryName}`}
                    aria-label={`Remove ${video.name} from ${categoryName}`}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                )}
              </div>
            </VideoThumb>
          );
        })}
      </div>
      <ShowMore remaining={assignedPage.remaining} onShowMore={assignedPage.showMore} />
    </>
  );

  const videosToAdd = () => (
    <>
      <div className="card-grid card-grid--compact">
        {availablePage.visible.map((video) => {
          const isSelected = selected.has(videoKey(video));
          return (
            <label key={videoKey(video)} className={`category-pick ${isSelected ? 'is-selected' : ''}`.trim()}>
              <input type="checkbox" checked={isSelected} onChange={() => toggleSelected(video)} />
              <VideoThumb video={video}>
                <span className="category-pick-mark"><Icon name="check" size={14} strokeWidth={3} /></span>
              </VideoThumb>
            </label>
          );
        })}
      </div>
      <ShowMore remaining={availablePage.remaining} onShowMore={availablePage.showMore} />
    </>
  );

  return (
    <Modal
      title={adding ? `Add videos to ${categoryName}` : `Edit Category: ${categoryName}`}
      className="modal-dialog--wide category-dialog"
      onClose={adding ? cancelSelection : onClose}
      footer={adding ? addButtons : manageButtons}
    >
      <h3 className="category-dialog-section" ref={topRef}>
        {adding ? `Choose the videos (${selected.size} selected)` : `Videos in this category (${assigned.length})`}
      </h3>
      {!adding && stars.length > 0 && (
        <p className="category-stars-hint">Includes every video of {nameStars(stars)}, who {stars.length === 1 ? 'has' : 'have'} this tag.</p>
      )}
      {adding
        ? available.length > 0
          ? videosToAdd()
          : <EmptyState icon="check-circle" title="Every video is already in this category" />
        : assigned.length > 0
        ? assignedVideos()
        : <EmptyState icon="film" title="No videos here yet" hint={`Use “Add Videos” to put some in ${categoryName}.`} />}
    </Modal>
  );
};

export default CategoryDialog;
