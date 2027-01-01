import * as favoritesService from '../../../services/favoritesService';
import * as starsService from '../../../services/starsService';

/**
 * What follows saving a star from the Edit Star pop-up, wherever it was opened.
 *
 * The star's tags already file all of its videos, so the videos needn't
 * repeat them. Tags the star no longer has are included, so that a repeat
 * from an earlier version of the app doesn't turn up on the videos now.
 *
 * @param {object} before  the star as it was
 * @param {object} after   the star as it was saved
 */
const afterStarEdit = (before, after) =>
  favoritesService.removeTagsFromVideosOf(
    [before.Name],
    [...starsService.getTags(before), ...starsService.getTags(after)]
  );

export default afterStarEdit;
