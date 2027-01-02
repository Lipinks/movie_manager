import { render, screen } from '@testing-library/react';
import LinkLabel from './LinkLabel';

const renderLabel = (value) =>
  render(
    <label>
      <LinkLabel value={value} what="the image link">Image link</LinkLabel>
      <input defaultValue={value} />
    </label>
  );

const symbol = () => screen.queryByRole('link', { name: 'Open the image link' });

it('opens a web address in a new tab, leaving the form as it is', () => {
  renderLabel('https://example.test/pictures/a.jpg?size=2');

  expect(symbol()).toHaveAttribute('href', 'https://example.test/pictures/a.jpg?size=2');
  expect(symbol()).toHaveAttribute('target', '_blank');
  expect(symbol()).toHaveAttribute('rel', 'noopener noreferrer');
  expect(symbol().querySelector('svg')).not.toBeNull();
});

it('opens an address that was typed without https://', () => {
  renderLabel('  example.test/watch/9 ');
  expect(symbol()).toHaveAttribute('href', 'https://example.test/watch/9');
});

it.each([
  ['nothing', ''],
  ['only spaces', '   '],
  ['nothing at all', undefined],
  // Put together here, as the lint rule against script addresses reads this file too.
  ['a script', ['javascript', 'alert(1)'].join(':')],
  ['a picture kept in the link itself', 'data:image/png;base64,AAAA'],
])('is dimmed, and no link, while the field holds %s', (_, value) => {
  renderLabel(value);

  expect(screen.queryByRole('link')).toBeNull();
  expect(document.querySelector('.field-open')).toHaveClass('is-off');
  expect(document.querySelector('.field-open')).toHaveAttribute('aria-hidden', 'true');
});

it('still names the field by its label alone', () => {
  renderLabel('https://example.test/a.jpg');
  expect(screen.getByLabelText('Image link')).toHaveValue('https://example.test/a.jpg');
});

it('stays out of the Tab order, so the fields are one Tab apart', () => {
  renderLabel('https://example.test/a.jpg');
  expect(symbol()).toHaveAttribute('tabindex', '-1');
});
