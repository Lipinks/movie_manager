import { useEffect, useState, useSyncExternalStore } from 'react';
import Modal from '../common/Modal';
import { isPopupOpen } from '../../hooks/useScrollLock';
import * as checkinService from '../../services/checkinService';
import * as storage from '../../utils/storage';
import checkInNow from './checkInNow';

/** How long the site is used without a check-in before it asks. */
export const REMIND_AFTER_MS = 5 * 60 * 1000;

/** While another pop-up is open the question waits, and looks again this often. */
const LOOK_AGAIN_MS = 3000;

/**
 * Asks whether to check in, once the site has been used for five minutes
 * without a check-in. Only the time the site is on the screen counts: a tab
 * left in the background isn't being used.
 *
 * It asks once. After "Not now" it stays quiet until the next check-out, or
 * until the site is opened again.
 */
const CheckInReminder = () => {
  // Follows every change: the header's button, another tab, another device.
  const checkedIn = Boolean(useSyncExternalStore(storage.subscribe, checkinService.getOpen));
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (checkedIn) return undefined;

    let left = REMIND_AFTER_MS;
    /** When the time now being counted began; null while the site is out of sight. */
    let since = null;
    let timer = null;
    let asked = false;

    const ask = () => {
      // Not over another pop-up: it would cover a form that is being filled in.
      if (isPopupOpen()) {
        timer = setTimeout(ask, LOOK_AGAIN_MS);
        return;
      }
      asked = true;
      setAsking(true);
    };

    const follow = () => {
      if (asked) return;
      clearTimeout(timer);
      if (since !== null) left = Math.max(0, left - (Date.now() - since));
      since = null;
      if (document.visibilityState !== 'visible') return;
      since = Date.now();
      timer = setTimeout(ask, left);
    };

    follow();
    document.addEventListener('visibilitychange', follow);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', follow);
      // Checked in meanwhile, here or elsewhere: there is nothing left to ask.
      setAsking(false);
    };
  }, [checkedIn]);

  if (!asking || checkedIn) return null;
  const notNow = () => setAsking(false);

  // No button is given the keyboard, and a click beside the pop-up doesn't
  // close it: it comes unasked, so a key or a click meant for the page must
  // not answer it.
  return (
    <Modal
      title="Check in?"
      role="alertdialog"
      className="confirm-dialog"
      overlayClassName="confirm-overlay"
      onClose={notNow}
      footer={
        <>
          <button type="button" className="btn" onClick={notNow}>Not now</button>
          <button type="button" className="btn btn--primary" onClick={checkInNow}>Check in</button>
        </>
      }
    >
      <p>You have been using the site for {REMIND_AFTER_MS / 60000} minutes without checking in.</p>
    </Modal>
  );
};

export default CheckInReminder;
