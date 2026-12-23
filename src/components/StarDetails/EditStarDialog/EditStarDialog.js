import { useState } from 'react';
import ThumbnailPreview from '../../common/ThumbnailPreview';
import TagEditor from '../../common/TagEditor';
import { useTagSelection } from '../../../hooks/useTagSelection';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import './EditStarDialog.css';

/**
 * Edit a star's thumbnail, Data Base link and tags.
 *
 * The name is deliberately read-only: it is the route param *and* the key its
 * videos are filed under, so renaming would orphan them.
 *
 * @param {object}   star     the star being edited
 * @param {number}   [videoCount]  how many videos the star has (tag edits apply to them)
 * @param {Function} onSave   receives the updated star
 * @param {Function} onCancel
 */
const EditStarDialog = ({ star, videoCount = 0, onSave, onCancel }) => {
  const [form, setForm] = useState({
    Image_Link: star.Image_Link || '',
    Data_Base: star.Data_Base || '',
  });
  const starTags = useTagSelection(star.Tags);
  // Esc closes the dialog, like Cancel.
  useEscapeKey(onCancel);
  const [error, setError] = useState('');

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = () => {
    const imageLink = form.Image_Link.trim();
    if (!imageLink) {
      setError('A thumbnail URL is required.');
      return;
    }

    setError('');
    // Data Base is optional; everything else on the star is carried through.
    onSave({ ...star, Image_Link: imageLink, Data_Base: form.Data_Base.trim(), Tags: starTags.tags });
  };

  return (
    <div className="modal-overlay edit-star-overlay">
      <div className="modal-dialog modal-dialog--wide edit-star-dialog">
        <div className="edit-star-header">
          <h2>Edit Star Profile</h2>
          <div className="header-decoration"></div>
        </div>

        {/* Only this part scrolls, so the buttons below are always in view. */}
        <div className="modal-scroll edit-star-body">
          <div className="modal-columns">
            <div className="edit-star-details">
              <div className="input-group">
                <div className="input-label">Name</div>
                <div className="input-wrapper disabled">
                  <input type="text" value={star.Name} disabled readOnly />
                </div>
                <div className="input-hint">Name cannot be modified</div>
              </div>

              <div className="input-group">
                <div className="input-label">Thumbnail URL</div>
                <div className="input-wrapper">
                  <input
                    type="url"
                    name="Image_Link"
                    placeholder="Image URL"
                    value={form.Image_Link}
                    onChange={handleInputChange}
                  />
                </div>
                <div className="input-hint">Enter a valid image URL (JPG, PNG, GIF)</div>
              </div>

              <div className="input-group">
                <div className="input-label">Data Base</div>
                <div className="input-wrapper">
                  <input
                    type="url"
                    name="Data_Base"
                    placeholder="https://example.com/profile"
                    value={form.Data_Base}
                    onChange={handleInputChange}
                  />
                </div>
                <div className="input-hint">Optional — leave blank to hide the Data Base button</div>
              </div>

              <ThumbnailPreview imageUrl={form.Image_Link} className="modal-preview" />
            </div>

            <div className="modal-tags">
              <div className="modal-tags-fill">
                <TagEditor
                  selectedTags={starTags.tags}
                  availableTags={starTags.vocabulary}
                  onAdd={starTags.add}
                  onRemove={starTags.remove}
                  onCreate={starTags.create}
                />
                <div className="input-hint">
                  {videoCount > 0
                    ? `Tags you add or remove here are also added to or removed from all ${videoCount} of ${star.Name}'s videos, and new videos start with them.`
                    : 'New videos of this star start with these tags.'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {error && <p className="modal-error" role="alert">{error}</p>}

        <div className="edit-star-footer">
          <button type="button" className="btn cancel-btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn save-btn" onClick={handleSave}>
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
};

export default EditStarDialog;
