import { useState } from 'react';
import Icon from '../common/Icon';
import Modal from '../common/Modal';
import TagEditor from '../common/TagEditor';
import { askToConfirm, notify } from '../common/feedback';
import { undo } from '../common/undo';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import * as favoritesService from '../../services/favoritesService';
import { countOf } from '../../utils/text';

/** Choose the tags to give to the ticked videos. */
const TagDialog = ({ count, tags, onCreateTag, onSave, onCancel }) => {
  const [picked, setPicked] = useState([]);
  const add = (tag) => setPicked((prev) => (prev.includes(tag) ? prev : [...prev, tag]));

  return (
    <Modal
      title={`Add genres to ${countOf(count, 'video')}`}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn btn--primary" onClick={() => onSave(picked)} disabled={!picked.length}>
            {picked.length ? `Add ${countOf(picked.length, 'genre')}` : 'Add genres'}
          </button>
        </>
      }
    >
      <TagEditor
        selectedTags={picked}
        availableTags={tags}
        onAdd={add}
        onRemove={(tag) => setPicked((prev) => prev.filter((other) => other !== tag))}
        onCreate={(typed) => add(onCreateTag?.(typed) || typed)}
      />
    </Modal>
  );
};

/** Choose the star to move the ticked videos to. */
const MoveDialog = ({ count, starOptions, onMove, onCancel }) => {
  const [star, setStar] = useState('');

  return (
    <Modal
      title={`Move ${countOf(count, 'video')}`}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn btn--primary" onClick={() => onMove(star)} disabled={!star}>Move</button>
        </>
      }
    >
      <div className="field-label">To which actor?</div>
      <div className="star-list move-list" role="group" aria-label="Actors">
        {starOptions.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            className={`star-list-item ${star === value ? 'is-active' : ''}`.trim()}
            aria-pressed={star === value}
            onClick={() => setStar(value)}
          >
            <span className="star-list-name">{label}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
};

/**
 * What can be done with the videos that are ticked: a bar over the foot of the
 * page, and the pop-ups it opens. Esc, or the bar's own button, unticks them.
 *
 * @param {object[]} videos   the ticked ones, as the page lists them
 * @param {number}   total    how many the page lists, for "Select all"
 * @param {{value: string, label: string}[]} starOptions  where they can move to
 * @param {string[]} tags     the video tags there are to give
 * @param {(typed: string) => string} onCreateTag
 * @param {Function} onSelectAll
 * @param {Function} onClear
 * @param {Function} onChanged  the videos were changed: read them again, and untick
 */
const VideoSelection = ({ videos, total, starOptions, tags, onCreateTag, onSelectAll, onClear, onChanged }) => {
  const [dialog, setDialog] = useState(null); // 'tag' or 'move'
  useEscapeKey(onClear);

  const count = videos.length;
  const allFavorites = videos.every((video) => video.isFavorite);

  const finish = (message, action) => {
    setDialog(null);
    onChanged();
    notify(message, 'ok', action);
  };

  const toggleFavorite = () => {
    favoritesService.setFavorite(videos, !allFavorites);
    finish(`${countOf(count, 'video')} ${allFavorites ? 'taken out of' : 'added to'} your favourites.`);
  };

  const addTags = (picked) => {
    picked.forEach((tag) => favoritesService.addTagToVideos(videos, tag));
    finish(`Added ${picked.join(', ')} to ${countOf(count, 'video')}.`);
  };

  const move = (star) => {
    const moved = favoritesService.moveMany(videos, star);
    finish(`Moved ${countOf(moved, 'video')} to ${star}.`);
  };

  const remove = () =>
    askToConfirm({
      title: `Delete ${countOf(count, 'video')}?`,
      message: 'They will be removed from their actors.',
      confirmLabel: 'Delete',
      onConfirm: () => {
        const removed = favoritesService.removeMany(videos);
        finish(`Deleted ${countOf(removed.length, 'video')}.`, undo(() => favoritesService.restore(removed)));
      },
    });

  return (
    <>
      <section className="selection-bar" aria-label="Selected videos">
        <button type="button" className="icon-btn" onClick={onClear} aria-label="Clear the selection" title="Clear (Esc)">
          <Icon name="x" size={18} />
        </button>
        <p className="selection-names" role="status">{countOf(count, 'video')} selected</p>
        {count < total && (
          <button type="button" className="btn btn--text" onClick={onSelectAll}>
            Select all {total.toLocaleString()}
          </button>
        )}
        <div className="selection-results">
          <button type="button" className="btn btn--small favorites-toggle" onClick={toggleFavorite} aria-pressed={allFavorites}>
            <Icon name="heart" size={15} />
            {allFavorites ? 'Unfavourite' : 'Favourite'}
          </button>
          <button type="button" className="btn btn--small" onClick={() => setDialog('tag')}>
            <Icon name="tag" size={15} />
            Genres
          </button>
          {starOptions.length > 0 && (
            <button type="button" className="btn btn--small" onClick={() => setDialog('move')}>
              <Icon name="arrow-right" size={15} />
              Move
            </button>
          )}
          <button type="button" className="btn btn--small btn--danger-quiet" onClick={remove}>
            <Icon name="trash" size={15} />
            Delete
          </button>
        </div>
      </section>

      {dialog === 'tag' && (
        <TagDialog count={count} tags={tags} onCreateTag={onCreateTag} onSave={addTags} onCancel={() => setDialog(null)} />
      )}
      {dialog === 'move' && (
        <MoveDialog count={count} starOptions={starOptions} onMove={move} onCancel={() => setDialog(null)} />
      )}
    </>
  );
};

export default VideoSelection;
