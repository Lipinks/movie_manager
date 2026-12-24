import { useEffect, useRef, useSyncExternalStore } from 'react';
import Icon from './Icon';
import Modal from './Modal';
import './feedback.css';

/**
 * Questions and short messages from anywhere in the app, in the app's own
 * style instead of the browser's confirm() and alert() boxes.
 *
 *   askToConfirm({ title: 'Delete this video?', confirmLabel: 'Delete', onConfirm });
 *   notify('3 images uploaded.');
 *
 * <Feedback /> shows them; App renders it once. Without it (a page rendered on
 * its own, as in tests) the browser's boxes are used.
 */

let state = { question: null, toasts: [] };
const listeners = new Set();
let shown = 0; // mounted <Feedback /> components

const update = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
};

/**
 * @param {string}   title         the question
 * @param {string}   [message]     what will happen
 * @param {string}   confirmLabel  the button that goes ahead
 * @param {'danger'|'primary'} [tone]  red for anything that deletes or overwrites
 * @param {Function} onConfirm     called straight from the click, so it may open tabs
 */
export const askToConfirm = ({ title, message, confirmLabel, tone = 'danger', onConfirm }) => {
  if (!shown) {
    if (window.confirm([title, message].filter(Boolean).join('\n\n'))) onConfirm();
    return;
  }
  update({ question: { title, message, confirmLabel, tone, onConfirm } });
};

let lastId = 0;

/** @param {'ok'|'error'} [tone]  errors stay longer */
export const notify = (message, tone = 'ok') => {
  if (!shown) {
    window.alert(message);
    return;
  }
  lastId += 1;
  // A few at most: older ones make room.
  update({ toasts: [...state.toasts.slice(-2), { id: lastId, message, tone }] });
};

const dismiss = (id) => update({ toasts: state.toasts.filter((toast) => toast.id !== id) });

const Toast = ({ id, message, tone }) => {
  useEffect(() => {
    const timer = setTimeout(() => dismiss(id), tone === 'error' ? 9000 : 4000);
    return () => clearTimeout(timer);
  }, [id, tone]);

  return (
    <div className={`toast toast--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon name={tone === 'error' ? 'alert-triangle' : 'check-circle'} size={18} />
      <span>{message}</span>
      <button type="button" className="icon-btn" onClick={() => dismiss(id)} aria-label="Dismiss">
        <Icon name="x" size={16} />
      </button>
    </div>
  );
};

const Question = ({ title, message, confirmLabel, tone, onConfirm }) => {
  const confirmRef = useRef(null);
  // Enter goes ahead, as in the browser's own box.
  useEffect(() => confirmRef.current.focus(), []);
  const close = () => update({ question: null });

  return (
    <Modal
      title={title}
      role="alertdialog"
      className="confirm-dialog"
      overlayClassName="confirm-overlay"
      onClose={close}
      closeOnBackdrop
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Cancel</button>
          <button
            ref={confirmRef}
            type="button"
            className={`btn btn--${tone}`}
            onClick={() => {
              close();
              onConfirm();
            }}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      {message && <p>{message}</p>}
    </Modal>
  );
};

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const Feedback = () => {
  const { question, toasts } = useSyncExternalStore(subscribe, () => state);

  useEffect(() => {
    shown += 1;
    return () => {
      shown -= 1;
    };
  }, []);

  return (
    <>
      {question && <Question {...question} />}
      {toasts.length > 0 && (
        <div className="toasts">
          {toasts.map((toast) => (
            <Toast key={toast.id} {...toast} />
          ))}
        </div>
      )}
    </>
  );
};

export default Feedback;
