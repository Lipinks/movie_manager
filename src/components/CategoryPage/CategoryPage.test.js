import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import * as storage from '../../utils/storage';
import Feedback from '../common/feedback';
import CategoryPage from './CategoryPage';

const video = (id, tags) => ({ id, name: `Video ${id}`, imageUrl: `https://example.test/${id}.jpg`, url: 'x', tags });
const tagsOf = (id) => Object.values(storage.getItem(storage.KEYS.FAVORITES)).flat().find((v) => v.id === id).tags;

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  storage.setItem(storage.KEYS.STARS, [
    { Name: 'Amara', Image_Link: 'x' },
    { Name: 'Bea', Image_Link: 'y', Tags: ['Dancer'] },
  ]);
  storage.setItem(storage.KEYS.TAGS, ['Drama', 'Travel']);
  storage.setItem(storage.KEYS.FAVORITES, {
    amara: [video(1, ['Drama']), video(2, ['Drama', 'Travel']), video(3, [])],
    bea: [video(4, []), video(5, ['Travel'])],
  });
});

const openCategory = (name) => {
  render(
    <MemoryRouter>
      <CategoryPage />
      <Feedback />
    </MemoryRouter>
  );
  fireEvent.click(screen.getByRole('button', { name: `Edit category ${name}` }));
  return within(screen.getByRole('dialog'));
};
const openDrama = () => openCategory('Drama');

it('links each category to its videos, whether videos or actors have the genre', () => {
  openDrama();
  expect(screen.getByRole('link', { name: 'Drama' })).toHaveAttribute('href', '/videos?genre=Drama');
  expect(screen.getByRole('link', { name: 'Travel' })).toHaveAttribute('href', '/videos?genre=Travel');
  expect(screen.getByRole('link', { name: 'Dancer' })).toHaveAttribute('href', '/videos?genre=Dancer');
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

it('deletes a category only after asking, keeping its videos', () => {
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
});

describe('a category that an actor has', () => {
  it("holds all of the actor's videos, which can't be taken out one by one", () => {
    const dialog = openCategory('Dancer');
    expect(dialog.getByText('Videos in this category (2)')).toBeInTheDocument();
    expect(dialog.getByText('Includes every video of Bea, who has this genre.')).toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: /^Remove/ })).toBeNull();

    fireEvent.click(dialog.getByRole('button', { name: 'Use Video 5 as the Dancer cover' }));
    expect(dialog.getByText('Cover')).toBeInTheDocument();
  });

  it('can have other videos too, and is deleted from both', () => {
    const dialog = openCategory('Dancer');
    fireEvent.click(dialog.getByRole('button', { name: 'Add Videos' }));
    expect(dialog.queryByRole('checkbox', { name: /Video 4/ })).toBeNull();
    fireEvent.click(dialog.getByRole('checkbox', { name: /Video 3/ }));
    fireEvent.click(dialog.getByRole('button', { name: 'Add 1 video' }));
    expect(dialog.getByText('Videos in this category (3)')).toBeInTheDocument();
    expect(dialog.getAllByRole('button', { name: /^Remove/ })).toHaveLength(1);

    fireEvent.click(dialog.getByRole('button', { name: 'Delete Category' }));
    const question = screen.getByRole('alertdialog');
    expect(question).toHaveTextContent('It will be removed from 1 video and 1 actor.');
    fireEvent.click(within(question).getByRole('button', { name: 'Delete' }));

    expect(screen.queryByRole('link', { name: 'Dancer' })).toBeNull();
    expect(tagsOf(3)).toEqual([]);
    expect(storage.getItem(storage.KEYS.STARS)[1]).toEqual({ Name: 'Bea', Image_Link: 'y', Tags: [] });
  });
});

describe('selecting several categories', () => {
  const Back = () => {
    const navigate = useNavigate();
    return <button type="button" onClick={() => navigate(-1)}>Back</button>;
  };
  const open = (address = '/category') =>
    render(
      <MemoryRouter initialEntries={['/', address]} initialIndex={1}>
        <Back />
        <Routes>
          <Route path="/" element={<p>The page before</p>} />
          <Route path="/category" element={<CategoryPage />} />
          <Route path="/videos" element={<p>The videos</p>} />
        </Routes>
      </MemoryRouter>
    );
  const select = (...names) =>
    names.forEach((name) => fireEvent.click(screen.getByRole('checkbox', { name: `Select ${name}` })));
  const bar = () => screen.queryByRole('region', { name: 'Selected categories' });
  const links = () => within(bar()).queryAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]);

  it('shows how much they have, with links to it', () => {
    open();
    expect(bar()).toBeNull();

    select('Drama');
    expect(bar()).toHaveTextContent('Drama');
    expect(links()).toEqual([['2 videos', '/videos?genre=Drama']]);
    expect(within(bar()).queryByRole('button', { name: 'All genres' })).toBeNull();

    // Bea has "Dancer", so her two videos count too, and she does.
    select('Dancer');
    expect(bar()).toHaveTextContent('Drama, Dancer');
    expect(links()).toEqual([
      ['1 actor', '/?genre=Drama&genre=Dancer'],
      ['4 videos', '/videos?genre=Drama&genre=Dancer'],
    ]);

    select('Drama');
    expect(links()).toEqual([
      ['1 actor', '/?genre=Dancer'],
      ['2 videos', '/videos?genre=Dancer'],
    ]);
  });

  it('can count only what has all of them', () => {
    open();
    select('Travel', 'Dancer');
    fireEvent.click(screen.getByRole('button', { name: 'All genres' }));
    // Bea's video with "Travel"; she doesn't have that tag herself.
    expect(links()).toEqual([['1 video', '/videos?genre=Travel&genre=Dancer']]);

    select('Drama');
    expect(links()).toEqual([]);
    expect(bar()).toHaveTextContent('No matches');
  });

  it('is cleared with its button or Esc', () => {
    open();
    select('Drama', 'Travel');
    fireEvent.click(screen.getByRole('button', { name: 'Clear the selection' }));
    expect(bar()).toBeNull();
    screen.getAllByRole('checkbox').forEach((box) => expect(box).not.toBeChecked());

    select('Drama');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(bar()).toBeNull();
  });

  it('is still there when coming back from the videos', () => {
    open();
    select('Drama', 'Travel');
    fireEvent.click(within(bar()).getByRole('link', { name: '3 videos' }));
    expect(screen.getByText('The videos')).toBeInTheDocument();
    expect(bar()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(bar()).toHaveTextContent('Drama, Travel');
    expect(screen.getByRole('checkbox', { name: 'Select Travel' })).toBeChecked();

    // Going back once more leaves the page: it doesn't undo each tick.
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('The page before')).toBeInTheDocument();
  });

  it('leaves out a category that is gone', () => {
    open('/category?genre=Gone&genre=Drama');
    expect(links()).toEqual([['2 videos', '/videos?genre=Drama']]);
    fireEvent.click(screen.getByRole('button', { name: 'Clear the selection' }));
    expect(bar()).toBeNull();
  });
});
