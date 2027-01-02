import TagEditor from './TagEditor';
import LinkLabel from './LinkLabel';
import PasteInput from './PasteInput';
import ThumbnailPreview from './ThumbnailPreview';
import { formatDurationInput } from '../../utils/duration';
import './VideoFormFields.css';

/**
 * The video form body, shared by the add- and edit-video dialogs.
 *
 * On a wide enough screen it is two columns: the details with a thumbnail
 * preview, and the tags beside them. Otherwise it is one column.
 *
 * @param {object} formData
 * @param {(updater: object|Function) => void} setFormData
 * @param {string[]} tags               every video tag there is to choose from
 * @param {(tag: string) => string} onCreateTag  persists a brand-new tag, and
 *        returns it as it is spelled in the list
 * @param {(tag: string, onDeleted: () => void) => void} [onDeleteTag]  asks,
 *        then deletes a tag for good
 * @param {React.ReactNode} [children]  shown above the details (the star picker)
 */
const VideoFormFields = ({ formData, setFormData, tags = [], onCreateTag, onDeleteTag, children }) => {
  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  // The ':' appears as the minutes are typed. While deleting, it isn't
  // re-added, so backspace can remove it like any other character.
  const handleDurationChange = (e) => {
    const deleting = String(e.nativeEvent?.inputType || '').startsWith('delete');
    const videoDuration = formatDurationInput(e.target.value, { autoColon: !deleting });
    setFormData((prev) => ({ ...prev, videoDuration }));
  };

  const addTag = (tag) => {
    setFormData((prev) => {
      const selectedTags = Array.isArray(prev.tags) ? prev.tags : [];
      return selectedTags.includes(tag) ? prev : { ...prev, tags: [...selectedTags, tag] };
    });
  };

  const removeTag = (tagToRemove) => {
    setFormData((prev) => ({
      ...prev,
      tags: (Array.isArray(prev.tags) ? prev.tags : []).filter((tag) => tag !== tagToRemove),
    }));
  };

  const createTag = (tag) => {
    addTag(onCreateTag?.(tag) || tag);
  };

  return (
    <div className="modal-columns">
      <div className="modal-fields">
        {children}

        <label className="field">
          <span className="field-label">Name</span>
          <PasteInput
            what="the name"
            type="text"
            className="input"
            name="name"
            autoComplete="off"
            value={formData.name || ''}
            onChange={handleInputChange}
          />
        </label>

        <label className="field">
          <LinkLabel value={formData.imageUrl} what="the image link">Image link</LinkLabel>
          <PasteInput
            what="the image link"
            type="url"
            className="input"
            name="imageUrl"
            placeholder="https://example.com/picture.jpg"
            autoComplete="off"
            value={formData.imageUrl || ''}
            onChange={handleInputChange}
          />
        </label>

        <label className="field">
          <LinkLabel value={formData.url} what="the video link">Video link</LinkLabel>
          <PasteInput
            what="the video link"
            type="url"
            className="input"
            name="url"
            placeholder="https://example.com/video"
            autoComplete="off"
            value={formData.url || ''}
            onChange={handleInputChange}
          />
        </label>

        <div className="video-form-row">
          <ThumbnailPreview imageUrl={formData.imageUrl} className="modal-preview" />

          <div className="video-form-extras">
            <label className="field">
              <span className="field-label">Duration</span>
              <input
                type="text"
                className="input video-form-duration"
                name="videoDuration"
                placeholder="mm:ss"
                // A number pad on phones; its '.' key types the ':'.
                inputMode="decimal"
                autoComplete="off"
                value={formData.videoDuration || ''}
                onChange={handleDurationChange}
              />
            </label>
            <label className="switch">
              <input type="checkbox" name="isVPN" checked={!!formData.isVPN} onChange={handleInputChange} />
              VPN needed
            </label>
            <label className="switch">
              <input type="checkbox" name="isFavorite" checked={!!formData.isFavorite} onChange={handleInputChange} />
              Favourite
            </label>
          </div>
        </div>
      </div>

      <div className="modal-tags">
        <TagEditor
          selectedTags={Array.isArray(formData.tags) ? formData.tags : []}
          availableTags={tags}
          onAdd={addTag}
          onRemove={removeTag}
          onCreate={createTag}
          onDelete={onDeleteTag && ((tag) => onDeleteTag(tag, () => removeTag(tag)))}
        />
      </div>
    </div>
  );
};

export default VideoFormFields;
