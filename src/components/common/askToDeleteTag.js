import { askToConfirm, notify } from './feedback';
import * as favoritesService from '../../services/favoritesService';
import * as starsService from '../../services/starsService';
import * as tagService from '../../services/tagService';
import { countOf } from '../../utils/text';

/**
 * Ask, then delete a tag from the list a pop-up offers: the star tags or the
 * video tags. If the other list has the tag too, it stays there. (Deleting a
 * category, on the Categories page, takes it off both.)
 *
 * @param {'star'|'video'} kind
 * @param {string} tag
 * @param {() => void} onDeleted
 */
const askToDeleteTag = (kind, tag, onDeleted) => {
  const using = {
    star: starsService.withTag(tag).length,
    video: favoritesService.listAll().filter((video) => video.tags.includes(tag)).length,
  };
  const other = kind === 'star' ? 'video' : 'star';
  const [here, there] = [using[kind], using[other]];

  const facts = [
    here
      ? `It will be removed from ${countOf(here, kind)}. The ${kind}${here === 1 ? ' itself' : 's themselves'} will not be deleted.`
      : `No ${kind}s are using it.`,
  ];
  if (there) facts.push(`${countOf(there, other)} ${there === 1 ? 'has this tag too and keeps it' : 'have this tag too and keep it'}.`);

  askToConfirm({
    title: `Delete the ${kind} tag “${tag}”?`,
    message: facts.join('\n'),
    confirmLabel: 'Delete',
    onConfirm: () => {
      try {
        if (kind === 'star') tagService.deleteStarTag(tag);
        else tagService.deleteVideoTag(tag);
      } catch (error) {
        console.error('Deleting a tag failed:', error);
        notify(`Could not delete the tag${error?.message ? `: ${error.message}` : '.'}`, 'error');
        return;
      }
      onDeleted();
      notify(`Deleted the ${kind} tag ${tag}.`);
    },
  });
};

export default askToDeleteTag;
