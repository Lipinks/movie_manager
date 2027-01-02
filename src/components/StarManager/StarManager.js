import { useState, useMemo, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddStarDialog from './AddStarDialog/AddStarDialog';
import EmptyState from '../common/EmptyState';
import Icon from '../common/Icon';
import MediaImage from '../common/MediaImage';
import PageHeader from '../common/PageHeader';
import TagFilter from '../common/TagFilter';
import { askToConfirm, notify } from '../common/feedback';
import { undo } from '../common/undo';
import { HeaderPageActions } from '../Header/headerSlot';
import { useFilters } from '../../hooks/useFilters';
import * as favoritesService from '../../services/favoritesService';
import * as starsService from '../../services/starsService';
import { toStarKey, isSameStar } from '../../utils/starName';
import { bestMatchFirst, matchesTags } from '../../utils/tags';
import { countOf } from '../../utils/text';
import { arrangeStars, getStarOrder, shuffleStarOrder, sortStarOrderByName } from './starOrder';

/** Up to two initials, for a star whose photo can't be shown. */
const initialsOf = (name) =>
  String(name ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');

const starPath = (star) => `/actor/${encodeURIComponent(toStarKey(star.Name))}`;

const tagsOf = ({ star }) => starsService.getTags(star);

/** One star in the grid. The whole card opens the star, except its delete button. */
const StarCard = ({ star, onDelete }) => (
  <div className="media-card cover-card cover-card--upright">
    <div className="media-card-image">
      <MediaImage src={star.Image_Link} fallback={initialsOf(star.Name)} />
    </div>
    <h2 className="cover-card-name">
      <Link to={starPath(star)} className="card-link">{star.Name}</Link>
    </h2>
    <div className="card-actions">
      <button
        type="button"
        onClick={onDelete}
        className="action-btn delete-btn"
        aria-label={`Delete ${star.Name}`}
        title="Delete actor"
      >
        <Icon name="trash" size={15} />
      </button>
    </div>
  </div>
);

const StarManager = ({ updateStarDetails, stars }) => {
  const navigate = useNavigate();
  const [showAddStar, setShowAddStar] = useState(false);

  // A star's Name is NOT guaranteed unique — nothing enforced it before the
  // add dialog gained its duplicate check, and older data can still carry
  // repeats. So Name cannot be the React key: reordering a list that has
  // duplicate keys makes React clone and drop cards (the grid visibly grew
  // 6 → 13 cards on repeated shuffles). Pair each star with its position in
  // the canonical array instead — unique, and it stays attached to the star
  // as the display order changes.
  const keyedStars = useMemo(
    () => stars.map((star, index) => ({ star, index, key: `${index}:${star?.Name ?? ''}` })),
    [stars]
  );

  // Display order only: random when the site opens, then kept for the visit
  // (see starOrder.js). `stars` itself is never reordered, so nothing is
  // persisted and add/delete/fetch keep working against the real list.
  const [order, setOrder] = useState(getStarOrder);

  // Set by the filter beside the title, and by links from the Categories page.
  const { tags, toggleTag, clearTags, matchAll, setMatchAll } = useFilters();
  const starTags = useMemo(() => keyedStars.flatMap(tagsOf), [keyedStars]);
  const displayStars = useMemo(() => {
    const matching = keyedStars.filter((entry) => matchesTags(tagsOf(entry), tags, matchAll));
    const arranged = arrangeStars(matching, order);
    return tags.length > 1 && order.mode === 'random' ? bestMatchFirst(arranged, tagsOf, tags) : arranged;
  }, [keyedStars, tags, matchAll, order]);

  const needsAll = matchAll && tags.length > 1;

  const handleSave = (newStar) => {
    updateStarDetails([...stars, newStar]);
    setShowAddStar(false);
    // Straight to the new star's page, ready to add their videos.
    navigate(starPath(newStar));
  };

  // The roster as it is when a question is answered, which is later than when
  // it was asked: a change from another device can come in between.
  const latestStars = useRef(stars);
  useEffect(() => {
    latestStars.current = stars;
  });

  const deleteStar = (star) => {
    // The same record is looked for, not the name, which more than one star
    // can have, nor the position, which the change may have moved.
    const roster = latestStars.current;
    const record = JSON.stringify(star);
    const at = roster.findIndex((other) => other === star || JSON.stringify(other) === record);
    if (at === -1) {
      notify(`${star.Name} was changed or deleted in the meantime, so nothing was deleted now.`, 'error');
      return;
    }
    const remaining = roster.filter((_, i) => i !== at);
    updateStarDetails(remaining);

    // Videos are filed under the star's name, so a same-named star that is
    // still in the roster would lose its videos too. Only clear the bucket
    // once no star is using that name any more.
    const videos = remaining.some((s) => isSameStar(s.Name, star.Name)) ? [] : favoritesService.removeStar(star.Name);

    // Undo goes through the services: by then another page may be open.
    const putBack = () => {
      const now = starsService.getStars();
      if (!now.some((other) => JSON.stringify(other) === record)) starsService.saveStars([...now, star]);
      favoritesService.restore(videos);
    };
    notify(`Deleted ${star.Name}${videos.length ? ` and their ${countOf(videos.length, 'video')}` : ''}.`, 'ok', undo(putBack));
  };

  const handleDelete = (entry) =>
    askToConfirm({
      title: `Delete ${entry.star.Name}?`,
      message: 'Their videos will be removed too.',
      confirmLabel: 'Delete',
      onConfirm: () => deleteStar(entry.star),
    });

  return (
    <main className="page">
      <PageHeader
        title="Actors"
        count={displayStars.length}
        actions={
          // Shown in the header while this page is open; on phones, here.
          <HeaderPageActions>
            <button
              type="button"
              className="header-btn header-btn--primary"
              onClick={() => setShowAddStar(true)}
              aria-label="Add actor"
              data-tooltip="Add actor"
            >
              <Icon name="user-plus" />
            </button>
            <button
              type="button"
              className="header-btn"
              onClick={() => setOrder(shuffleStarOrder())}
              aria-label="Shuffle actors"
              data-tooltip="Shuffle"
            >
              <Icon name="shuffle" />
            </button>
            <button
              type="button"
              className="header-btn"
              onClick={() => setOrder(sortStarOrderByName())}
              aria-label="Sort actors alphabetically"
              data-tooltip="Sort A–Z"
            >
              <Icon name="sort" />
            </button>
          </HeaderPageActions>
        }
      >
        <TagFilter
          options={starTags}
          tags={tags}
          onToggle={toggleTag}
          onClear={clearTags}
          matchAll={matchAll}
          onMatchAll={setMatchAll}
        />
      </PageHeader>

      {stars.length === 0 ? (
        <EmptyState
          icon="star"
          title="No actors yet"
          hint="Add your first actor, or bring in your saved data with “Fetch from Drive” in the menu at the top right."
        >
          <button type="button" className="btn btn--primary" onClick={() => setShowAddStar(true)}>
            Add your first actor
          </button>
        </EmptyState>
      ) : displayStars.length === 0 ? (
        <EmptyState
          icon="search"
          title={needsAll ? 'No actor has all of these genres' : 'No actors here'}
          hint="Remove a filter above to see more."
        >
          {needsAll && (
            <button type="button" className="btn" onClick={() => setMatchAll(false)}>
              Show actors with any of the genres
            </button>
          )}
        </EmptyState>
      ) : (
        <div className="card-grid card-grid--upright">
          {displayStars.map((entry) => (
            <StarCard key={entry.key} star={entry.star} onDelete={() => handleDelete(entry)} />
          ))}
        </div>
      )}

      {showAddStar && (
        <AddStarDialog
          onSave={handleSave}
          onCancel={() => setShowAddStar(false)}
          isDuplicateName={(name) => starsService.exists(stars, name)}
        />
      )}
    </main>
  );
};

export default StarManager;
