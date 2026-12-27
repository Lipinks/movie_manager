import Icon from './Icon';

/** Something the page is filtered by; clicking it takes the filter away. */
export const FilterChip = ({ children, clearLabel, onClear }) => (
  <button type="button" className="chip is-active" onClick={onClear} aria-label={clearLabel} title={clearLabel}>
    <span className="chip-text">{children}</span>
    <Icon name="x" size={14} strokeWidth={2.5} />
  </button>
);

const CHOICES = [
  { matchAll: false, label: 'Any tag', hint: 'Show what has at least one of these tags' },
  { matchAll: true, label: 'All tags', hint: 'Show only what has all of these tags' },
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

/**
 * The tags a page is filtered by, for beside its title.
 *
 * @param {string[]} tags
 * @param {(tag: string) => void} onRemove
 * @param {boolean} matchAll
 * @param {(matchAll: boolean) => void} onMatchAll
 */
const TagFilter = ({ tags, onRemove, matchAll, onMatchAll }) => (
  <>
    {tags.map((tag) => (
      <FilterChip key={tag} clearLabel={`Stop filtering by ${tag}`} onClear={() => onRemove(tag)}>{tag}</FilterChip>
    ))}
    {tags.length > 1 && <MatchSwitch matchAll={matchAll} onChange={onMatchAll} />}
  </>
);

export default TagFilter;
