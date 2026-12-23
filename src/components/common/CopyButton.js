import { useState, useEffect, useRef } from 'react';
import Icon from './Icon';
import './CopyButton.css';

/** How long the tick (or the failure note) shows before the copy icon returns. */
const FEEDBACK_MS = 1500;

/**
 * Small icon button that copies `text`, then shows a tick for a moment.
 *
 * @param {string} text   what lands on the clipboard
 * @param {string} label  what is being copied, for the tooltip and screen
 *                        readers, e.g. "star name"
 */
const CopyButton = ({ text, label }) => {
  const [result, setResult] = useState(null); // null | 'copied' | 'failed'
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    let outcome = 'copied';
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // No permission, or a page not served over https/localhost.
      outcome = 'failed';
    }
    setResult(outcome);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setResult(null), FEEDBACK_MS);
  };

  const message = { copied: 'Copied', failed: "Couldn't copy" }[result] || `Copy ${label}`;

  return (
    <button
      type="button"
      className={`copy-btn ${result ? `is-${result}` : ''}`.trim()}
      onClick={copy}
      aria-label={message}
      title={message}
    >
      <Icon name={{ copied: 'check', failed: 'alert-triangle' }[result] || 'copy'} size={14} />
    </button>
  );
};

export default CopyButton;
