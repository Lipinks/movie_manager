import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import './VideosPage.css';
import SidebarSection from './SidebarSection';
import VideoCard from './VideoCard';
import VideoSelection from './VideoSelection';
import VideoDialog from '../common/VideoDialog';
import CopyButton from '../common/CopyButton';
import Dropdown from '../common/Dropdown';
import EmptyState from '../common/EmptyState';
import Icon from '../common/Icon';
import MediaImage from '../common/MediaImage';
import PageHeader from '../common/PageHeader';
import ShowMore from '../common/ShowMore';
import TagFilter, { FilterChip } from '../common/TagFilter';
import { askToConfirm, notify } from '../common/feedback';
import { undo } from '../common/undo';
import askToDeleteTag from '../common/askToDeleteTag';
import { useFilters } from '../../hooks/useFilters';
import { usePaged } from '../../hooks/usePaged';
import * as favoritesService from '../../services/favoritesService';
import * as starsService from '../../services/starsService';
import * as tagService from '../../services/tagService';
import { toStarKey, toDisplayName, isSameStar } from '../../utils/starName';
import { orderByRank } from '../../utils/randomOrder';
import { bestMatchFirst, matchesTags } from '../../utils/tags';
import { useRemoteRefresh } from '../../hooks/useRemoteRefresh';
import { videoMatches } from '../../services/searchService';
// The Data Base value is user-entered, so it is only rendered as a link once
// confirmed to be http(s) — this keeps a pasted `javascript:` value inert.
import { isHttpUrl, toHttpUrl } from '../../utils/url';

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

/** Cards rendered at first and per "show more"; the rest load as you scroll. */
const VIDEOS_PER_PAGE = 50;

// Hidden for now. Flip to true to bring the sidebar star search back — the
// filtering logic below stays wired up so nothing else has to change.
const SHOW_STAR_SEARCH = false;

const videoKey = (video) => `${video.starName}-${video.id}`;

/**
 * A video's time to sort by, in milliseconds. One that was never edited counts
 * from when it was added, and one without a readable date sorts as the oldest:
 * a missing date still has to give a number, or nothing gets sorted.
 */
const timeOf = (video, sort) =>
  (sort === 'modification' && Date.parse(video.modification)) || Date.parse(video.creation) || 0;

/**
 * The Videos page's random order: new each time the site is opened, then kept
 * until it is reloaded, so leaving the page and coming back finds the videos
 * where they were.
 */
let visitRanks = new Map();

/** The videos "Surprise me" has opened this visit, so that it brings up another each time. */
const surprised = new Set();

/**
 * Video browser, used both as the standalone /videos page (starName === '')
 * and embedded in a star's page (starName set). All reads and writes go
 * through favoritesService so the storage shape lives in exactly one place.
 */
const VideosPage = ({
  starName = '',
  starImage,
  starDataBase,
  starTags, // the star's own; a new list whenever the star was edited
  onEditStar,
  sidebarExtra = null, // shown in the sidebar, under the controls
}) => {
  const isMainVideosTab = starName === '';

  // Bumped when something stored has changed, so it is read again.
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((n) => n + 1), []);
  useRemoteRefresh(reload);

  const { videos, videoTags, categories, roster } = useMemo(() => {
    const listed = isMainVideosTab ? favoritesService.listAll() : favoritesService.listForStar(starName);
    return {
      videos: listed,
      videoTags: tagService.getTags(),
      // To filter by. A star's own tags hold for all of their videos, so on
      // their page only the videos' tags make a difference.
      categories: isMainVideosTab ? tagService.getCategoryNames() : listed.flatMap((video) => video.tags),
      // Every star, so those without videos are in the sidebar and the star
      // pickers too.
      roster: starsService.getStars(),
    };
    // Editing the star changes what these videos are filed under.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMainVideosTab, starName, starTags, version]);

  // The filter beside the title, the sidebar, the tags on a card and links from
  // other pages all set these.
  const { filters, setFilter, tags: selectedTags, toggleTag, clearTags, matchAll, setMatchAll } = useFilters();
  // Text from the site-wide search's "See all videos" (?q=…).
  const textQuery = filters.get('q') || '';
  const selectedStar = (isMainVideosTab && filters.get('actor')) || '';
  const selectedSort = sortOptions.find(({ value }) => value === filters.get('sort'))?.value || '';
  const selectedOrder = filters.get('order') === 'old' ? 'old' : 'new';
  const favoritesOnly = filters.get('fav') === '1';
  const setSelectedStar = (star) => setFilter('actor', star);

  // Set by the Shuffle button, for the page it was pressed on: a star's page
  // lists videos in the order they were added until then, while the Videos
  // page is random from the start.
  const [shuffled, setShuffled] = useState({ page: null, ranks: null });
  const pageRanks = isMainVideosTab ? visitRanks : null;
  const ranks = shuffled.page === starName ? shuffled.ranks : pageRanks;

  const [starSearch, setStarSearch] = useState('');

  const [editingVideo, setEditingVideo] = useState(null);
  const [showAddVideo, setShowAddVideo] = useState(false);
  /** The ticked videos, by videoKey: something can be done with several at once. */
  const [selected, setSelected] = useState(() => new Set());

  /* ---------------------------------------------------------------- *
   * Derived data
   * ---------------------------------------------------------------- */

  /** What the tags and the searched text leave, of every star. */
  const matchingVideos = useMemo(() => {
    const tagged = videos.filter(
      (video) =>
        (!favoritesOnly || video.isFavorite) &&
        matchesTags(favoritesService.categoriesOf(video), selectedTags, matchAll)
    );
    return textQuery ? tagged.filter((video) => videoMatches(video, textQuery)) : tagged;
  }, [videos, favoritesOnly, selectedTags, matchAll, textQuery]);

  const videoCountByStar = useMemo(
    () =>
      matchingVideos.reduce((counts, video) => {
        counts[video.starName] = (counts[video.starName] || 0) + 1;
        return counts;
      }, {}),
    [matchingVideos]
  );

  // Roster first, then any star that still owns videos but has left the
  // roster, so no video can become unreachable. Filtered by tags, it is the
  // stars that have the tags or a video to show, and the selected one.
  const starNames = useMemo(() => {
    const names = new Set(
      roster
        .filter((star) => matchesTags(starsService.getTags(star), selectedTags, matchAll))
        .map((star) => toStarKey(star.Name))
    );
    (selectedTags.length ? matchingVideos : videos).forEach((video) => names.add(video.starName));
    if (selectedStar) names.add(selectedStar);
    return [...names].sort(byName);
  }, [roster, videos, matchingVideos, selectedTags, matchAll, selectedStar]);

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

  const starSelectOptions = useMemo(
    () => roster.map((star) => ({ value: star.Name, label: star.Name })),
    [roster]
  );

  const filteredFavorites = useMemo(() => {
    let result = matchingVideos;

    if (selectedStar) {
      result = result.filter((favorite) => favorite.starName === selectedStar);
    }
    if (selectedSort) {
      result = [...result].sort((a, b) => {
        const [timeA, timeB] = [timeOf(a, selectedSort), timeOf(b, selectedSort)];
        return selectedOrder === 'new' ? timeB - timeA : timeA - timeB;
      });
    } else {
      if (ranks) result = orderByRank(result, videoKey, ranks);
      if (selectedTags.length > 1) result = bestMatchFirst(result, favoritesService.categoriesOf, selectedTags);
    }

    return result;
  }, [matchingVideos, selectedStar, selectedTags, selectedSort, selectedOrder, ranks]);

  // Render a page of cards at a time. Changing what is shown starts again
  // from the first page; edits, deletes and shuffles keep the current length.
  const shown = [selectedStar, ...selectedTags, matchAll, favoritesOnly, textQuery, selectedSort, selectedOrder].join('|');
  const {
    visible: visibleFavorites,
    remaining: hiddenCount,
    showMore,
  } = usePaged(filteredFavorites, VIDEOS_PER_PAGE, `${starName}|${shown}`);

  // A different list is read from its start, however far down the last one was.
  const lastShown = useRef(shown);
  useEffect(() => {
    if (lastShown.current === shown) return;
    lastShown.current = shown;
    window.scrollTo(0, 0);
    // Nor is anything left ticked that the new list may not show.
    setSelected(new Set());
  }, [shown]);

  // Only what the list holds counts as ticked, so nothing is changed unseen.
  const selectedVideos = useMemo(
    () => (selected.size ? filteredFavorites.filter((video) => selected.has(videoKey(video))) : []),
    [filteredFavorites, selected]
  );
  const selecting = selectedVideos.length > 0;

  /* ---------------------------------------------------------------- *
   * Mutations
   * ---------------------------------------------------------------- */

  const handleCreateTag = (typed) => {
    const tag = tagService.addTag(typed);
    reload();
    return tag;
  };

  const handleDeleteTag = (tag, onDeleted) =>
    askToDeleteTag('video', tag, () => {
      onDeleted();
      reload();
      // The page may be filtered by the category that is gone now.
      if (selectedTags.includes(tag) && !tagService.getCategoryNames().includes(tag)) toggleTag(tag);
    });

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
          const removed = favoritesService.remove(video.starName, video.id);
          reload();
          notify(`Deleted “${video.name}”.`, 'ok', undo(() => favoritesService.restore(removed)));
        },
      }),
    [reload]
  );

  const handleFavorite = useCallback(
    (video) => {
      favoritesService.setFavorite([video], !video.isFavorite);
      reload();
    },
    [reload]
  );

  const toggleSelected = useCallback((video) => {
    const key = videoKey(video);
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }, []);

  /** Open one of the listed videos, picked at random: another one each time. */
  const handleSurprise = () => {
    const withLink = filteredFavorites.filter((video) => toHttpUrl(video.url));
    if (!withLink.length) {
      notify('None of these videos has a link to open.', 'error');
      return;
    }
    let fresh = withLink.filter((video) => !surprised.has(videoKey(video)));
    if (!fresh.length) {
      // Every one has had its turn: they all get another.
      withLink.forEach((video) => surprised.delete(videoKey(video)));
      fresh = withLink;
    }
    const pick = fresh[Math.floor(Math.random() * fresh.length)];
    surprised.add(videoKey(pick));
    // Straight from the click, or the browser would block the new tab.
    window.open(toHttpUrl(pick.url), '_blank', 'noopener,noreferrer');
    notify(`Opening “${pick.name}”${isMainVideosTab ? ` by ${displayName(pick.starName)}` : ''}.`);
  };

  const handleShuffle = () => {
    const fresh = new Map();
    if (isMainVideosTab) visitRanks = fresh;
    setShuffled({ page: starName, ranks: fresh });
    // A date sort would hide the shuffle.
    setFilter('sort', '');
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
      title={needsStar ? 'Add an actor first' : undefined}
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
          <CopyButton text={starName} label="actor name" />
        </div>
        {starTags?.length > 0 && (
          <ul className="star-profile-tags" aria-label={`${starName}'s genres`}>
            {starTags.map((tag) => <li key={tag}>{tag}</li>)}
          </ul>
        )}
      </div>
      <div className="star-profile-actions">
        {addVideoButton}
        <button type="button" className="btn" onClick={onEditStar}>
          <Icon name="edit" size={15} />
          Edit Actor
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
    <SidebarSection title="Actors" count={starNames.length} closeWhen={selectedStar}>
      {SHOW_STAR_SEARCH && (
        <input
          type="search"
          className="input"
          placeholder="Search actors..."
          aria-label="Search actors"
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
              <span className="star-list-name">{name ? displayName(name) : 'All Actors'}</span>
              <span className="star-list-count">{name ? videoCountByStar[name] || 0 : matchingVideos.length}</span>
            </button>
          );
        })}
      </div>
    </SidebarSection>
  );

  const nothingFound = () => {
    if (videos.length === 0 && needsStar) {
      return (
        <EmptyState icon="film" title="No videos yet" hint="Add an actor first, then their videos.">
          <Link className="btn btn--primary" to="/">Go to Actors</Link>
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
    if (favoritesOnly && !videos.some((video) => video.isFavorite)) {
      return (
        <EmptyState icon="heart" title="No favourites yet" hint="Press the heart beside a video’s name to make it one.">
          <button type="button" className="btn" onClick={() => setFilter('fav', '')}>Show all videos</button>
        </EmptyState>
      );
    }
    const needsAll = matchAll && selectedTags.length > 1;
    const title = needsAll ? 'No video has all of these genres' : 'No videos here';
    return (
      <EmptyState
        icon="search"
        title={textQuery ? `No videos match “${textQuery}”` : title}
        hint="Remove a filter above to see more."
      >
        {needsAll && (
          <button type="button" className="btn" onClick={() => setMatchAll(false)}>
            Show videos with any of the genres
          </button>
        )}
      </EmptyState>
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
          <Dropdown label="Sort by" value={selectedSort} options={sortOptions} onSelect={(sort) => setFilter('sort', sort)} />
          {/* Newest or oldest means nothing until there is a time to sort by. */}
          <Dropdown
            label="Order"
            value={selectedOrder}
            options={orderOptions}
            onSelect={(order) => setFilter('order', order)}
            disabled={!selectedSort}
          />
        </SidebarSection>

        {sidebarExtra}
        {isMainVideosTab && starList()}
      </aside>

      <div className="videos-main">
        {!isMainVideosTab && starImage && <img className="star-backdrop" src={starImage} alt="" />}

        <PageHeader
          title="Videos"
          as={isMainVideosTab ? 'h1' : 'h2'}
          count={filteredFavorites.length}
          actions={
            filteredFavorites.length > 0 && (
              <button type="button" className="btn btn--small" onClick={handleSurprise} title="Open one of these videos, picked at random">
                <Icon name="gift" size={15} />
                Surprise me
              </button>
            )
          }
        >
          <TagFilter
            key={starName} // closed again when another star is opened
            options={categories}
            tags={selectedTags}
            onToggle={toggleTag}
            onClear={clearTags}
            matchAll={matchAll}
            onMatchAll={setMatchAll}
          >
            <button
              type="button"
              className="btn btn--small favorites-toggle"
              aria-pressed={favoritesOnly}
              onClick={() => setFilter('fav', favoritesOnly ? '' : '1')}
              title={favoritesOnly ? 'Show all videos' : 'Show only your favourites'}
            >
              <Icon name="heart" size={14} />
              Favourites
            </button>
            {textQuery && (
              <FilterChip clearLabel="Clear search" onClear={() => setFilter('q', '')}>“{textQuery}”</FilterChip>
            )}
            {selectedStar && (
              <FilterChip clearLabel="Show every actor" onClear={() => setSelectedStar('')}>
                {displayName(selectedStar)}
              </FilterChip>
            )}
          </TagFilter>
        </PageHeader>

        {filteredFavorites.length === 0 ? (
          nothingFound()
        ) : (
          <>
            <div className={`card-grid ${selecting ? 'is-selecting' : ''}`.trim()}>
              {visibleFavorites.map((favorite) => (
                <VideoCard
                  key={videoKey(favorite)}
                  video={favorite}
                  starLabel={isMainVideosTab ? displayName(favorite.starName) : undefined}
                  selectedTags={selectedTags}
                  isSelected={selected.has(videoKey(favorite))}
                  selecting={selecting}
                  onTagClick={toggleTag}
                  onEdit={setEditingVideo}
                  onDelete={handleDeleteVideo}
                  onFavorite={handleFavorite}
                  onSelect={toggleSelected}
                />
              ))}
            </div>
            <ShowMore remaining={hiddenCount} onShowMore={showMore} />
          </>
        )}

        {selecting && (
          <VideoSelection
            videos={selectedVideos}
            total={filteredFavorites.length}
            starOptions={isMainVideosTab ? starSelectOptions : starSelectOptions.filter(({ value }) => !isSameStar(value, starName))}
            tags={videoTags}
            onCreateTag={handleCreateTag}
            onSelectAll={() => setSelected(new Set(filteredFavorites.map(videoKey)))}
            onClear={() => setSelected(new Set())}
            onChanged={() => {
              setSelected(new Set());
              reload();
            }}
          />
        )}
      </div>

      {showAddVideo && (
        <VideoDialog
          title="Add New Video"
          saveLabel="Save"
          tags={videoTags}
          onCreateTag={handleCreateTag}
          onDeleteTag={handleDeleteTag}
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
          tags={videoTags}
          onCreateTag={handleCreateTag}
          onDeleteTag={handleDeleteTag}
          onSave={handleUpdateVideo}
          onCancel={() => setEditingVideo(null)}
          moveOptions={starSelectOptions.filter((option) => !isSameStar(option.value, editingVideo.starName))}
          onMove={handleMoveVideo}
        />
      )}
    </main>
  );
};

export default VideosPage;
