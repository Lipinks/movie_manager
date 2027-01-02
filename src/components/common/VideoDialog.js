import { useState } from 'react';
import Modal from './Modal';
import VideoFormFields from './VideoFormFields';
import Dropdown from './Dropdown';
import Icon from './Icon';
import { toHttpUrl } from '../../utils/url';
import './VideoDialog.css';

/**
 * The one dialog used for both adding and editing a video.
 *
 * AddVidDialog and EditVidDialog had converged to the point of being the same
 * component with different labels, so they are now this. It owns its own draft
 * state — callers hand in the starting value and receive the finished record
 * in `onSave`, which keeps the surrounding pages free of throwaway form state.
 *
 * @param {string}   title
 * @param {string}   saveLabel
 * @param {object}   [initialValue]   existing video when editing
 * @param {string[]} [tags]           every video tag there is to choose from
 * @param {Function} [onCreateTag]    see VideoFormFields, as for onDeleteTag
 * @param {Function} [onDeleteTag]
 * @param {Function} onSave           receives the completed video object
 * @param {Function} onCancel
 * @param {Array}    [starOptions]    when supplied, a star picker is shown —
 *                                    used by the videos page, where the target
 *                                    star is not implied by the route
 * @param {Array}    [moveOptions]    the stars an existing video can move to;
 *                                    when there are any, a Move button is shown
 * @param {Function} [onMove]         receives the completed video object and
 *                                    the chosen star's name
 */

const EMPTY_VIDEO = {
  name: '',
  imageUrl: '',
  url: '',
  videoDuration: '',
  isVPN: false,
  tags: [],
};

const VideoDialog = ({
  title,
  saveLabel = 'Save',
  initialValue,
  tags = [],
  onCreateTag,
  onDeleteTag,
  onSave,
  onCancel,
  starOptions = null,
  moveOptions = [],
  onMove,
}) => {
  const [formData, setFormData] = useState(() => ({
    ...EMPTY_VIDEO,
    ...initialValue,
    tags: Array.isArray(initialValue?.tags) ? initialValue.tags : [],
  }));
  const [starName, setStarName] = useState('');
  const [error, setError] = useState('');

  // The star to move the video to: null until Move is pressed, then '' until
  // one is chosen.
  const [moveTo, setMoveTo] = useState(null);

  const stopMoving = () => {
    setMoveTo(null);
    setError('');
  };

  /** Hands `send` the video when the form is complete; otherwise says what is missing. */
  const submit = (send) => {
    if (!formData.name.trim() || !formData.imageUrl.trim()) {
      setError('A name and an image link are both required.');
      return;
    }
    // The link becomes what the card opens, so it has to be a web address.
    const typedLink = String(formData.url ?? '').trim();
    const url = toHttpUrl(typedLink);
    if (typedLink && !url) {
      setError('The video link is not a web address. It has to start with http:// or https://.');
      return;
    }
    if (starOptions && !starName) {
      setError('Choose which actor this video belongs to.');
      return;
    }

    setError('');
    send({ ...formData, url });
  };

  const handleSave = () => submit((video) => onSave(starOptions ? { ...video, starName } : video));
  const handleMove = () => submit((video) => onMove(video, moveTo));

  const buttons = moveTo !== null ? (
    <div className="video-move" role="group" aria-label="Move to another actor">
      <span className="field-label">Move to</span>
      <Dropdown
        value={moveTo}
        options={moveOptions}
        onSelect={setMoveTo}
        placeholder="Select an actor"
        openUp
        defaultOpen
      />
      <button type="button" onClick={stopMoving} className="btn">Back</button>
      <button type="button" onClick={handleMove} className="btn btn--primary" disabled={!moveTo}>Move</button>
    </div>
  ) : (
    <>
      {moveOptions.length > 0 && (
        <button type="button" onClick={() => setMoveTo('')} className="btn modal-buttons-start" title="Move to another actor">
          <Icon name="arrow-right" size={16} />
          Move
        </button>
      )}
      <button type="button" onClick={onCancel} className="btn">Cancel</button>
      <button type="button" onClick={handleSave} className="btn btn--primary">{saveLabel}</button>
    </>
  );

  return (
    <Modal
      title={title}
      className="modal-dialog--wide"
      onClose={onCancel}
      error={error}
      footer={buttons}
      startInFirstField={!initialValue}
    >
      <VideoFormFields
        formData={formData}
        setFormData={setFormData}
        tags={tags}
        onCreateTag={onCreateTag}
        onDeleteTag={onDeleteTag}
      >
        {starOptions && (
          <div className="field">
            <span className="field-label">Actor</span>
            <Dropdown
              value={starName}
              options={starOptions}
              onSelect={setStarName}
              placeholder="Select an actor"
            />
          </div>
        )}
      </VideoFormFields>
    </Modal>
  );
};

export default VideoDialog;
