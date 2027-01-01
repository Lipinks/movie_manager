import { notify } from '../common/feedback';
import * as pictureCheck from '../../services/pictureCheckService';

/**
 * Start trying the pictures, from the page's button or the menu. One that is
 * under way goes on as it is.
 */
const runDiagnostics = () => {
  if (pictureCheck.getState().status === 'running') return;
  if (!pictureCheck.start()) {
    notify('There is no internet connection, so no picture can be tried now.', 'error');
  }
};

export default runDiagnostics;
