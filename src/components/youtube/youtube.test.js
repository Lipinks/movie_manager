import { render, screen, fireEvent } from '@testing-library/react';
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
