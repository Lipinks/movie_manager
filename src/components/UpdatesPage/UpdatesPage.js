import { useState, useCallback } from 'react';
import EmptyState from '../common/EmptyState';
import Icon from '../common/Icon';
import PageHeader from '../common/PageHeader';
import PasteInput from '../common/PasteInput';
import { askToConfirm, notify } from '../common/feedback';
import { undo } from '../common/undo';
import * as updatesService from '../../services/updatesService';
import { getFaviconUrl, toShortUrl } from '../../utils/url';
import { useRemoteRefresh } from '../../hooks/useRemoteRefresh';
import './UpdatesPage.css';

/** Above this many links, confirm before spraying tabs across the browser. */
const CONFIRM_THRESHOLD = 5;

const EMPTY_FORM = { name: '', url: '', isVPN: false };

/**
 * One saved site; the whole card opens it. The favicon is best-effort: if the
 * icon service cannot resolve one (or the request fails) it falls back to a
 * generic globe.
 */
const SiteCard = ({ site, onRemove }) => {
  const [iconFailed, setIconFailed] = useState(false);
  const faviconUrl = getFaviconUrl(site.url);

  return (
    <div className="media-card site-card">
      <span className="site-icon">
        {faviconUrl && !iconFailed ? (
          <img src={faviconUrl} alt="" width="24" height="24" loading="lazy" onError={() => setIconFailed(true)} />
        ) : (
          <Icon name="globe" size={22} strokeWidth={1.7} />
        )}
      </span>

      <div className="site-text">
        <a className="card-link site-name" href={site.url} target="_blank" rel="noopener noreferrer" title={site.url}>
          {site.name}
        </a>
        <span className="site-url">{toShortUrl(site.url)}</span>
        <span className={`site-vpn ${site.isVPN ? 'is-needed' : ''}`.trim()}>
          {site.isVPN ? 'VPN Required' : 'VPN Not Required'}
        </span>
      </div>

      <button
        type="button"
        className="icon-btn icon-btn--danger site-remove"
        onClick={() => onRemove(site)}
        title={`Remove ${site.name}`}
        aria-label={`Remove ${site.name}`}
      >
        <Icon name="trash" size={16} />
      </button>
    </div>
  );
};

const UpdatesPage = () => {
  const [sites, setSites] = useState(updatesService.getSites);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');

  useRemoteRefresh(useCallback(() => setSites(updatesService.getSites()), []));

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
    setError('');
  };

  const handleAdd = (e) => {
    e.preventDefault();
    const result = updatesService.addSite(form);
    setError(result.error || '');
    if (result.error) return;
    setSites(result.sites);
    setForm(EMPTY_FORM);
  };

  const handleRemove = (site) =>
    askToConfirm({
      title: `Remove ${site.name}?`,
      message: 'It will be taken off your Updates list.',
      confirmLabel: 'Remove',
      onConfirm: () => {
        const index = updatesService.getSites().findIndex((other) => other.id === site.id);
        setSites(updatesService.removeSite(site.id));
        notify(`Removed ${site.name}.`, 'ok', undo(() => updatesService.restoreSite(site, index)));
      },
    });

  /**
   * Open every saved link.
   *
   * `separateTabs` gives each link its own *named* target, so clicking again
   * reuses that same set of tabs instead of piling up a second copy of
   * everything. Without a name, each call spawns brand-new tabs.
   *
   * Browsers only allow a burst of window.open() calls inside a real user
   * gesture, and even then may block some. With `noopener` it returns null
   * whether or not the tab opened, so the message can't tell and covers both.
   */
  const openAll = (separateTabs) => {
    const open = () => {
      sites.forEach((site, index) => {
        window.open(site.url, separateTabs ? `updates-${site.id ?? index}` : '_blank', 'noopener,noreferrer');
      });
      notify(
        sites.length === 1
          ? `Opening ${sites[0].name}.`
          : `Opening ${sites.length} links. If some don't appear, allow pop-ups for this site.`
      );
    };

    if (sites.length <= CONFIRM_THRESHOLD) open();
    else {
      askToConfirm({
        title: `Open ${sites.length} links${separateTabs ? ' in new tabs' : ''}?`,
        confirmLabel: 'Open all',
        tone: 'primary',
        onConfirm: open,
      });
    }
  };

  return (
    <main className="page">
      <PageHeader
        title="Updates"
        count={sites.length}
        actions={
          sites.length > 0 && (
            <>
              <button type="button" className="btn open-all" onClick={() => openAll(false)}>
                <Icon name="external-link" size={16} />
                <span>Open All<span className="open-all-links"> Links</span></span>
              </button>
              <button type="button" className="btn open-all" onClick={() => openAll(true)}>
                <Icon name="layers" size={16} />
                <span>Open All<span className="open-all-links"> Links</span> in New Tabs</span>
              </button>
            </>
          )
        }
      />

      <form className="site-form" onSubmit={handleAdd}>
        <PasteInput
          what="the name"
          type="text"
          name="name"
          className="input"
          placeholder="Name"
          aria-label="Website name"
          autoComplete="off"
          value={form.name}
          onChange={handleChange}
        />
        <PasteInput
          what="the website link"
          type="text"
          name="url"
          className="input"
          placeholder="Website link (https://example.com)"
          aria-label="Website link"
          inputMode="url"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck="false"
          value={form.url}
          onChange={handleChange}
        />
        <label className="switch">
          <input type="checkbox" name="isVPN" checked={form.isVPN} onChange={handleChange} />
          VPN Required
        </label>
        <button type="submit" className="btn btn--primary">
          <Icon name="plus" size={16} strokeWidth={2.4} />
          Add Website
        </button>
        {error && (
          <p className="message message--error" role="alert">
            <Icon name="alert-triangle" size={16} />
            {error}
          </p>
        )}
      </form>

      {sites.length === 0 ? (
        <EmptyState icon="bell" title="No websites yet" hint="Add the ones you check for new videos above." />
      ) : (
        <div className="site-grid">
          {sites.map((site) => (
            <SiteCard key={site.id} site={site} onRemove={handleRemove} />
          ))}
        </div>
      )}
    </main>
  );
};

export default UpdatesPage;
