import TagEditor from './TagEditor';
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
 * @param {string[]} tags               global tag vocabulary
 * @param {(tag: string) => void} onCreateTag  persists a brand-new tag
 * @param {React.ReactNode} [children]  shown above the details (the star picker)
 */
const VideoFormFields = ({ formData, setFormData, tags = [], onCreateTag, children }) => {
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
    onCreateTag?.(tag);
    addTag(tag);
  };

  return (
    <div className="video-form-fields modal-columns">
      <div className="video-form-details">
        {children}

        <div className="label-input">
          <div className="label-content">Video Name</div>
          <input
            type="text"
            name="name"
            placeholder="Video Name"
            value={formData.name || ''}
            onChange={handleInputChange}
          />
        </div>

        <div className="label-input">
          <div className="label-content">Thumbnail URL</div>
          <input
            type="url"
            name="imageUrl"
            placeholder="Image URL"
            value={formData.imageUrl || ''}
            onChange={handleInputChange}
          />
        </div>

        <div className="label-input">
          <div className="label-content">Video URL</div>
          <input
            type="url"
            name="url"
            placeholder="Video URL"
            value={formData.url || ''}
            onChange={handleInputChange}
          />
        </div>

        <div className="label-input-row">
          <div className="label-input duration-input">
            <div className="label-content">Video Duration</div>
            <input
              type="text"
              name="videoDuration"
              placeholder="mm:ss"
              // A number pad on phones; its '.' key types the ':'.
              inputMode="decimal"
              autoComplete="off"
              value={formData.videoDuration || ''}
              onChange={handleDurationChange}
            />
          </div>
          <div className="label-input vpn-input">
            <div className="label-content">VPN Needed?</div>
            <label className="vpn-checkbox-label">
              <input
                type="checkbox"
                name="isVPN"
                checked={!!formData.isVPN}
                onChange={handleInputChange}
              />
              <span className="vpn-checkbox-text">{formData.isVPN ? 'Yes' : 'No'}</span>
            </label>
          </div>
        </div>

        <ThumbnailPreview imageUrl={formData.imageUrl} className="modal-preview video-form-preview" />
      </div>

      <div className="tag-section modal-tags">
        <div className="modal-tags-fill">
          <TagEditor
            selectedTags={Array.isArray(formData.tags) ? formData.tags : []}
            availableTags={tags}
            onAdd={addTag}
            onRemove={removeTag}
            onCreate={createTag}
          />
        </div>
      </div>
    </div>
  );
};

export default VideoFormFields;
