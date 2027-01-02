import { useState, useMemo, useEffect, useRef, useDeferredValue, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import Icon from '../common/Icon';
import MediaImage from '../common/MediaImage';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { pathWithTags } from '../../hooks/useFilters';
import { useScrollLock } from '../../hooks/useScrollLock';
import { buildIndex, search, isLongEnough, MIN_QUERY_LENGTH } from '../../services/searchService';
import { getFaviconUrl, toHttpUrl } from '../../utils/url';
import { viewerUrl } from '../../utils/driveImage';
import { countOf } from '../../utils/text';
import { SHOW_INSTAGRAM } from '../../features';
import './SearchPanel.css';

/** Results shown per group before "Show all" / "See all". */
const PER_GROUP = 5;
/** Cap for an expanded group, so one huge group can't flood the panel. */
const EXPANDED_LIMIT = 100;

const openInNewTab = (url) => window.open(url, '_blank', 'noopener,noreferrer');

/** What stands beside a result's name: its picture (or an icon), and a line about it. */
const describe = (group, item) => {
  switch (group) {
    case 'stars':
      return { shape: 'is-round', image: item.imageUrl, detail: countOf(item.videoCount, 'video') };
    case 'videos':
      return { image: item.imageUrl, detail: [item.starName, item.tags.join(', ')].filter(Boolean).join(' · ') };
    case 'categories':
      return { shape: 'is-icon', icon: 'tag', detail: countOf(item.videoCount, 'video') };
    case 'instagram':
      return { shape: 'is-round', image: item.imageUrl, icon: 'instagram', detail: 'Opens on Instagram' };
    case 'updates':
      return {
        shape: 'is-icon',
        image: getFaviconUrl(item.url, 32),
        icon: 'globe',
        detail: item.hostname + (item.isVPN ? ' · VPN required' : ''),
      };
    default:
      return { image: item.image.thumbnailLink, icon: 'image', detail: item.folderName };
  }
};

const ResultRow = ({ group, item }) => {
  const { shape = '', image, icon, detail } = describe(group, item);
  return (
    <>
      <span className={`search-thumb ${shape}`.trim()}>
        <MediaImage src={image} fallback={icon ? <Icon name={icon} size={18} /> : item.title.charAt(0)} />
      </span>
      <span className="search-row-text">
        <span className="search-row-title">{item.title}</span>
        <span className="search-row-detail">{detail}</span>
      </span>
    </>
  );
};

/**
 * Search everything, from one box. Opened from the header's search button or
 * with Ctrl/⌘+K or "/". Arrow keys move, Enter opens, Esc closes.
 */
const SearchPanel = ({ onClose }) => {
  const navigate = useNavigate();

  // Closed without picking anything: the keyboard goes back to where it was.
  const [opener] = useState(() => document.activeElement);
  const close = () => {
    onClose();
    opener?.focus?.({ preventScroll: true });
  };
  useEscapeKey(close);
  useScrollLock();
  // A fresh snapshot per opening, so recent edits and synced changes show.
  const index = useMemo(() => buildIndex(), []);
  const [query, setQuery] = useState('');
  // Keeps typing responsive even if a keystroke's results take a moment to draw.
  const deferredQuery = useDeferredValue(query);
  const groups = useMemo(() => search(index, deferredQuery), [index, deferredQuery]);

  const [expanded, setExpanded] = useState(() => new Set());
  const [active, setActive] = useState(0);
  const listRef = useRef(null);

  /** Every selectable line, in display order: results plus "show all" lines. */
  const rows = useMemo(
    () =>
      groups.flatMap((group) => {
        const limit = expanded.has(group.key) ? EXPANDED_LIMIT : PER_GROUP;
        const lines = group.items.slice(0, limit).map((item) => ({ id: item.id, group: group.key, item }));
        if (group.total > lines.length) {
          lines.push(
            group.key === 'videos'
              ? { id: 'videos-see-all', group: group.key, kind: 'see-all', total: group.total }
              : { id: `${group.key}-show-all`, group: group.key, kind: 'expand', total: group.total }
          );
        }
        return lines;
      }),
    [groups, expanded]
  );

  // A new query starts from the top result.
  useEffect(() => setActive(0), [deferredQuery]);

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [active]);

  const choose = useCallback(
    (row) => {
      if (!row) return;
      if (row.kind === 'expand') {
        setExpanded((prev) => new Set(prev).add(row.group));
        return;
      }
      if (row.kind === 'see-all') {
        navigate(`/videos?q=${encodeURIComponent(deferredQuery.trim())}`);
      } else if (row.group === 'stars') {
        navigate(`/actor/${encodeURIComponent(row.item.starKey)}`);
      } else if (['videos', 'instagram', 'updates'].includes(row.group)) {
        const url = toHttpUrl(row.item.url);
        if (url) openInNewTab(url);
      } else if (row.group === 'categories') {
        navigate(pathWithTags('/videos', [row.item.title]));
      } else if (row.group === 'gallery') {
        const url = viewerUrl(row.item.image);
        if (url) openInNewTab(url);
        else navigate('/gallery');
      }
      onClose();
    },
    [navigate, deferredQuery, onClose]
  );

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!rows.length) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((index) => (index + step + rows.length) % rows.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(rows[active]);
    } else if (event.key === 'Tab') {
      // The input is the only focusable part; keep focus inside the panel.
      event.preventDefault();
    }
  };

  const activeId = rows[active] ? `search-option-${rows[active].id}` : undefined;
  let rowIndex = -1;

  const hint = !deferredQuery.trim()
    ? `Type at least ${MIN_QUERY_LENGTH} letters to search actors, videos, categories` +
      `${SHOW_INSTAGRAM ? ', Instagram accounts' : ''} and Updates sites. ` +
      'Gallery photos are searched in the folders you’ve opened this visit.'
    : !isLongEnough(deferredQuery)
    ? `Keep typing: search starts at ${MIN_QUERY_LENGTH} letters.`
    : groups.length === 0
    ? `Nothing matches “${deferredQuery.trim()}”.`
    : null;

  return createPortal(
    <div
      className="modal-overlay search-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="modal-dialog search-panel" role="dialog" aria-modal="true" aria-label="Search">
        <div className="search-bar">
          <Icon name="search" size={20} />
          <input
            className="search-input"
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search actors, videos, categories, sites and photos"
            aria-label="Search"
            role="combobox"
            aria-expanded={rows.length > 0}
            aria-controls="search-results"
            aria-activedescendant={activeId}
            autoComplete="off"
            spellCheck="false"
            enterKeyHint="go"
            autoFocus
          />
          <button type="button" className="icon-btn" onClick={close} aria-label="Close search" title="Close (Esc)">
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="search-results" id="search-results" role="listbox" aria-label="Results" ref={listRef}>
          {hint && <p className="search-hint">{hint}</p>}

          {groups.map((group) => (
            <div className="search-group" key={group.key} role="group" aria-label={group.label}>
              <div className="search-group-label" aria-hidden="true">
                {group.label}
                <span>{group.total.toLocaleString()}</span>
              </div>
              {rows
                .filter((row) => row.group === group.key)
                .map((row) => {
                  rowIndex += 1;
                  const index = rowIndex;
                  const isActive = index === active;
                  return (
                    <div
                      key={row.id}
                      id={`search-option-${row.id}`}
                      role="option"
                      aria-selected={isActive}
                      className={`search-row ${row.kind ? 'search-row--more' : ''}`.trim()}
                      onMouseMove={() => !isActive && setActive(index)}
                      onClick={() => choose(row)}
                    >
                      {!row.kind && <ResultRow group={row.group} item={row.item} />}
                      {row.kind === 'expand' && <>Show all {row.total.toLocaleString()}</>}
                      {row.kind === 'see-all' && (
                        <>
                          See all {row.total.toLocaleString()} videos
                          <Icon name="arrow-right" size={15} />
                        </>
                      )}
                    </div>
                  );
                })}
            </div>
          ))}
        </div>

        <div className="search-keys" aria-hidden="true">
          <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
          <span><kbd>Enter</kbd> open</span>
          <span><kbd>Esc</kbd> close</span>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default SearchPanel;
