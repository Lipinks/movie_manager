import { useState, useCallback } from 'react';
import * as starsService from '../services/starsService';

/**
 * State for picking a star's tags, for a TagEditor. The tags on offer are the
 * ones stars already have, never the video tags.
 *
 * A new tag is only stored by saving the star. If it differs from an existing
 * one only in case, the existing spelling is used, so "drama" doesn't sit
 * beside "Drama".
 *
 * @param {object} [star]  the star being edited; leave out for a new one
 * @returns {{tags: string[], vocabulary: string[], add, remove, create}}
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
      const typed = String(tag).trim();
      const known = vocabulary.find((existing) => existing.toLowerCase() === typed.toLowerCase());
      if (!known) setVocabulary((prev) => [...prev, typed]);
      add(known || typed);
    },
    [add, vocabulary]
  );

  return { tags, vocabulary, add, remove, create };
};
