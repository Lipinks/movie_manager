import { useState } from 'react';
import CopyButton from '../../common/CopyButton';
import LinkLabel from '../../common/LinkLabel';
import Modal from '../../common/Modal';
import PasteInput from '../../common/PasteInput';
import ThumbnailPreview from '../../common/ThumbnailPreview';
import TagEditor from '../../common/TagEditor';
import askToDeleteTag from '../../common/askToDeleteTag';
import { useStarTags } from '../../../hooks/useStarTags';

/**
 * Edit a star's picture, Data Base link and tags.
 *
 * The name is deliberately read-only: it is the route param *and* the key its
 * videos are filed under, so renaming would orphan them.
 *
 * @param {object}   star     the star being edited
 * @param {Function} onSave   receives the updated star
 * @param {Function} onCancel
 */
const EditStarDialog = ({ star, onSave, onCancel }) => {
  const [form, setForm] = useState({
    Image_Link: star.Image_Link || '',
    Data_Base: star.Data_Base || '',
  });
  const starTags = useStarTags(star);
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
      title="Edit Actor"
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
            <span className="paste-field">
              <input type="text" className="input" value={star.Name} disabled readOnly />
              <CopyButton text={star.Name} label="actor name" />
            </span>
          </label>
          <label className="field">
            <LinkLabel value={form.Image_Link} what="the image link">Image link</LinkLabel>
            <PasteInput
              what="the image link"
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
            <LinkLabel value={form.Data_Base} what="the Data Base link">
              Data Base link (leave empty to hide its button)
            </LinkLabel>
            <PasteInput
              what="the Data Base link"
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
            onDelete={(tag) => askToDeleteTag('star', tag, () => starTags.forget(tag))}
          />
        </div>
      </div>
    </Modal>
  );
};

export default EditStarDialog;
