import { useState, useCallback } from 'react';
import * as starsService from '../services/starsService';
import { matchSpelling } from '../services/tagService';

/**
 * State for picking a star's tags, for a TagEditor. The tags on offer are the
 * ones stars already have, never the video tags.
 *
 * A new tag is only stored by saving the star. If it differs from an existing
 * one only in case, also from one that videos have, the existing spelling is
 * used, so that both are the same category.
 *
 * @param {object} [star]  the star being edited; leave out for a new one
 * @returns {{tags: string[], vocabulary: string[], add, remove, create, forget}}
 *          `forget` takes a deleted tag out of both lists
 */
export const useStarTags = (star) => {
  const [tags, setTags] = useState(() => starsService.getTags(star));
  const [vocabulary, setVocabulary] = useState(() => starsService.getAllTags());

  const add = useCallback((tag) => {
    setTags((prev) => (prev.includes(tag) ? prev : [...prev, tag]));
  }, []);

  const remove = useCallback((tag) => {
    setTags((prev) => prev.filter((existing) => existing !== tag));
  }, []);

  const create = useCallback(
    (tag) => {
      const typed = tag.trim().toLowerCase();
      const known = vocabulary.find((existing) => existing.toLowerCase() === typed);
      const chosen = known || matchSpelling(tag);
      if (!known) setVocabulary((prev) => [...prev, chosen]);
      add(chosen);
    },
    [add, vocabulary]
  );

  const forget = useCallback(
    (tag) => {
      remove(tag);
      setVocabulary((prev) => prev.filter((existing) => existing !== tag));
    },
    [remove]
  );

  return { tags, vocabulary, add, remove, create, forget };
};
