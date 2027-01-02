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
const WORDS = { star: 'actor', video: 'video' };

const askToDeleteTag = (kind, tag, onDeleted) => {
  const using = {
    star: starsService.withTag(tag).length,
    video: favoritesService.listAll().filter((video) => video.tags.includes(tag)).length,
  };
  const other = kind === 'star' ? 'video' : 'star';
  const [here, there] = [using[kind], using[other]];
  // What the reader calls them: a star is an actor, a tag is a genre.
  const [owner, otherOwner] = [WORDS[kind], WORDS[other]];

  const facts = [
    here
      ? `It will be removed from ${countOf(here, owner)}. The ${owner}${here === 1 ? ' itself' : 's themselves'} will not be deleted.`
      : `No ${owner}s are using it.`,
  ];
  if (there) facts.push(`${countOf(there, otherOwner)} ${there === 1 ? 'has this genre too and keeps it' : 'have this genre too and keep it'}.`);

  askToConfirm({
    title: `Delete the ${owner} genre “${tag}”?`,
    message: facts.join('\n'),
    confirmLabel: 'Delete',
    onConfirm: () => {
      try {
        if (kind === 'star') tagService.deleteStarTag(tag);
        else tagService.deleteVideoTag(tag);
      } catch (error) {
        console.error('Deleting a genre failed:', error);
        notify(`Could not delete the genre${error?.message ? `: ${error.message}` : '.'}`, 'error');
        return;
      }
      onDeleted();
      notify(`Deleted the ${owner} genre ${tag}.`);
    },
  });
};

export default askToDeleteTag;
