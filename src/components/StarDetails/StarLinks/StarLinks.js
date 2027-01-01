import { useState } from 'react';
import Icon from '../../common/Icon';
import PasteInput from '../../common/PasteInput';
import SidebarSection from '../../VideosPage/SidebarSection';
import * as starsService from '../../../services/starsService';
import { toShortUrl } from '../../../utils/url';
import './StarLinks.css';

/**
 * A star's saved site addresses, in the sidebar of the star's page. Each row
 * opens its site; the box at the end adds another on Enter.
 *
 * @param {object} star
 * @param {(star: object) => void} onChange  receives the star with its new links
 */
const StarLinks = ({ star, onChange }) => {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const links = starsService.getLinks(star);

  const handleAdd = (event) => {
    event.preventDefault();
    if (!typed.trim()) return;

    const result = starsService.addLink(star, typed);
    setError(result.error || '');
    if (result.error) return;
    setTyped('');
    onChange(result.star);
  };

  return (
    <SidebarSection title="Sites" count={links.length}>
      {links.length > 0 && (
        <ul className="star-links-list">
          {links.map((url) => (
            <li key={url} className="star-link-row">
              <a href={url} target="_blank" rel="noopener noreferrer" title={url}>
                {toShortUrl(url)}
              </a>
              <button
                type="button"
                className="icon-btn icon-btn--danger star-link-remove"
                onClick={() => onChange(starsService.removeLink(star, url))}
                aria-label={`Remove ${toShortUrl(url)}`}
                title="Remove"
              >
                <Icon name="trash" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleAdd}>
        <PasteInput
          what="the site"
          type="text"
          className="input star-links-input"
          inputMode="url"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck="false"
          placeholder="Add a site, press Enter"
          aria-label="Add a site"
          aria-invalid={Boolean(error)}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            setError('');
          }}
        />
        {error && <p className="star-links-error" role="alert">{error}</p>}
      </form>
    </SidebarSection>
  );
};

export default StarLinks;
