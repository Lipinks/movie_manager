import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import * as storage from '../../utils/storage';
import Feedback from '../common/feedback';
import CategoryPage from './CategoryPage';

const video = (id, tags) => ({ id, name: `Video ${id}`, imageUrl: `https://example.test/${id}.jpg`, url: 'x', tags });
const tagsOf = (id) => storage.getItem(storage.KEYS.FAVORITES).amara.find((v) => v.id === id).tags;

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  storage.setItem(storage.KEYS.STARS, [{ Name: 'Amara', Image_Link: 'x', Tags: ['Drama', 'Dancer'] }]);
  storage.setItem(storage.KEYS.TAGS, ['Drama', 'Travel']);
  storage.setItem(storage.KEYS.FAVORITES, { amara: [video(1, ['Drama']), video(2, ['Drama', 'Travel']), video(3, [])] });
});

const openDrama = () => {
  render(
    <MemoryRouter>
      <CategoryPage />
      <Feedback />
    </MemoryRouter>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Edit category Drama' }));
  return within(screen.getByRole('dialog'));
};

it('links each category to its videos, leaving out the star tags', () => {
  openDrama();
  expect(screen.getByRole('link', { name: 'Drama' })).toHaveAttribute('href', '/videos?tag=Drama');
  expect(screen.getByRole('link', { name: 'Travel' })).toHaveAttribute('href', '/videos?tag=Travel');
  expect(screen.queryByRole('link', { name: 'Dancer' })).toBeNull();
});

it('adds the chosen videos to a category', () => {
  const dialog = openDrama();
  expect(dialog.getByText('Videos in this category (2)')).toBeInTheDocument();

  fireEvent.click(dialog.getByRole('button', { name: 'Add Videos' }));
  expect(dialog.getByRole('button', { name: 'Add' })).toBeDisabled();
  fireEvent.click(dialog.getByRole('checkbox', { name: /Video 3/ }));
  fireEvent.click(dialog.getByRole('button', { name: 'Add 1 video' }));

  expect(dialog.getByText('Videos in this category (3)')).toBeInTheDocument();
  expect(tagsOf(3)).toEqual(['Drama']);
});

it('goes back from choosing videos with Esc, then closes', () => {
  const dialog = openDrama();
  fireEvent.click(dialog.getByRole('button', { name: 'Add Videos' }));

  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(screen.getByRole('heading', { name: 'Edit Category: Drama' })).toBeInTheDocument();
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('takes a video out of a category, and picks the cover', () => {
  const dialog = openDrama();

  fireEvent.click(dialog.getByRole('button', { name: 'Use Video 2 as the Drama cover' }));
  expect(storage.getItem(storage.KEYS.CATEGORY_THUMBNAILS)).toEqual({ Drama: 'https://example.test/2.jpg' });
  expect(dialog.getByText('Cover')).toBeInTheDocument();

  fireEvent.click(dialog.getByRole('button', { name: 'Remove Video 2 from Drama' }));
  expect(tagsOf(2)).toEqual(['Travel']);
  expect(dialog.queryByText('Cover')).toBeNull();
});

it('deletes a category only after asking, keeping its videos and the star tags', () => {
  const dialog = openDrama();
  fireEvent.click(dialog.getByRole('button', { name: 'Delete Category' }));
  const question = screen.getByRole('alertdialog', { name: 'Delete the category “Drama”?' });
  expect(question).toHaveTextContent('It will be removed from 2 videos.');
  expect(storage.getItem(storage.KEYS.TAGS)).toContain('Drama');

  fireEvent.click(within(question).getByRole('button', { name: 'Delete' }));

  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByRole('link', { name: 'Drama' })).toBeNull();
  expect(storage.getItem(storage.KEYS.TAGS)).toEqual(['Travel']);
  expect(storage.getItem(storage.KEYS.FAVORITES).amara).toHaveLength(3);
  expect(storage.getItem(storage.KEYS.STARS)[0].Tags).toEqual(['Drama', 'Dancer']);
});
