import { useEffect, useState, useSyncExternalStore } from 'react';
import Modal from '../common/Modal';
import { isPopupOpen } from '../../hooks/useScrollLock';
import * as checkinService from '../../services/checkinService';
import { formatClock, formatDay, isSameDay } from '../../utils/dateUtils';
import * as storage from '../../utils/storage';
import checkOutAt from './checkOutAt';

/** How often the site notes that it is running, and looks whether it was away. */
const TICK_MS = 60 * 1000;

/** "9:42 PM", with the day when that isn't today: "9:42 PM on Fri, 1 Jan". */
const when = (time) => (isSameDay(time, Date.now()) ? formatClock(time) : `${formatClock(time)} on ${formatDay(time)}`);

/**
 * Asks about a check-out that was probably forgotten. When the site is back
 * after not running for half an hour or more with a visit still under way, it
 * offers to end the visit at the moment the site was last running.
 *
 * It asks, and ends nothing by itself: the site can't tell a forgotten
 * check-out from a long video watched in another tab while the browser put
 * this one to sleep. "Keep going" leaves the visit as it is.
 */
const CheckOutReminder = () => {
  // Follows every change: the header's button, another tab, another device.
  const open = useSyncExternalStore(storage.subscribe, checkinService.getOpen);
  /** When the site stopped running, while that is being asked about. */
  const [left, setLeft] = useState(null);

  useEffect(() => {
    if (!open) return undefined;

    const look = () => {
      const stopped = checkinService.leftAt();
      if (stopped === null) {
        checkinService.markSeen();
        return;
      }
      // The note of when the site last ran stays as it is until there is an
      // answer: closing the site without one asks again the next time.
      // And not over another pop-up, which may be a form that is being filled
      // in. The question's own pop-up counts, so it is put up once.
      if (!isPopupOpen()) setLeft(stopped);
    };

    look();
    const timer = setInterval(look, TICK_MS);
    // Leaving notes the exact moment; coming back looks at once.
    document.addEventListener('visibilitychange', look);
    window.addEventListener('pagehide', look);
    window.addEventListener('pageshow', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
      window.removeEventListener('pagehide', look);
      window.removeEventListener('pageshow', look);
      // Checked out meanwhile, here or elsewhere: there is nothing left to ask.
      setLeft(null);
    };
  }, [open]);

  if (!open || left === null) return null;

  const keepGoing = () => {
    checkinService.markSeen();
    setLeft(null);
  };

  // As with the check-in reminder, no button is given the keyboard and a
  // click beside the pop-up doesn't close it: it comes unasked.
  return (
    <Modal
      title="Still checked in?"
      role="alertdialog"
      className="confirm-dialog"
      overlayClassName="confirm-overlay"
      onClose={keepGoing}
      footer={
        <>
          <button type="button" className="btn" onClick={keepGoing}>Keep going</button>
          <button type="button" className="btn btn--primary" onClick={() => checkOutAt(left)}>
            Check out at {formatClock(left)}
          </button>
        </>
      }
    >
      <p>
        You checked in at {when(open)}, and the site was last open at {when(left)}.
      </p>
    </Modal>
  );
};

export default CheckOutReminder;
