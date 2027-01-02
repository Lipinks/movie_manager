import { useRef, useState } from 'react';
import Icon from './Icon';
import './TagEditor.css';

/** One tag, as a button that does `action` to it. */
const TagChip = ({ tag, kind, action, icon, onClick }) => (
  <button
    type="button"
    className={`chip tag-editor-tag ${kind}`}
    onClick={() => onClick?.(tag)}
    title={`${action} ${tag}`}
    aria-label={`${action} ${tag}`}
  >
    <span className="chip-text">{tag}</span>
    <Icon name={icon} size={13} strokeWidth={2.5} />
  </button>
);

/**
 * Reusable tag picker: shows the currently selected tags, the remaining
 * available tags, and an input to create a brand-new tag. Replaces the tag
 * UI + handlers that were duplicated across the add-star, edit-star and
 * edit-video dialogs.
 *
 * "Delete tags" turns the available tags into a list of every tag, where a
 * click deletes a tag for good instead of picking it.
 *
 * @param {string[]} selectedTags   tags currently applied to the item
 * @param {string[]} availableTags  every tag there is to choose from
 * @param {(tag:string)=>void} onAdd     add an existing tag to the selection
 * @param {(tag:string)=>void} onRemove  remove a tag from the selection
 * @param {(tag:string)=>void} onCreate  create a new tag (and select it)
 * @param {(tag:string)=>void} [onDelete]  ask, then delete a tag for good
 */
const TagEditor = ({ selectedTags = [], availableTags = [], onAdd, onRemove, onCreate, onDelete }) => {
  const [newTag, setNewTag] = useState('');
  const [deleteMode, setDeleteMode] = useState(false);
  const modeButton = useRef(null);
  const canDelete = Boolean(onDelete) && availableTags.length > 0;
  const deleting = canDelete && deleteMode;

  const createTag = () => {
    const value = newTag.trim();
    if (!value) return;
    onCreate?.(value);
    setNewTag('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      createTag();
    }
  };

  const handleDelete = (tag) => {
    // Once answered, the question hands the keyboard back to where it was, and
    // by then this tag may be gone.
    modeButton.current.focus({ preventScroll: true });
    onDelete(tag);
  };

  const selectable = availableTags.filter((tag) => !selectedTags.includes(tag));

  return (
    <div className="tag-editor">
      <div className="field-label">Selected Genres</div>
      <div className="tag-editor-selected">
        {selectedTags.length === 0 && <span className="field-hint">None selected</span>}
        {selectedTags.map((tag) => (
          <TagChip key={tag} tag={tag} kind="is-active selected" action="Remove" icon="x" onClick={onRemove} />
        ))}
      </div>

      <div className="tag-editor-heading">
        <div className="field-label">{deleting ? 'Choose a genre to delete' : 'Available Genres'}</div>
        {canDelete && (
          <button
            ref={modeButton}
            type="button"
            className={`btn btn--text ${deleting ? '' : 'tag-editor-delete'}`.trim()}
            onClick={() => setDeleteMode(!deleting)}
          >
            {!deleting && <Icon name="trash" size={14} />}
            {deleting ? 'Done' : 'Delete genres'}
          </button>
        )}
      </div>
      <div className="tag-editor-available">
        {!deleting && selectable.length === 0 && <span className="field-hint">No more genres</span>}
        {deleting
          ? availableTags.map((tag) => (
              <TagChip key={tag} tag={tag} kind="deletable" action="Delete" icon="trash" onClick={handleDelete} />
            ))
          : selectable.map((tag) => (
              <TagChip key={tag} tag={tag} kind="available" action="Add" icon="plus" onClick={onAdd} />
            ))}
      </div>

      <div className="tag-editor-create">
        <input
          type="text"
          className="input"
          // Short, so that it fits beside "Create Genre" on a phone; the full name is below.
          placeholder="New genre"
          aria-label="Create new genre"
          value={newTag}
          onChange={(e) => setNewTag(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        <button type="button" onClick={createTag} className="btn" disabled={!newTag.trim()}>
          Create Genre
        </button>
      </div>
    </div>
  );
};

export default TagEditor;
