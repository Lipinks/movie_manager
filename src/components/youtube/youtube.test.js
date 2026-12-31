import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import * as storage from '../../utils/storage';
import Feedback from '../common/feedback';
import YoutubePage from './youtube';

const embed = (id) => `https://www.youtube.com/embed/${id}`;

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  storage.setItem(storage.KEYS.YOUTUBE, [embed('one'), embed('two')]);
  render(
    <>
      <YoutubePage />
      <Feedback />
    </>
  );
});

const field = () => screen.getByRole('textbox', { name: 'YouTube video URL input' });
const add = (value) => {
  fireEvent.change(field(), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Add Video' }));
};

it('adds a video from its link', () => {
  add('https://youtu.be/three?si=abc');
  expect(storage.getItem(storage.KEYS.YOUTUBE)).toEqual([embed('one'), embed('two'), embed('three')]);
  expect(field()).toHaveValue('');
});

it('says why a link was refused, until it is changed', () => {
  add('hello');
  expect(screen.getByRole('alert')).toHaveTextContent('That does not look like a valid YouTube URL.');
  fireEvent.change(field(), { target: { value: 'hello!' } });
  expect(screen.queryByRole('alert')).toBeNull();
});

it('plays in place when clicked', () => {
  expect(document.querySelector('iframe')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Play video 2' }));
  expect(screen.getByTitle('YouTube video 2')).toHaveAttribute('src', `${embed('two')}?autoplay=1`);
});

it('deletes a video after asking', () => {
  fireEvent.click(screen.getByRole('button', { name: 'Delete video 1' }));
  expect(storage.getItem(storage.KEYS.YOUTUBE)).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(storage.getItem(storage.KEYS.YOUTUBE)).toEqual([embed('two')]);
});

it('takes the other kinds of YouTube links, and saves them all in the same form', () => {
  add('https://www.youtube.com/watch?feature=share&v=three');
  add('youtube.com/shorts/four');
  add('<iframe width="560" src="https://www.youtube-nocookie.com/embed/five?start=30" allowfullscreen></iframe>');

  expect(storage.getItem(storage.KEYS.YOUTUBE).slice(2)).toEqual([embed('three'), embed('four'), embed('five')]);
});

it.each([
  '<iframe src="https://example.org/?youtube.com/embed/x"></iframe>', // only names YouTube
  'https://example.org/embed/x', // an address shaped like YouTube's, on another site
  'https://www.youtube.com.example.org/embed/x',
])("refuses another site's address: %s", (pasted) => {
  add(pasted);

  expect(screen.getByRole('alert')).toHaveTextContent('That does not look like a valid YouTube URL.');
  expect(storage.getItem(storage.KEYS.YOUTUBE)).toHaveLength(2);
});

it('does not add a video twice, whichever kind of link it comes as', () => {
  add('https://youtu.be/one');

  expect(screen.getByRole('alert')).toHaveTextContent('This video is already in your collection.');
  expect(storage.getItem(storage.KEYS.YOUTUBE)).toHaveLength(2);
});

it('lists a saved entry that is not a YouTube video, but plays only YouTube', () => {
  cleanup();
  storage.setItem(storage.KEYS.YOUTUBE, ['https://example.org/?youtube.com/embed/x', `${embed('two')}?start=30`]);
  render(<YoutubePage />);

  expect(screen.getByRole('button', { name: 'Play video 1' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Play video 2' }));
  expect(screen.getByTitle('YouTube video 2')).toHaveAttribute('src', `${embed('two')}?autoplay=1&start=30`);
});

it('puts a deleted video back where it was with Undo', () => {
  fireEvent.click(screen.getByRole('button', { name: 'Delete video 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(storage.getItem(storage.KEYS.YOUTUBE)).toEqual([embed('two')]);

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

  expect(storage.getItem(storage.KEYS.YOUTUBE)).toEqual([embed('one'), embed('two')]);
  expect(screen.getAllByRole('button', { name: /^Play video/ })).toHaveLength(2);
});
