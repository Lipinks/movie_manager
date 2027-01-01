import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

/** How long the tick (or the failure note) shows before the paste icon returns. */
const FEEDBACK_MS = 1500;

/**
 * Put text into a field as if it had been typed there, so that the field's
 * own onChange gets it, with the field's name and everything else it reads.
 */
const typeInto = (field, text) => {
  // React keeps its own `value` on the field itself; the browser's is one up.
  const { set } = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value');
  set.call(field, text);
  field.dispatchEvent(new Event('input', { bubbles: true }));
};

const SAYS = {
  pasted: 'Pasted',
  empty: 'Nothing is copied',
  failed: "Couldn't paste: allow this site to read the clipboard",
};

/**
 * A text field with a small button in it that pastes what was last copied, in
 * place of whatever the field holds. It takes everything an <input> takes.
 *
 * The button is left out of the Tab order: with the keyboard, Ctrl+V is the
 * faster way, and the fields of a form stay one Tab apart.
 *
 * @param {string} what  what goes in the field, for the button's name: "the name", "the video link"
 */
const PasteInput = ({ what, ...field }) => {
  const input = useRef(null);
  const [result, setResult] = useState(null); // null | 'pasted' | 'empty' | 'failed'
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const paste = async () => {
    let outcome = 'pasted';
    try {
      // The clipboard's line breaks and the space around it are not part of a name or a link.
      const text = (await navigator.clipboard.readText()).trim();
      if (text) typeInto(input.current, text);
      else outcome = 'empty';
    } catch {
      // No permission, or a page not served over https/localhost.
      outcome = 'failed';
    }
    input.current?.focus({ preventScroll: true });
    setResult(outcome);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setResult(null), FEEDBACK_MS);
  };

  const says = SAYS[result] || `Paste ${what}`;

  return (
    <span className="paste-field">
      <input ref={input} {...field} />
      {!field.disabled && (
        <button
          type="button"
          className={`paste-btn ${result ? `is-${result}` : ''}`.trim()}
          onClick={paste}
          tabIndex={-1}
          aria-label={says}
          title={says}
        >
          <Icon name={{ pasted: 'check', empty: 'alert-triangle', failed: 'alert-triangle' }[result] || 'clipboard'} size={14} />
        </button>
      )}
    </span>
  );
};

export default PasteInput;
