import { useState } from 'react';
import Modal from './Modal';
import VideoFormFields from './VideoFormFields';
import Dropdown from './Dropdown';
import Icon from './Icon';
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
 * @param {string[]} [tags]           global tag vocabulary
 * @param {Function} [onCreateTag]    persists a brand-new tag
 * @param {Function} onSave           receives the completed video object
 * @param {Function} onCancel
 * @param {Array}    [starOptions]    when supplied, a star picker is shown —
 *                                    used by the videos page, where the target
 *                                    star is not implied by the route
 * @param {string}   [initialStarName]  the star the video belongs to now
 * @param {string[]} [defaultTags]    a new video's starting tags (its star's
 *                                    tags, on that star's page)
 * @param {Function} [starTagsFor]    name -> that star's tags, applied when a
 *                                    star is picked in the star picker or to
 *                                    move the video to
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
  onSave,
  onCancel,
  starOptions = null,
  initialStarName = '',
  defaultTags = [],
  starTagsFor = null,
  moveOptions = [],
  onMove,
}) => {
  const [formData, setFormData] = useState(() => ({
    ...EMPTY_VIDEO,
    ...initialValue,
    tags: Array.isArray(initialValue?.tags) ? initialValue.tags : [...defaultTags],
  }));
  const [starName, setStarName] = useState(initialStarName);
  const [error, setError] = useState('');

  // Tags that came from the picked star (not chosen by hand), so picking a
  // different star can swap them out without touching the user's own picks.
  const [starAddedTags, setStarAddedTags] = useState([]);

  const swapStarTags = (incoming) => {
    const kept = formData.tags.filter((tag) => !starAddedTags.includes(tag));
    const added = incoming.filter((tag) => !kept.includes(tag));
    setFormData((prev) => ({ ...prev, tags: [...kept, ...added] }));
    setStarAddedTags(added);
  };

  const handleStarChange = (name) => {
    swapStarTags(starTagsFor?.(name) || []);
    setStarName(name);
  };

  // While choosing where to move the video: { to, tagsBefore }, where
  // tagsBefore are its tags that come from its present star. Otherwise null.
  const [moving, setMoving] = useState(null);

  const startMoving = () => {
    const present = starTagsFor?.(initialStarName) || [];
    const tagsBefore = formData.tags.filter((tag) => present.includes(tag));
    setStarAddedTags(tagsBefore);
    setMoving({ to: '', tagsBefore });
  };

  const handleMoveTarget = (name) => {
    swapStarTags(starTagsFor?.(name) || []);
    setMoving((prev) => ({ ...prev, to: name }));
  };

  const stopMoving = () => {
    if (moving.to) swapStarTags(moving.tagsBefore);
    setMoving(null);
    setError('');
  };

  /** Runs `send` when the form is complete; otherwise says what is missing. */
  const submit = (send) => {
    if (!formData.name.trim() || !formData.imageUrl.trim()) {
      setError('A name and an image link are both required.');
      return;
    }
    if (starOptions && !starName) {
      setError('Choose which star this video belongs to.');
      return;
    }

    setError('');
    send();
  };

  const handleSave = () => submit(() => onSave(starOptions ? { ...formData, starName } : formData));
  const handleMove = () => submit(() => onMove(formData, moving.to));

  const buttons = moving ? (
    <div className="video-move" role="group" aria-label="Move to another star">
      <span className="field-label">Move to</span>
      <Dropdown
        value={moving.to}
        options={moveOptions}
        onSelect={handleMoveTarget}
        placeholder="Select a star"
        openUp
        defaultOpen
      />
      <button type="button" onClick={stopMoving} className="btn">Back</button>
      <button type="button" onClick={handleMove} className="btn btn--primary" disabled={!moving.to}>Move</button>
    </div>
  ) : (
    <>
      {moveOptions.length > 0 && (
        <button type="button" onClick={startMoving} className="btn modal-buttons-start" title="Move to another star">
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
      <VideoFormFields formData={formData} setFormData={setFormData} tags={tags} onCreateTag={onCreateTag}>
        {starOptions && (
          <div className="field">
            <span className="field-label">Star</span>
            <Dropdown
              value={starName}
              options={starOptions}
              onSelect={handleStarChange}
              placeholder="Select a star"
            />
          </div>
        )}
      </VideoFormFields>
    </Modal>
  );
};

export default VideoDialog;
