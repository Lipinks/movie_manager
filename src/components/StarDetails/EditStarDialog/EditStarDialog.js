import { useState } from 'react';
import Modal from '../../common/Modal';
import ThumbnailPreview from '../../common/ThumbnailPreview';
import TagEditor from '../../common/TagEditor';
import { useTagSelection } from '../../../hooks/useTagSelection';

/**
 * Edit a star's picture, Data Base link and tags.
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
  const [error, setError] = useState('');

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = () => {
    const imageLink = form.Image_Link.trim();
    if (!imageLink) {
      setError('An image link is required.');
      return;
    }

    setError('');
    // Data Base is optional; everything else on the star is carried through.
    onSave({ ...star, Image_Link: imageLink, Data_Base: form.Data_Base.trim(), Tags: starTags.tags });
  };

  return (
    <Modal
      title="Edit Star"
      className="modal-dialog--wide"
      onClose={onCancel}
      error={error}
      footer={
        <>
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn btn--primary" onClick={handleSave}>Save Changes</button>
        </>
      }
    >
      <div className="modal-columns">
        <div className="modal-fields">
          <label className="field">
            <span className="field-label">Name (can’t be changed)</span>
            <input type="text" className="input" value={star.Name} disabled readOnly />
          </label>
          <label className="field">
            <span className="field-label">Image link</span>
            <input
              type="url"
              className="input"
              name="Image_Link"
              placeholder="https://example.com/picture.jpg"
              autoComplete="off"
              value={form.Image_Link}
              onChange={handleInputChange}
            />
          </label>
          <label className="field">
            <span className="field-label">Data Base link (leave empty to hide its button)</span>
            <input
              type="url"
              className="input"
              name="Data_Base"
              placeholder="https://example.com/profile"
              autoComplete="off"
              value={form.Data_Base}
              onChange={handleInputChange}
            />
          </label>
          <ThumbnailPreview imageUrl={form.Image_Link} portrait className="modal-preview" />
        </div>

        <div className="modal-tags">
          <TagEditor
            selectedTags={starTags.tags}
            availableTags={starTags.vocabulary}
            onAdd={starTags.add}
            onRemove={starTags.remove}
            onCreate={starTags.create}
            hint={
              videoCount > 0
                ? `Tags you add or remove here are also added to or removed from all ${videoCount} of ${star.Name}'s videos, and new videos start with them.`
                : 'New videos of this star start with these tags.'
            }
          />
        </div>
      </div>
    </Modal>
  );
};

export default EditStarDialog;
