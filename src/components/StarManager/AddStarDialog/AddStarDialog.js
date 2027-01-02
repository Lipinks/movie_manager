import { useState } from 'react';
import LinkLabel from '../../common/LinkLabel';
import Modal from '../../common/Modal';
import PasteInput from '../../common/PasteInput';
import ThumbnailPreview from '../../common/ThumbnailPreview';
import TagEditor from '../../common/TagEditor';
import askToDeleteTag from '../../common/askToDeleteTag';
import { useStarTags } from '../../../hooks/useStarTags';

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
  const starTags = useStarTags();
  const [error, setError] = useState('');

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setStar((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = () => {
    const name = star.Name.trim();
    const imageLink = star.Image_Link.trim();

    if (!name || !imageLink) {
      setError('A name and an image link are both required.');
      return;
    }
    if (isDuplicateName?.(name)) {
      setError(`An actor named “${name}” already exists.`);
      return;
    }

    setError('');
    // Data Base is optional — an empty value simply means the star has no link.
    onSave({ ...star, Name: name, Image_Link: imageLink, Data_Base: star.Data_Base.trim(), Tags: starTags.tags });
  };

  return (
    <Modal
      title="Add New Actor"
      className="modal-dialog--wide"
      onClose={onCancel}
      error={error}
      startInFirstField
      footer={
        <>
          <button type="button" onClick={onCancel} className="btn">Cancel</button>
          <button type="button" onClick={handleSave} className="btn btn--primary">Save Actor</button>
        </>
      }
    >
      <div className="modal-columns">
        <div className="modal-fields">
          <label className="field">
            <span className="field-label">Name</span>
            <PasteInput
              what="the name"
              type="text"
              className="input"
              name="Name"
              autoComplete="off"
              value={star.Name}
              onChange={handleInputChange}
            />
          </label>
          <label className="field">
            <LinkLabel value={star.Image_Link} what="the image link">Image link</LinkLabel>
            <PasteInput
              what="the image link"
              type="url"
              className="input"
              name="Image_Link"
              placeholder="https://example.com/picture.jpg"
              autoComplete="off"
              value={star.Image_Link}
              onChange={handleInputChange}
            />
          </label>
          <label className="field">
            <LinkLabel value={star.Data_Base} what="the Data Base link">Data Base link (optional)</LinkLabel>
            <PasteInput
              what="the Data Base link"
              type="url"
              className="input"
              name="Data_Base"
              placeholder="https://example.com/profile"
              autoComplete="off"
              value={star.Data_Base}
              onChange={handleInputChange}
            />
          </label>
          <ThumbnailPreview imageUrl={star.Image_Link} portrait className="modal-preview" />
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

export default AddStarDialog;
