import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import './VideosPage.css';
import SidebarSection from './SidebarSection';
import VideoCard from './VideoCard';
import VideoDialog from '../common/VideoDialog';
import CopyButton from '../common/CopyButton';
import Dropdown from '../common/Dropdown';
import EmptyState from '../common/EmptyState';
import Icon from '../common/Icon';
import MediaImage from '../common/MediaImage';
import PageHeader from '../common/PageHeader';
import ShowMore from '../common/ShowMore';
import { askToConfirm } from '../common/feedback';
import { usePaged } from '../../hooks/usePaged';
import * as favoritesService from '../../services/favoritesService';
import * as starsService from '../../services/starsService';
import * as tagService from '../../services/tagService';
import { toStarKey, toDisplayName, isSameStar } from '../../utils/starName';
import { orderByRank } from '../../utils/randomOrder';
import { useRemoteRefresh } from '../../hooks/useRemoteRefresh';
import { videoMatches } from '../../services/searchService';
// The Data Base value is user-entered, so it is only rendered as a link once
// confirmed to be http(s) — this keeps a pasted `javascript:` value inert.
import { isHttpUrl } from '../../utils/url';

const sortOptions = [
  { value: '', label: 'None' },
  { value: 'creation', label: 'Creation Time' },
  { value: 'modification', label: 'Modified Time' },
];

const orderOptions = [
  { value: 'new', label: 'Newest First' },
  { value: 'old', label: 'Oldest First' },
];

const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' });

/** A star's tags, ignoring anything malformed in older data. */
const tagList = (tags) => (Array.isArray(tags) ? tags.filter((tag) => typeof tag === 'string' && tag.trim()) : []);

/** Cards rendered at first and per "show more"; the rest load as you scroll. */
const VIDEOS_PER_PAGE = 50;

// Hidden for now. Flip to true to bring the sidebar star search back — the
// filtering logic below stays wired up so nothing else has to change.
const SHOW_STAR_SEARCH = false;

const videoKey = (video) => `${video.starName}-${video.id}`;

/**
 * The Videos page's random order: new each time the site is opened, then kept
 * until it is reloaded, so leaving the page and coming back finds the videos
 * where they were.
 */
let visitRanks = new Map();

/** Something the list is filtered by; clicking it takes the filter away. */
const FilterChip = ({ children, clearLabel, onClear }) => (
  <button type="button" className="chip is-active" onClick={onClear} aria-label={clearLabel} title={clearLabel}>
    <span className="chip-text">{children}</span>
    <Icon name="x" size={14} strokeWidth={2.5} />
  </button>
);

/**
 * Video browser, used both as the standalone /videos page (starName === '')
 * and embedded in a star's page (starName set). All reads and writes go
 * through favoritesService so the storage shape lives in exactly one place.
 */
const VideosPage = ({
  starName = '',
  starImage,
  starDataBase,
  starTags,
  dataVersion = 0,
  onEditStar,
  sidebarExtra = null, // shown in the sidebar, under the controls
}) => {
  const isMainVideosTab = starName === '';

  // Bumped when something stored has changed, so it is read again.
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((n) => n + 1), []);
  useRemoteRefresh(reload);

  const { videos, availableTags, roster } = useMemo(
    () => ({
      videos: isMainVideosTab ? favoritesService.listAll() : favoritesService.listForStar(starName),
      availableTags: tagService.getTags(),
      // Every star, so those without videos are in the sidebar and the star
      // pickers too.
      roster: starsService.getStars(),
    }),
    // `dataVersion` is the star page's own `version`: it changes when that page
    // edits these videos (a star's tags carried over to all of them, say).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isMainVideosTab, starName, version, dataVersion]
  );

  // What is shown lives in the URL (?tag=…&sort=…). So the sidebar, the tags
  // on a card and links from other pages all work the same way, and going back
  // to this page finds it as it was left.
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedTag = searchParams.get('tag') || '';
  // Text from the site-wide search's "See all videos" (?q=…).
  const textQuery = searchParams.get('q') || '';
  const selectedStar = (isMainVideosTab && searchParams.get('star')) || '';
  const selectedSort = sortOptions.find(({ value }) => value === searchParams.get('sort'))?.value || '';
  const selectedOrder = searchParams.get('order') === 'old' ? 'old' : 'new';

  // Uses the functional form so this callback does not depend on `searchParams`.
  // Depending on it would give the callback a new identity on every URL change,
  // which defeats the memo on every card in the grid.
  const setUrlFilter = useCallback(
    (name, value) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) next.set(name, value);
          else next.delete(name);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );
  const setSelectedTag = useCallback((tag) => setUrlFilter('tag', tag), [setUrlFilter]);
  const setSelectedStar = (star) => setUrlFilter('star', star);

  // Set by the Shuffle button, for the page it was pressed on: a star's page
  // lists videos in the order they were added until then, while the Videos
  // page is random from the start.
  const [shuffled, setShuffled] = useState({ page: null, ranks: null });
  const pageRanks = isMainVideosTab ? visitRanks : null;
  const ranks = shuffled.page === starName ? shuffled.ranks : pageRanks;

  const [starSearch, setStarSearch] = useState('');

  const [editingVideo, setEditingVideo] = useState(null);
  const [showAddVideo, setShowAddVideo] = useState(false);

  /* ---------------------------------------------------------------- *
   * Derived data
   * ---------------------------------------------------------------- */

  const videoCountByStar = useMemo(
    () =>
      videos.reduce((counts, video) => {
        counts[video.starName] = (counts[video.starName] || 0) + 1;
        return counts;
      }, {}),
    [videos]
  );

  // Roster first, then any star that still owns videos but has left the
  // roster, so no video can become unreachable.
  const starNames = useMemo(() => {
    const names = new Set(roster.map((star) => toStarKey(star.Name)));
    videos.forEach((video) => names.add(video.starName));
    return [...names].sort(byName);
  }, [roster, videos]);

  /** Videos are filed under a lowercased name; this is how the star spells it. */
  const displayNames = useMemo(
    () => new Map(roster.map((star) => [toStarKey(star.Name), star.Name])),
    [roster]
  );
  const displayName = (key) => displayNames.get(key) || toDisplayName(key);

  const filteredStarNames = useMemo(() => {
    const query = SHOW_STAR_SEARCH ? starSearch.trim().toLowerCase() : '';
    return query ? starNames.filter((name) => name.includes(query)) : starNames;
  }, [starNames, starSearch]);

  const filterOptions = useMemo(
    () => [{ value: '', label: 'All Categories' }, ...availableTags.map((tag) => ({ value: tag, label: tag }))],
    [availableTags]
  );

  const starSelectOptions = useMemo(
    () => roster.map((star) => ({ value: star.Name, label: star.Name })),
    [roster]
  );

  // New videos start with their star's tags (see VideoDialog).
  const ownTags = useMemo(() => tagList(starTags), [starTags]);
  // Read when asked: on a star's page their tags can be edited while this
  // page is open, which `roster` here doesn't follow.
  const starTagsFor = useCallback(
    (name) => tagList(starsService.findByName(starsService.getStars(), name)?.Tags),
    []
  );

  const filteredFavorites = useMemo(() => {
    let result = videos;

    if (isMainVideosTab && selectedStar) {
      result = result.filter((favorite) => favorite.starName === selectedStar);
    }
    if (selectedTag) {
      result = result.filter((favorite) => favorite.tags?.includes(selectedTag));
    }
    if (textQuery) {
      result = result.filter((favorite) => videoMatches(favorite, textQuery));
    }
    if (selectedSort) {
      result = [...result].sort((a, b) => {
        const dateA = new Date(selectedSort === 'creation' ? a.creation : a.modification) || 0;
        const dateB = new Date(selectedSort === 'creation' ? b.creation : b.modification) || 0;
        return selectedOrder === 'new' ? dateB - dateA : dateA - dateB;
      });
    } else if (ranks) {
      result = orderByRank(result, videoKey, ranks);
    }

    return result;
  }, [videos, isMainVideosTab, selectedStar, selectedTag, textQuery, selectedSort, selectedOrder, ranks]);

  // Render a page of cards at a time. Changing what is shown starts again
  // from the first page; edits, deletes and shuffles keep the current length.
  const filters = [selectedStar, selectedTag, textQuery, selectedSort, selectedOrder].join('|');
  const {
    visible: visibleFavorites,
    remaining: hiddenCount,
    showMore,
  } = usePaged(filteredFavorites, VIDEOS_PER_PAGE, `${starName}|${filters}`);

  // A different list is read from its start, however far down the last one was.
  const shownFilters = useRef(filters);
  useEffect(() => {
    if (shownFilters.current === filters) return;
    shownFilters.current = filters;
    window.scrollTo(0, 0);
  }, [filters]);

  /* ---------------------------------------------------------------- *
   * Mutations
   * ---------------------------------------------------------------- */

  const handleCreateTag = (tag) => {
    tagService.addTag(tag);
    reload();
  };

  const handleAddVideo = (video) => {
    const { starName: pickedStar, ...fields } = video;
    favoritesService.add(isMainVideosTab ? pickedStar : starName, fields);
    setShowAddVideo(false);
    reload();
  };

  const handleUpdateVideo = (video) => {
    favoritesService.update(editingVideo.starName, editingVideo.id, video);
    setEditingVideo(null);
    reload();
  };

  const handleMoveVideo = (video, toStar) => {
    const moved = favoritesService.move(editingVideo.starName, editingVideo.id, toStar, video);
    // Keep its place in a random order, so it doesn't seem to vanish.
    const rank = ranks?.get(videoKey(editingVideo));
    if (moved && rank !== undefined) ranks.set(videoKey(moved), rank);
    setEditingVideo(null);
    reload();
  };

  // Stable identities matter here: VideoCard is memoized, and a fresh arrow
  // per card per render made every card re-render on any state change at all.
  const handleDeleteVideo = useCallback(
    (video) =>
      askToConfirm({
        title: 'Delete this video?',
        message: `“${video.name}” will be removed. This can't be undone.`,
        confirmLabel: 'Delete',
        onConfirm: () => {
          favoritesService.remove(video.starName, video.id);
          reload();
        },
      }),
    [reload]
  );

  const handleShuffle = () => {
    const fresh = new Map();
    if (isMainVideosTab) visitRanks = fresh;
    setShuffled({ page: starName, ranks: fresh });
    // A date sort would hide the shuffle.
    setUrlFilter('sort', '');
    window.scrollTo(0, 0);
  };

  /* ---------------------------------------------------------------- *
   * Render
   * ---------------------------------------------------------------- */

  // Every video belongs to a star, so there has to be one to choose.
  const needsStar = isMainVideosTab && roster.length === 0;

  const addVideoButton = (
    <button
      type="button"
      className="btn btn--primary sidebar-add"
      onClick={() => setShowAddVideo(true)}
      disabled={needsStar}
      title={needsStar ? 'Add a star first' : undefined}
    >
      <Icon name="plus" size={17} strokeWidth={2.4} />
      Add Video
    </button>
  );

  const starProfile = () => (
    <div className="star-profile">
      <div className="star-photo">
        <MediaImage src={starImage} alt={starName} fallback={starName.charAt(0)} />
      </div>
      <div className="star-profile-text">
        <div className="star-profile-name">
          <h1>{starName}</h1>
          <CopyButton text={starName} label="star name" />
        </div>
        {ownTags.length > 0 && (
          <div className="star-profile-tags" aria-label={`${starName}'s tags`}>
            {ownTags.map((tag) => (
              <button
                key={tag}
                type="button"
                className={`chip ${selectedTag === tag ? 'is-active' : ''}`.trim()}
                aria-pressed={selectedTag === tag}
                onClick={() => setSelectedTag(selectedTag === tag ? '' : tag)}
                title={`Show ${starName}'s ${tag} videos`}
              >
                <span className="chip-text">{tag}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="star-profile-actions">
        {addVideoButton}
        <button type="button" className="btn" onClick={onEditStar}>
          <Icon name="edit" size={15} />
          Edit Star
        </button>
        {isHttpUrl(starDataBase) && (
          <a
            className="btn"
            href={starDataBase.trim()}
            target="_blank"
            rel="noopener noreferrer"
            title={starDataBase.trim()}
          >
            <Icon name="database" size={15} />
            Data Base
          </a>
        )}
      </div>
    </div>
  );

  const starList = () => (
    <SidebarSection title="Stars" count={starNames.length} closeWhen={selectedStar}>
      {SHOW_STAR_SEARCH && (
        <input
          type="search"
          className="input"
          placeholder="Search stars..."
          aria-label="Search stars"
          value={starSearch}
          onChange={(e) => setStarSearch(e.target.value)}
        />
      )}
      <div className="star-list">
        {['', ...filteredStarNames].map((name) => {
          const active = selectedStar === name;
          return (
            <button
              key={name}
              type="button"
              className={`star-list-item ${active ? 'is-active' : ''}`.trim()}
              aria-pressed={active}
              onClick={() => setSelectedStar(active ? '' : name)}
            >
              <span className="star-list-name">{name ? displayName(name) : 'All Stars'}</span>
              <span className="star-list-count">{name ? videoCountByStar[name] || 0 : videos.length}</span>
            </button>
          );
        })}
      </div>
    </SidebarSection>
  );

  const nothingFound = () => {
    if (videos.length === 0 && needsStar) {
      return (
        <EmptyState icon="film" title="No videos yet" hint="Add a star first, then their videos.">
          <Link className="btn btn--primary" to="/">Go to Stars</Link>
        </EmptyState>
      );
    }
    if (videos.length === 0) {
      return (
        <EmptyState icon="film" title="No videos yet" hint="The ones you add will be listed here.">
          <button type="button" className="btn btn--primary" onClick={() => setShowAddVideo(true)}>
            Add your first video
          </button>
        </EmptyState>
      );
    }
    return (
      <EmptyState
        icon="search"
        title={textQuery ? `No videos match “${textQuery}”` : 'No videos here'}
        hint="Remove a filter above to see more."
      />
    );
  };

  return (
    <main className="videos-page">
      <aside className={`sidebar ${isMainVideosTab ? 'sidebar--videos' : 'sidebar--star'}`}>
        {isMainVideosTab ? addVideoButton : starProfile()}

        <SidebarSection
          title="Controls"
          action={
            <button type="button" className="btn btn--text" onClick={handleShuffle} title="Shuffle videos">
              <Icon name="shuffle" size={15} />
              Shuffle
            </button>
          }
        >
          <Dropdown label="Category" value={selectedTag} options={filterOptions} onSelect={setSelectedTag} />
          <Dropdown label="Sort by" value={selectedSort} options={sortOptions} onSelect={(sort) => setUrlFilter('sort', sort)} />
          {/* Newest or oldest means nothing until there is a time to sort by. */}
          <Dropdown
            label="Order"
            value={selectedOrder}
            options={orderOptions}
            onSelect={(order) => setUrlFilter('order', order)}
            disabled={!selectedSort}
          />
        </SidebarSection>

        {sidebarExtra}
        {isMainVideosTab && starList()}
      </aside>

      <div className="videos-main">
        {!isMainVideosTab && starImage && <img className="star-backdrop" src={starImage} alt="" />}

        <PageHeader title="Videos" as={isMainVideosTab ? 'h1' : 'h2'} count={filteredFavorites.length}>
          {textQuery && (
            <FilterChip clearLabel="Clear search" onClear={() => setUrlFilter('q', '')}>“{textQuery}”</FilterChip>
          )}
          {selectedTag && (
            <FilterChip clearLabel="Show every category" onClear={() => setSelectedTag('')}>{selectedTag}</FilterChip>
          )}
          {selectedStar && (
            <FilterChip clearLabel="Show every star" onClear={() => setSelectedStar('')}>
              {displayName(selectedStar)}
            </FilterChip>
          )}
        </PageHeader>

        {filteredFavorites.length === 0 ? (
          nothingFound()
        ) : (
          <>
            <div className="card-grid">
              {visibleFavorites.map((favorite) => (
                <VideoCard
                  key={videoKey(favorite)}
                  video={favorite}
                  starLabel={isMainVideosTab ? displayName(favorite.starName) : undefined}
                  selectedTag={selectedTag}
                  onTagClick={setSelectedTag}
                  onEdit={setEditingVideo}
                  onDelete={handleDeleteVideo}
                />
              ))}
            </div>
            <ShowMore remaining={hiddenCount} onShowMore={showMore} />
          </>
        )}
      </div>

      {showAddVideo && (
        <VideoDialog
          title="Add New Video"
          saveLabel="Save"
          defaultTags={isMainVideosTab ? [] : ownTags}
          starTagsFor={isMainVideosTab ? starTagsFor : null}
          tags={availableTags}
          onCreateTag={handleCreateTag}
          onSave={handleAddVideo}
          onCancel={() => setShowAddVideo(false)}
          starOptions={isMainVideosTab ? starSelectOptions : null}
        />
      )}

      {editingVideo && (
        <VideoDialog
          key={editingVideo.id}
          title="Edit Video"
          saveLabel="Save Changes"
          initialValue={editingVideo}
          tags={availableTags}
          onCreateTag={handleCreateTag}
          onSave={handleUpdateVideo}
          onCancel={() => setEditingVideo(null)}
          initialStarName={editingVideo.starName}
          starTagsFor={starTagsFor}
          moveOptions={starSelectOptions.filter((option) => !isSameStar(option.value, editingVideo.starName))}
          onMove={handleMoveVideo}
        />
      )}
    </main>
  );
};

export default VideosPage;
