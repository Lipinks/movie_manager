import { useState } from 'react';
import ThumbnailPreview from '../../common/ThumbnailPreview';
import TagEditor from '../../common/TagEditor';
import { useTagSelection } from '../../../hooks/useTagSelection';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import './AddStarDialog.css';

/**
 * Create-a-star dialog. Owns its own draft so StarManager does not have to
 * carry throwaway form state, mirroring how VideoDialog works.
 *
 * @param {Function} onSave     receives { Name, Image_Link, Data_Base, Tags }
 * @param {Function} onCancel
 * @param {(name: string) => boolean} isDuplicateName
 */
const AddStarDialog = ({ onSave, onCancel, isDuplicateName }) => {
  const [star, setStar] = useState({ Name: '', Image_Link: '', Data_Base: '' });
  const starTags = useTagSelection([]);
  // Esc closes the dialog, like Cancel.
  useEscapeKey(onCancel);
  const [error, setError] = useState('');

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setStar((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = () => {
    const name = star.Name.trim();
    const imageLink = star.Image_Link.trim();

    if (!name || !imageLink) {
      setError('Both a name and an image link are required.');
      return;
    }
    if (isDuplicateName?.(name)) {
      setError(`A star named "${name}" already exists.`);
      return;
    }

    setError('');
    // Data Base is optional — an empty value simply means the star has no link.
    onSave({ ...star, Name: name, Image_Link: imageLink, Data_Base: star.Data_Base.trim(), Tags: starTags.tags });
  };

  return (
    <div className="modal-overlay">
      <div className="modal-dialog modal-dialog--gold modal-dialog--wide add-star-dialog">
        <h2 className="modal-title">Add New Star</h2>

        {/* Only this part scrolls, so the buttons below are always in view. */}
        <div className="modal-scroll">
          <div className="modal-columns">
            <div className="add-star-fields">
              <input
                type="text"
                name="Name"
                placeholder="Name"
                value={star.Name}
                onChange={handleInputChange}
              />
              <input
                type="url"
                name="Image_Link"
                placeholder="Image Link"
                value={star.Image_Link}
                onChange={handleInputChange}
              />
              <input
                type="url"
                name="Data_Base"
                placeholder="Data Base link (optional)"
                value={star.Data_Base}
                onChange={handleInputChange}
              />
              <ThumbnailPreview imageUrl={star.Image_Link} className="modal-preview" />
            </div>

            <div className="modal-tags star-tags">
              <div className="modal-tags-fill">
                <div className="star-tags-hint">New videos of this star start with these tags.</div>
                <TagEditor
                  selectedTags={starTags.tags}
                  availableTags={starTags.vocabulary}
                  onAdd={starTags.add}
                  onRemove={starTags.remove}
                  onCreate={starTags.create}
                />
              </div>
            </div>
          </div>
        </div>

        {error && <p className="modal-error" role="alert">{error}</p>}

        <div className="modal-buttons">
          <button type="button" onClick={handleSave} className="save-btn">Save Star</button>
          <button type="button" onClick={onCancel} className="cancel-btn">Cancel</button>
        </div>
      </div>
    </div>
  );
};

export default AddStarDialog;
