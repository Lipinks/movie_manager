import { notify } from '../common/feedback';
import { undo } from '../common/undo';
import { refreshOpenPages } from '../../hooks/useRemoteRefresh';
import * as checkinService from '../../services/checkinService';
import { formatClock } from '../../utils/dateUtils';

/**
 * Check in from now, and say so in a message with an Undo. For the header's
 * button and for the reminder, so that both do exactly the same.
 */
const checkInNow = () => {
  const start = checkinService.checkIn();
  refreshOpenPages();
  notify(`Checked in at ${formatClock(start)}.`, 'ok', undo(() => checkinService.cancelCheckIn(start)));
};

export default checkInNow;
