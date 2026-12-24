import { useState } from 'react';
import Icon from './Icon';
import './TagEditor.css';

/**
 * Reusable tag picker: shows the currently selected tags, the remaining
 * available tags, and an input to create a brand-new tag. Replaces the tag
 * UI + handlers that were duplicated across the add-star, edit-star and
 * edit-video dialogs.
 *
 * @param {string[]} selectedTags   tags currently applied to the item
 * @param {string[]} availableTags  the global list of known tags
 * @param {(tag:string)=>void} onAdd     add an existing tag to the selection
 * @param {(tag:string)=>void} onRemove  remove a tag from the selection
 * @param {(tag:string)=>void} onCreate  create a new tag (and select it)
 * @param {string} [hint]           what picking tags here does
 */
const TagEditor = ({ selectedTags = [], availableTags = [], onAdd, onRemove, onCreate, hint }) => {
  const [newTag, setNewTag] = useState('');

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

  const selectable = availableTags.filter((tag) => !selectedTags.includes(tag));

  return (
    <div className="tag-editor">
      <div className="field-label">Selected Tags</div>
      <div className="tag-editor-selected">
        {selectedTags.length === 0 && <span className="field-hint">None selected</span>}
        {selectedTags.map((tag) => (
          <button
            key={tag}
            type="button"
            className="chip is-active tag-editor-tag selected"
            onClick={() => onRemove?.(tag)}
            title={`Remove ${tag}`}
          >
            <span className="chip-text">{tag}</span>
            <Icon name="x" size={13} strokeWidth={2.5} />
          </button>
        ))}
      </div>

      <div className="field-label">Available Tags</div>
      <div className="tag-editor-available">
        {selectable.length === 0 && <span className="field-hint">No more tags</span>}
        {selectable.map((tag) => (
          <button
            key={tag}
            type="button"
            className="chip tag-editor-tag available"
            onClick={() => onAdd?.(tag)}
            title={`Add ${tag}`}
          >
            <span className="chip-text">{tag}</span>
            <Icon name="plus" size={13} strokeWidth={2.5} />
          </button>
        ))}
      </div>

      <div className="tag-editor-create">
        <input
          type="text"
          className="input"
          placeholder="Create new tag"
          aria-label="Create new tag"
          value={newTag}
          onChange={(e) => setNewTag(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        <button type="button" onClick={createTag} className="btn" disabled={!newTag.trim()}>
          Create Tag
        </button>
      </div>

      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
};

export default TagEditor;
