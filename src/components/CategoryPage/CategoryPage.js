import { memo, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import CategoryDialog from './CategoryDialog';
import EmptyState from '../common/EmptyState';
import Icon from '../common/Icon';
import MediaImage from '../common/MediaImage';
import PageHeader from '../common/PageHeader';
import { MatchSwitch } from '../common/TagFilter';
import * as favoritesService from '../../services/favoritesService';
import * as starsService from '../../services/starsService';
import * as tagService from '../../services/tagService';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { pathWithTags, useFilters } from '../../hooks/useFilters';
import { useRemoteRefresh } from '../../hooks/useRemoteRefresh';
import { matchesTags } from '../../utils/tags';
import { countOf } from '../../utils/text';
import './CategoryPage.css';

/**
 * One card per category, each linking to the videos page already filtered by
 * that category, plus an edit button that opens category management. Several
 * can be ticked, to see what they have together.
 *
 * The filtering itself is not reimplemented here: the links go to
 * `/videos?genre=…`, the same filter that "Filter by category" sets there, so
 * both ways end up in identical state.
 */
const CategoryCard = memo(({ category, selected, onSelect, onEdit }) => (
  <div className={`media-card cover-card ${selected ? 'is-selected' : ''}`.trim()}>
    <div className="media-card-image">
      <MediaImage src={category.imageUrl} fallback={category.name.charAt(0)} />
    </div>
    <h2 className="cover-card-name">
      <Link className="card-link" to={pathWithTags('/videos', [category.name])}>{category.name}</Link>
    </h2>
    <label className="category-select">
      <input
        type="checkbox"
        checked={selected}
        onChange={() => onSelect(category.name)}
        aria-label={`Select ${category.name}`}
      />
      <span className="pick-mark" title={selected ? undefined : 'Select'}>
        <Icon name="check" size={14} strokeWidth={3} />
      </span>
    </label>
    <div className="card-actions">
      <button
        type="button"
        className="action-btn"
        onClick={() => onEdit(category.name)}
        title={`Edit ${category.name}`}
        aria-label={`Edit category ${category.name}`}
      >
        <Icon name="edit" size={15} />
      </button>
    </div>
  </div>
));

/** What is selected, and the way to what it has. Stays in view at the foot of the page. */
const SelectionBar = ({ names, videoCount, starCount, matchAll, onMatchAll, onClear }) => {
  useEscapeKey(onClear);

  return (
    <section className="selection-bar" aria-label="Selected categories">
      <button type="button" className="icon-btn" onClick={onClear} aria-label="Clear the selection" title="Clear (Esc)">
        <Icon name="x" size={18} />
      </button>
      <p className="selection-names" title={names.join(', ')}>{names.join(', ')}</p>
      {names.length > 1 && <MatchSwitch matchAll={matchAll} onChange={onMatchAll} />}
      <div className="selection-results" role="status">
        {starCount > 0 && (
          <Link className="btn" to={pathWithTags('/', names)}>
            <Icon name="star" size={16} />
            {countOf(starCount, 'actor')}
          </Link>
        )}
        {videoCount > 0 && (
          <Link className="btn btn--primary" to={pathWithTags('/videos', names)}>
            <Icon name="film" size={16} />
            {countOf(videoCount, 'video')}
          </Link>
        )}
        {!starCount && !videoCount && <span className="selection-none">No matches</span>}
      </div>
    </section>
  );
};

const readData = () => ({
  categories: tagService.getCategories(),
  videos: favoritesService.listAll(),
  stars: starsService.getStars(),
});

const CategoryPage = () => {
  const [{ categories, videos, stars }, setData] = useState(readData);
  const [editing, setEditing] = useState(null);

  const refresh = useCallback(() => setData(readData()), []);
  useRemoteRefresh(refresh);

  const { tags, toggleTag, clearTags, matchAll, setMatchAll } = useFilters();
  /** Without any that has been deleted, on another device say. */
  const selected = useMemo(
    () => tags.filter((tag) => categories.some(({ name }) => name === tag)),
    [tags, categories]
  );
  const { videoCount, starCount } = useMemo(
    () => ({
      videoCount: videos.filter((video) => matchesTags(favoritesService.categoriesOf(video), selected, matchAll)).length,
      starCount: stars.filter((star) => matchesTags(starsService.getTags(star), selected, matchAll)).length,
    }),
    [videos, stars, selected, matchAll]
  );

  return (
    <main className="page">
      <PageHeader title="Categories" count={categories.length} />

      {categories.length === 0 ? (
        <EmptyState icon="tag" title="No categories yet" hint="Give a video or an actor a genre to create one." />
      ) : (
        <div className={`card-grid categories-grid ${selected.length ? 'is-selecting' : ''}`.trim()}>
          {categories.map((category) => (
            <CategoryCard
              key={category.name}
              category={category}
              selected={selected.includes(category.name)}
              onSelect={toggleTag}
              onEdit={setEditing}
            />
          ))}
        </div>
      )}

      {selected.length > 0 && (
        <SelectionBar
          names={selected}
          videoCount={videoCount}
          starCount={starCount}
          matchAll={matchAll}
          onMatchAll={setMatchAll}
          onClear={clearTags}
        />
      )}

      {editing && (
        <CategoryDialog
          key={editing}
          categoryName={editing}
          onClose={() => setEditing(null)}
          onChanged={refresh}
          onDeleted={() => {
            refresh();
            setEditing(null);
          }}
        />
      )}
    </main>
  );
};

export default CategoryPage;
