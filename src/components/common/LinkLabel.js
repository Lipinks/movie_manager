import Icon from './Icon';
import { toHttpUrl } from '../../utils/url';

/**
 * The label of a link field, with a link symbol beside it that opens what the
 * field holds in a new tab: to look at a picture or a page without leaving
 * the form. While the field holds no web address the symbol is dimmed.
 *
 * Like the paste button, it is left out of the Tab order, so the fields of a
 * form stay one Tab apart.
 *
 * @param {string} value  what the field holds
 * @param {string} what   what it is, for the symbol's name: "the image link"
 */
const LinkLabel = ({ value, what, children }) => {
  const href = toHttpUrl(value);
  const symbol = <Icon name="link" size={13} />;

  return (
    <span className="field-head">
      <span className="field-label">{children}</span>
      {href ? (
        <a
          className="field-open"
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          tabIndex={-1}
          aria-label={`Open ${what}`}
          title={`Open ${what}`}
        >
          {symbol}
        </a>
      ) : (
        <span className="field-open is-off" aria-hidden="true">{symbol}</span>
      )}
    </span>
  );
};

export default LinkLabel;
