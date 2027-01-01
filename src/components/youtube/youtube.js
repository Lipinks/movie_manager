import { useState, useCallback, memo } from 'react';
import EmptyState from '../common/EmptyState';
import Icon from '../common/Icon';
import MediaImage from '../common/MediaImage';
import PageHeader from '../common/PageHeader';
import PasteInput from '../common/PasteInput';
import { askToConfirm, notify } from '../common/feedback';
import { undo } from '../common/undo';
import * as youtubeService from '../../services/youtubeService';
import { useRemoteRefresh } from '../../hooks/useRemoteRefresh';
import './youtube.css';

/** YouTube's own play button, so it is clear the video plays right here. */
const PlayMark = () => (
  <svg className="yt-play-mark" viewBox="0 0 68 48" width="60" height="42" aria-hidden="true">
    <path
      fill="#f00"
      d="M66.52,7.74c-0.78-2.93-2.49-5.41-5.42-6.19C55.79,.13,34,0,34,0S12.21,.13,6.9,1.55 C3.97,2.33,2.27,4.81,1.48,7.74C0.06,13.05,0,24,0,24s0.06,10.95,1.48,16.26c0.78,2.93,2.49,5.41,5.42,6.19 C12.21,47.87,34,48,34,48s21.79-0.13,27.1-1.55c2.93-0.78,4.64-3.26,5.42-6.19C67.94,34.95,68,24,68,24S67.94,13.05,66.52,7.74z"
    />
    <path fill="#fff" d="M 45,24 27,14 27,34" />
  </svg>
);

/** Shows only the thumbnail until it is clicked: a player each would be slow. */
const VideoCard = memo(({ url, number, onDelete }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const videoId = youtubeService.getVideoId(url);

  return (
    <div className="media-card">
      <div className="media-card-image">
        {isPlaying ? (
          <iframe
            className="yt-player"
            src={youtubeService.playerUrl(url)}
            title={`YouTube video ${number}`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            className="yt-play"
            onClick={() => setIsPlaying(true)}
            // An entry that is not a YouTube video is listed, but not played.
            disabled={!videoId}
            aria-label={`Play video ${number}`}
          >
            <MediaImage src={videoId && `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`} />
            <PlayMark />
          </button>
        )}
      </div>
      <div className="card-actions">
        <button
          type="button"
          className="action-btn delete-btn"
          onClick={() => onDelete(url)}
          title="Delete video"
          aria-label={`Delete video ${number}`}
        >
          <Icon name="trash" size={15} />
        </button>
      </div>
    </div>
  );
});

VideoCard.displayName = 'YoutubeVideoCard';

const YoutubePage = () => {
  const [videos, setVideos] = useState(youtubeService.getVideos);
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [error, setError] = useState('');

  useRemoteRefresh(useCallback(() => setVideos(youtubeService.getVideos()), []));

  const handleAdd = (event) => {
    event.preventDefault();
    const result = youtubeService.addVideo(newVideoUrl);
    setError(result.error || '');
    if (result.error) return;
    setVideos(result.videos);
    setNewVideoUrl('');
  };

  const handleDelete = useCallback(
    (url) =>
      askToConfirm({
        title: 'Delete this video?',
        message: 'It will be removed from your YouTube list.',
        confirmLabel: 'Delete',
        onConfirm: () => {
          // Looked up now, as the list may have changed while the question was open.
          const index = youtubeService.getVideos().indexOf(url);
          if (index === -1) return;
          setVideos(youtubeService.removeVideoAt(index));
          notify('Deleted the video.', 'ok', undo(() => youtubeService.restoreVideoAt(url, index)));
        },
      }),
    []
  );

  return (
    <main className="page">
      <PageHeader
        title="YouTube"
        count={videos.length}
        actions={
          <form className="add-form" onSubmit={handleAdd}>
            <PasteInput
              what="the YouTube link"
              type="text"
              className="input"
              placeholder="Paste a YouTube link or embed code"
              aria-label="YouTube video URL input"
              aria-invalid={Boolean(error)}
              autoComplete="off"
              value={newVideoUrl}
              onChange={(e) => {
                setNewVideoUrl(e.target.value);
                setError('');
              }}
            />
            <button type="submit" className="btn btn--primary" disabled={!newVideoUrl.trim()}>
              <Icon name="plus" size={16} strokeWidth={2.4} />
              Add Video
            </button>
          </form>
        }
      />

      {error && (
        <p className="message message--error page-message" role="alert">
          <Icon name="alert-triangle" size={16} />
          {error}
        </p>
      )}

      {videos.length === 0 ? (
        <EmptyState icon="youtube" title="No videos yet" hint="Paste a YouTube link above to add your first one." />
      ) : (
        <div className="card-grid yt-grid">
          {videos.map((url, index) => (
            <VideoCard key={url} url={url} number={index + 1} onDelete={handleDelete} />
          ))}
        </div>
      )}
    </main>
  );
};

export default YoutubePage;
