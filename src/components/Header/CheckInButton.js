import { useEffect, useState, useSyncExternalStore } from 'react';
import Icon from '../common/Icon';
import { notify } from '../common/feedback';
import { undo } from '../common/undo';
import { refreshOpenPages } from '../../hooks/useRemoteRefresh';
import * as checkinService from '../../services/checkinService';
import { formatClock } from '../../utils/dateUtils';
import { formatLength } from '../../utils/duration';
import * as storage from '../../utils/storage';

/** How often the time since the check-in is drawn again. It is shown in minutes. */
const TICK_MS = 15 * 1000;

/** "1:24" for an hour and 24 minutes. */
const sinceText = (ms) => {
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
};

/**
 * Check in when starting to use the site, and out when done. While checked
 * in, the button is a clock with the time since. Both can be taken back with
 * the Undo in the message that follows.
 */
const CheckInButton = () => {
  // Follows every change: this button's own, another tab's, another device's.
  const since = useSyncExternalStore(storage.subscribe, checkinService.getOpen);

  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!since) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [since]);

  const checkIn = () => {
    const start = checkinService.checkIn();
    refreshOpenPages();
    notify(`Checked in at ${formatClock(start)}.`, 'ok', undo(() => checkinService.cancelCheckIn(start)));
  };

  const checkOut = () => {
    const session = checkinService.checkOut();
    if (!session) return;
    refreshOpenPages();
    notify(
      `Checked out after ${formatLength((session.end - session.start) / 1000)}.`,
      'ok',
      undo(() => checkinService.resume(session))
    );
  };

  if (!since) {
    return (
      <button type="button" className="header-btn" onClick={checkIn} aria-label="Check in" data-tooltip="Check in">
        <Icon name="log-in" />
      </button>
    );
  }

  return (
    <button
      type="button"
      className="header-btn checkin-btn is-active"
      onClick={checkOut}
      aria-label={`Check out (checked in at ${formatClock(since)})`}
      data-tooltip={`Check out · in since ${formatClock(since)}`}
    >
      <Icon name="clock" />
      <span className="checkin-time" aria-hidden="true">{sinceText(now - since)}</span>
    </button>
  );
};

export default CheckInButton;
