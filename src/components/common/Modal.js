import { useEffect, useId, useRef } from 'react';
import Icon from './Icon';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useScrollLock } from '../../hooks/useScrollLock';

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled)';

/** A mouse or trackpad, so putting the cursor in a field won't open a keyboard over the form. */
const hasPointer = () => Boolean(window.matchMedia?.('(hover: hover)').matches);

/**
 * The frame every pop-up uses: a title and close button, the content (the only
 * part that scrolls), then the message and buttons, always in view.
 *
 * Esc and the close button both call `onClose`. The keyboard stays inside
 * while it is open, and goes back to where it was afterwards.
 *
 * @param {string}   title
 * @param {Function} onClose
 * @param {React.ReactNode} footer    the buttons
 * @param {string}   [error]          why it can't be saved
 * @param {string}   [className]      extra classes for the dialog, e.g. "modal-dialog--wide"
 * @param {string}   [role]           "alertdialog" for a question that needs an answer
 * @param {boolean}  [startInFirstField]  put the cursor in the first field
 * @param {boolean}  [closeOnBackdrop]    a click outside closes it too; not for
 *                                        forms, where a slip would lose what was typed
 */
const Modal = ({
  title,
  onClose,
  footer,
  error,
  className = '',
  overlayClassName = '',
  role = 'dialog',
  startInFirstField = false,
  closeOnBackdrop = false,
  children,
}) => {
  const titleId = useId();
  const dialogRef = useRef(null);
  useEscapeKey(onClose);
  useScrollLock();

  useEffect(() => {
    const opener = document.activeElement;
    const dialog = dialogRef.current;
    const field = startInFirstField && hasPointer() ? dialog.querySelector('.modal-scroll input, .modal-scroll button') : null;
    if (!dialog.contains(opener)) (field || dialog).focus({ preventScroll: true });
    return () => opener?.focus?.({ preventScroll: true });
    // Only when it opens and closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const keepFocusInside = (event) => {
    if (event.key !== 'Tab') return;
    const dialog = dialogRef.current;
    const items = [...dialog.querySelectorAll(FOCUSABLE)].filter((item) => item.offsetParent);
    if (!items.length) return;
    const [first, last] = [items[0], items[items.length - 1]];
    const at = document.activeElement;
    if (event.shiftKey && (at === first || at === dialog)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && at === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className={`modal-overlay ${overlayClassName}`.trim()}
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`modal-dialog ${className}`.trim()}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={keepFocusInside}
      >
        <div className="modal-header">
          <h2 className="modal-title" id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close" title="Close (Esc)">
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="modal-scroll">{children}</div>

        {error && (
          <p className="modal-error message message--error" role="alert">
            <Icon name="alert-triangle" size={16} />
            {error}
          </p>
        )}

        {footer && <div className="modal-buttons">{footer}</div>}
      </div>
    </div>
  );
};

export default Modal;
