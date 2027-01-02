import { notify } from '../common/feedback';
import { undo } from '../common/undo';
import { refreshOpenPages } from '../../hooks/useRemoteRefresh';
import * as checkinService from '../../services/checkinService';
import { formatLength } from '../../utils/duration';

/**
 * Check out of the visit under way, and say so in a message with an Undo.
 * For the header's button, which ends it now, and for the question after a
 * forgotten check-out, which ends it when the site was last running.
 *
 * Taking it back means the visit goes on: the site counts as running from
 * now, so the question isn't asked again straight away.
 *
 * @param {number} [end]  when the visit ended; now, unless given
 */
const checkOutAt = (end) => {
  const session = checkinService.checkOut(end);
  if (!session) return;
  refreshOpenPages();
  notify(
    `Checked out after ${formatLength((session.end - session.start) / 1000)}.`,
    'ok',
    undo(() => {
      checkinService.markSeen();
      checkinService.resume(session);
    })
  );
};

export default checkOutAt;
