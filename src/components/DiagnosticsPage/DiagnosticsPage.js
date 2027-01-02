import { useReducer, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../common/EmptyState';
import Icon from '../common/Icon';
import PageHeader from '../common/PageHeader';
import VideoDialog from '../common/VideoDialog';
import askToDeleteTag from '../common/askToDeleteTag';
import EditStarDialog from '../StarDetails/EditStarDialog/EditStarDialog';
import afterStarEdit from '../StarDetails/EditStarDialog/afterStarEdit';
import * as favoritesService from '../../services/favoritesService';
import * as pictureCheck from '../../services/pictureCheckService';
import * as starsService from '../../services/starsService';
import * as tagService from '../../services/tagService';
import { isSameStar, toDisplayName } from '../../utils/starName';
import { countOf } from '../../utils/text';
import { toHttpUrl } from '../../utils/url';
import runDiagnostics from './runDiagnostics';
import './DiagnosticsPage.css';

/** Below this many pictures, all of them failing says little about the connection. */
const ENOUGH_TO_DOUBT_THE_CONNECTION = 5;

/** One star or video without a picture: what it is, the link that failed, and Edit. */
const Row = ({ name, starName, address, onEdit }) => {
  const link = toHttpUrl(address);

  return (
    <li className="diagnostics-row">
      <div className="diagnostics-row-text">
        <span className="diagnostics-row-name">{name}</span>
        {starName && (
          <Link className="diagnostics-row-star" to={`/actor/${encodeURIComponent(starName)}`}>
            {starName}
          </Link>
        )}
        {/* Only a web address becomes a link; anything else is shown as it was typed. */}
        {link ? (
          <a className="diagnostics-row-address" href={link} target="_blank" rel="noopener noreferrer">
            {address}
          </a>
        ) : (
          <span className="diagnostics-row-address">{address || 'No image link'}</span>
        )}
      </div>
      <button type="button" className="btn btn--small" onClick={onEdit} aria-label={`Edit ${name}`}>
        <Icon name="edit" size={15} />
        Edit
      </button>
    </li>
  );
};

const Group = ({ title, rows, children }) =>
  rows.length > 0 && (
    <section className="diagnostics-group" aria-label={title}>
      <h2 className="diagnostics-group-title">
        {title}
        <span className="page-count">{rows.length.toLocaleString()}</span>
      </h2>
      <ul className="diagnostics-list">{children}</ul>
    </section>
  );

/**
 * Where "Run diagnostics" shows what it found: the stars and the videos whose
 * picture doesn't load, each with the Edit pop-up to give it another. Nothing
 * is tried until the button, here or in the menu, is pressed.
 *
 * @param {object[]} stars          the roster, which App owns
 * @param {Function} onStarsUpdate  saves the roster
 */
const DiagnosticsPage = ({ stars = [], onStarsUpdate }) => {
  // A new state comes with every answer and every change to the stars or the
  // videos, so what is read here is never behind.
  const state = useSyncExternalStore(pictureCheck.subscribe, pictureCheck.getState);
  const { stars: starRows, videos: videoRows } = pictureCheck.getProblems();

  /** `{ star }` or `{ video }`: what the Edit pop-up is open for. */
  const [editing, setEditing] = useState(null);
  /** The tags a pop-up offers are read again after one is made or deleted. */
  const [, readTagsAgain] = useReducer((count) => count + 1, 0);

  const { status, checked, failed, total } = state;
  const running = status === 'running';
  const found = starRows.length + videoRows.length;

  const nameOfStar = (key) => starsService.findByName(stars, key)?.Name || toDisplayName(key);

  const handleSaveStar = (updated) => {
    onStarsUpdate(stars.map((star) => (isSameStar(star.Name, updated.Name) ? updated : star)));
    afterStarEdit(editing.star, updated);
    setEditing(null);
  };

  const handleSaveVideo = (video) => {
    favoritesService.update(editing.video.starName, editing.video.id, video);
    setEditing(null);
  };

  const handleCreateTag = (typed) => {
    const tag = tagService.addTag(typed);
    readTagsAgain();
    return tag;
  };

  const handleDeleteTag = (tag, onDeleted) =>
    askToDeleteTag('video', tag, () => {
      onDeleted();
      readTagsAgain();
    });

  const summary = () => {
    if (running) return `Tried ${checked.toLocaleString()} of ${countOf(total.toLocaleString(), 'picture')}…`;

    const parts = [
      status === 'stopped'
        ? `Stopped after ${checked.toLocaleString()} of ${countOf(total.toLocaleString(), 'picture')}.`
        : `Tried ${countOf(total.toLocaleString(), 'picture')}.`,
      `${countOf(starRows.length, 'actor')} and ${countOf(videoRows.length, 'video')} are without a picture.`,
    ];
    if (failed === total && total >= ENOUGH_TO_DOUBT_THE_CONNECTION) {
      parts.push('Every picture failed, so the trouble may be the internet connection.');
    }
    return parts.join(' ');
  };

  return (
    <main className="page diagnostics">
      <PageHeader
        title="Diagnostics"
        count={status === 'idle' ? undefined : found}
        actions={
          running ? (
            <button type="button" className="btn" onClick={pictureCheck.stop}>Stop</button>
          ) : (
            <button type="button" className="btn btn--primary" onClick={runDiagnostics}>
              <Icon name="activity" size={16} />
              Run diagnostics
            </button>
          )
        }
      />

      {status === 'idle' ? (
        <EmptyState
          icon="activity"
          title="Nothing has been checked yet"
          hint="Run diagnostics tries the picture of every actor and every video, and lists the ones that don’t load."
        />
      ) : (
        <>
          <div className="diagnostics-status">
            <p role="status">{summary()}</p>
            {running && (
              <div
                className="diagnostics-progress"
                role="progressbar"
                aria-label="Pictures tried"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={checked}
              >
                <span style={{ width: `${total ? (checked / total) * 100 : 0}%` }} />
              </div>
            )}
          </div>

          {found === 0 && !running && (
            <EmptyState
              icon="check-circle"
              title={status === 'stopped' ? 'Nothing found so far' : 'Every picture loads'}
              hint={status === 'stopped' ? 'Run diagnostics again to try the rest.' : undefined}
            />
          )}

          <Group title="Actors" rows={starRows}>
            {starRows.map(({ star, address }) => (
              <Row key={star.Name} name={star.Name} address={address} onEdit={() => setEditing({ star })} />
            ))}
          </Group>

          <Group title="Videos" rows={videoRows}>
            {videoRows.map(({ video, address }) => (
              <Row
                key={`${video.starName}::${video.id}`}
                name={video.name}
                starName={nameOfStar(video.starName)}
                address={address}
                onEdit={() => setEditing({ video })}
              />
            ))}
          </Group>
        </>
      )}

      {editing?.star && (
        <EditStarDialog star={editing.star} onSave={handleSaveStar} onCancel={() => setEditing(null)} />
      )}

      {editing?.video && (
        <VideoDialog
          key={editing.video.id}
          title="Edit Video"
          saveLabel="Save Changes"
          initialValue={editing.video}
          tags={tagService.getTags()}
          onCreateTag={handleCreateTag}
          onDeleteTag={handleDeleteTag}
          onSave={handleSaveVideo}
          onCancel={() => setEditing(null)}
        />
      )}
    </main>
  );
};

export default DiagnosticsPage;
