import { memo, useCallback, useState } from 'react';
import InstagramSetup from './InstagramSetup';
import EmptyState from '../common/EmptyState';
import Icon from '../common/Icon';
import MediaImage from '../common/MediaImage';
import PageHeader from '../common/PageHeader';
import PasteInput from '../common/PasteInput';
import ShowMore from '../common/ShowMore';
import { askToConfirm } from '../common/feedback';
import * as instagramAuth from '../../services/instagramAuth';
import * as instagramService from '../../services/instagramService';
import { usePaged } from '../../hooks/usePaged';
import { useRemoteRefresh } from '../../hooks/useRemoteRefresh';
import { timeAgo } from '../../utils/dateUtils';
import { useLatestPosts } from './useLatestPosts';
import './instagram.css';

const PAGE_SIZE = 50;

/** Problems that logging in again can solve. */
const NEEDS_LOGIN = ['login', 'account', 'permission'];

const describeProblem = ({ kind, message, username }) =>
  ({
    login: 'Your Instagram login has ended. Log in again to see new posts.',
    account:
      'That login came without an Instagram account. Yours has to be a Creator or Business account that is linked to a Facebook Page of yours.',
    permission: 'The login doesn’t allow reading posts. Log in again and allow everything it asks for.',
    limit: 'Instagram answers only so many requests an hour, and they are used up. Try again later.',
    offline: 'Instagram can’t be reached right now.',
  }[kind] || `Instagram gave an error${username ? ` for @${username}` : ''}: ${message}`);

/**
 * One account, as a picture of its latest post. The whole card opens the post
 * on Instagram, and the name opens the account.
 */
const AccountCard = memo(({ username, entry, isLoading, onRemove }) => {
  const post = entry?.post;
  const newTab = { target: '_blank', rel: 'noopener noreferrer' };

  return (
    <div className="media-card cover-card cover-card--upright">
      <div className="media-card-image">
        {isLoading && !entry ? (
          <div className="skeleton ig-loading" />
        ) : (
          <MediaImage src={post?.image} fallback={username.charAt(0)} />
        )}
        {post?.isVideo && (
          <span className="badge ig-video" role="img" aria-label="Video">
            <Icon name="play" size={12} />
          </span>
        )}
      </div>
      <div className="cover-card-name">
        <h2 className="ig-heading">
          <a
            className={post ? 'ig-name' : 'card-link'}
            href={instagramService.profileUrl(username)}
            title={entry?.hidden ? 'Instagram only shares the posts of Creator and Business accounts' : undefined}
            {...newTab}
          >
            @{username}
          </a>
        </h2>
        {post && (
          <a
            className="card-link ig-detail"
            href={post.url}
            title={post.caption || undefined}
            aria-label={`Latest post of @${username}, ${timeAgo(post.postedAt)}`}
            {...newTab}
          >
            {timeAgo(post.postedAt)}
          </a>
        )}
        {entry && !post && (
          <p className="ig-detail">{entry.hidden ? 'Personal account or wrong name' : 'No posts yet'}</p>
        )}
      </div>
      <div className="card-actions">
        <button
          type="button"
          className="action-btn delete-btn"
          onClick={() => onRemove(username)}
          title="Remove account"
          aria-label={`Remove @${username}`}
        >
          <Icon name="trash" size={15} />
        </button>
      </div>
    </div>
  );
});

AccountCard.displayName = 'InstagramAccountCard';

const InstagramPage = () => {
  const [accounts, setAccounts] = useState(instagramService.getAccounts);
  const [appId, setAppId] = useState(instagramService.getAppId);
  const [newAccount, setNewAccount] = useState('');
  const [error, setError] = useState('');
  const [showSetup, setShowSetup] = useState(false);

  useRemoteRefresh(
    useCallback(() => {
      setAccounts(instagramService.getAccounts());
      setAppId(instagramService.getAppId());
    }, [])
  );

  const { visible, remaining, showMore } = usePaged(accounts, PAGE_SIZE);
  const { login, posts, isLoading, problem, refresh } = useLatestPosts(visible);
  const needsLogin = !login || NEEDS_LOGIN.includes(problem?.kind);

  const logIn = () => {
    if (!appId) {
      setShowSetup(true);
      return;
    }
    // A login that found no account, or wasn't allowed to read, may be for a
    // Page in a business portfolio: that takes extra permissions.
    instagramAuth.startLogin(appId, { portfolio: ['account', 'permission'].includes(problem?.kind) });
  };

  const handleSetUp = () => {
    const saved = instagramService.getAppId();
    setAppId(saved);
    setShowSetup(false);
    instagramAuth.startLogin(saved);
  };

  const handleLogOut = () =>
    askToConfirm({
      title: 'Log out of Instagram?',
      message: 'Your list of accounts stays.',
      confirmLabel: 'Log out',
      tone: 'primary',
      onConfirm: instagramAuth.logOut,
    });

  const handleAdd = (event) => {
    event.preventDefault();
    const result = instagramService.addAccount(newAccount);
    setError(result.error || '');
    if (result.error) return;
    setAccounts(result.accounts);
    setNewAccount('');
  };

  const handleRemove = useCallback(
    (username) =>
      askToConfirm({
        title: `Remove @${username}?`,
        message: 'It is only taken off this list. Nothing changes on Instagram.',
        confirmLabel: 'Remove',
        onConfirm: () => setAccounts(instagramService.removeAccount(username)),
      }),
    []
  );

  return (
    <main className="page">
      <PageHeader
        title="Instagram"
        count={accounts.length}
        actions={
          <form className="add-form" onSubmit={handleAdd}>
            <PasteInput
              what="the username"
              type="text"
              className="input"
              placeholder="Username or link"
              aria-label="Instagram username or profile link"
              aria-invalid={Boolean(error)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck="false"
              value={newAccount}
              onChange={(event) => {
                setNewAccount(event.target.value);
                setError('');
              }}
            />
            <button type="submit" className="btn btn--primary" disabled={!newAccount.trim()}>
              <Icon name="plus" size={16} strokeWidth={2.4} />
              Add account
            </button>
          </form>
        }
      >
        {login && (
          <div className="ig-login">
            <button type="button" className="chip" onClick={handleLogOut} title="Log out of Instagram">
              <span className="chip-text">{login.username ? `@${login.username}` : 'Logged in'}</span>
              <Icon name="log-out" size={13} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={refresh}
              disabled={isLoading}
              title="Look for new posts"
              aria-label="Look for new posts"
            >
              <Icon name="refresh" size={16} className={isLoading ? 'ig-spinning' : ''} />
            </button>
          </div>
        )}
      </PageHeader>

      {error && (
        <p className="message message--error page-message" role="alert">
          <Icon name="alert-triangle" size={16} />
          {error}
        </p>
      )}

      {(!login || problem) && (
        <div
          className={`message page-message ig-status ${problem ? 'message--error' : ''}`.trim()}
          role={problem ? 'alert' : undefined}
        >
          <Icon name={problem ? 'alert-triangle' : 'instagram'} size={18} />
          <p>{problem ? describeProblem(problem) : 'Log in to see the latest post of each account.'}</p>
          <div className="ig-status-actions">
            {!login && appId && (
              <button type="button" className="btn btn--text" onClick={() => setShowSetup(true)}>Set-up</button>
            )}
            {needsLogin ? (
              <button type="button" className="btn btn--primary btn--small" onClick={logIn}>
                {problem ? 'Log in again' : 'Log in to Instagram'}
              </button>
            ) : (
              <button type="button" className="btn btn--small" onClick={refresh}>Try again</button>
            )}
          </div>
        </div>
      )}

      {accounts.length === 0 ? (
        <EmptyState
          icon="instagram"
          title="No accounts yet"
          hint="Type an Instagram username above to add your first one."
        />
      ) : (
        <div className="card-grid card-grid--upright">
          {visible.map((username) => (
            <AccountCard
              key={username}
              username={username}
              entry={posts[username]}
              isLoading={isLoading}
              onRemove={handleRemove}
            />
          ))}
        </div>
      )}
      <ShowMore remaining={remaining} onShowMore={showMore} />

      {showSetup && <InstagramSetup onSaved={handleSetUp} onClose={() => setShowSetup(false)} />}
    </main>
  );
};

export default InstagramPage;
