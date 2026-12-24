import { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import CategoryDialog from './CategoryDialog';
import EmptyState from '../common/EmptyState';
import Icon from '../common/Icon';
import MediaImage from '../common/MediaImage';
import PageHeader from '../common/PageHeader';
import * as tagService from '../../services/tagService';
import { useRemoteRefresh } from '../../hooks/useRemoteRefresh';
import './CategoryPage.css';

/**
 * One card per category, each linking to the videos page already filtered by
 * that category, plus an edit button that opens category management.
 *
 * The filtering itself is not reimplemented here: the card links to
 * `/videos?tag=…`, which is the same `selectedTag` the sidebar's Category
 * dropdown drives, so both routes end up in identical state.
 */
const CategoryCard = ({ category, onEdit }) => (
  <div className="media-card cover-card">
    <div className="media-card-image">
      <MediaImage src={category.imageUrl} fallback={category.name.charAt(0)} />
    </div>
    <h2 className="cover-card-name">
      <Link className="card-link" to={`/videos?tag=${encodeURIComponent(category.name)}`}>{category.name}</Link>
    </h2>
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
);

const CategoryPage = () => {
  const [categories, setCategories] = useState(() => tagService.getCategories());
  const [editing, setEditing] = useState(null);

  const refresh = useCallback(() => setCategories(tagService.getCategories()), []);
  useRemoteRefresh(refresh);

  return (
    <main className="page">
      <PageHeader title="Categories" count={categories.length} />

      {categories.length === 0 ? (
        <EmptyState icon="tag" title="No categories yet" hint="Tag a video or a star to create one." />
      ) : (
        <div className="card-grid categories-grid">
          {categories.map((category) => (
            <CategoryCard key={category.name} category={category} onEdit={setEditing} />
          ))}
        </div>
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
