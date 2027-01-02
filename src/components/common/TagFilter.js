import { useId, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { sortTags } from '../../utils/tags';
import './TagFilter.css';

/** Something the page is filtered by; clicking it takes the filter away. */
export const FilterChip = ({ children, clearLabel, onClear }) => (
  <button type="button" className="chip is-active" onClick={onClear} aria-label={clearLabel} title={clearLabel}>
    <span className="chip-text">{children}</span>
    <Icon name="x" size={14} strokeWidth={2.5} />
  </button>
);

const CHOICES = [
  { matchAll: false, label: 'Any genre', hint: 'Show what has at least one of these genres' },
  { matchAll: true, label: 'All genres', hint: 'Show only what has all of these genres' },
];

/** For several tags: show what has any of them, or only what has them all. */
export const MatchSwitch = ({ matchAll, onChange }) => (
  <div className="segmented" role="group" aria-label="Show what has">
    {CHOICES.map((choice) => (
      <button
        key={choice.label}
        type="button"
        aria-pressed={choice.matchAll === matchAll}
        onClick={() => onChange(choice.matchAll)}
        title={choice.hint}
      >
        {choice.label}
      </button>
    ))}
  </div>
);

/** Every tag there is, to tick. It stays open, so several can be ticked in a row. */
const TagPanel = ({ id, names, tags, onToggle, onClose, tools }) => {
  useEscapeKey(onClose);

  return (
    <div className="tag-panel" id={id} role="group" aria-label="Categories">
      <div className="tag-panel-list">
        {names.map((name) => (
          <label key={name} className="chip tag-option">
            <input type="checkbox" className="tick" checked={tags.includes(name)} onChange={() => onToggle(name)} />
            <span className="chip-text">{name}</span>
          </label>
        ))}
      </div>
      {tools}
    </div>
  );
};

/**
 * Filters a page by one or more tags; goes in its PageHeader. A button beside
 * the title opens every tag there is below it. While that is closed, the ones
 * in use are listed beside the button.
 *
 * @param {string[]} options    the tags to choose from, in any order
 * @param {string[]} tags       the ones in use (see useFilters)
 * @param {(tag: string) => void} onToggle
 * @param {() => void} onClear
 * @param {boolean} matchAll
 * @param {(matchAll: boolean) => void} onMatchAll
 * @param {React.ReactNode} [children]  whatever else the page is filtered by
 */
const TagFilter = ({ options, tags, onToggle, onClear, matchAll, onMatchAll, children }) => {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const button = useRef(null);

  // A tag in use is always there to be unticked, even if it came with a link
  // and nothing on this page has it.
  const names = useMemo(() => sortTags([...options, ...tags]), [options, tags]);

  const close = () => {
    setOpen(false);
    button.current.focus({ preventScroll: true });
  };

  const tools = (
    <div className="tag-tools">
      <MatchSwitch matchAll={matchAll} onChange={onMatchAll} />
      <button type="button" className="btn btn--text" onClick={onClear} disabled={!tags.length}>
        Clear
      </button>
    </div>
  );

  return (
    <>
      <div className="page-header-filters">
        {names.length > 0 && (
          <button
            ref={button}
            type="button"
            className="btn btn--small"
            aria-expanded={open}
            aria-controls={open ? panelId : undefined}
            onClick={() => setOpen(!open)}
          >
            Filter by category
            <Icon name="chevron-down" size={15} />
          </button>
        )}
        {children}
        {!open &&
          tags.map((tag) => (
            <FilterChip key={tag} clearLabel={`Stop filtering by ${tag}`} onClear={() => onToggle(tag)}>{tag}</FilterChip>
          ))}
        {!open && tags.length > 1 && tools}
      </div>

      {open && names.length > 0 && (
        <TagPanel id={panelId} names={names} tags={tags} onToggle={onToggle} onClose={close} tools={tools} />
      )}
    </>
  );
};

export default TagFilter;
