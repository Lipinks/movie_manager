import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import PageHeader from './PageHeader';
import TagFilter from './TagFilter';

const Page = ({ options = ['Night', 'beach', 'Night', 'Pool'], inUse = [] }) => {
  const [tags, setTags] = useState(inUse);
  const [matchAll, setMatchAll] = useState(false);
  return (
    <PageHeader title="Videos">
      <TagFilter
        options={options}
        tags={tags}
        onToggle={(tag) => setTags(tags.includes(tag) ? tags.filter((other) => other !== tag) : [...tags, tag])}
        onClear={() => setTags([])}
        matchAll={matchAll}
        onMatchAll={setMatchAll}
      >
        <span>Amara</span>
      </TagFilter>
    </PageHeader>
  );
};

const opener = () => screen.queryByRole('button', { name: 'Filter by category' });
const press = (name) => fireEvent.click(screen.getByRole('button', { name }));
const tick = (name) => fireEvent.click(screen.getByRole('checkbox', { name }));
const boxes = () => screen.queryAllByRole('checkbox');
const nameOf = (box) => box.closest('label').textContent;
const ticked = () => boxes().filter((box) => box.checked).map(nameOf);
/** The tags listed beside the button. */
const inUse = () =>
  screen.queryAllByRole('button', { name: /^Stop filtering by/ }).map((chip) => chip.textContent);

it('offers every genre once, in order, and stays open while several are ticked', () => {
  render(<Page />);
  expect(boxes()).toEqual([]);
  expect(opener()).toHaveAttribute('aria-expanded', 'false');

  fireEvent.click(opener());
  expect(opener()).toHaveAttribute('aria-expanded', 'true');
  expect(boxes().map(nameOf)).toEqual(['beach', 'Night', 'Pool']);

  tick('Pool');
  tick('beach');
  tick('Night');
  tick('Pool');
  expect(ticked()).toEqual(['beach', 'Night']);
});

it('lists the ones in use beside the button while it is closed', () => {
  render(<Page />);
  fireEvent.click(opener());
  tick('Night');
  tick('beach');
  expect(inUse()).toEqual([]);

  fireEvent.click(opener());
  expect(boxes()).toEqual([]);
  expect(inUse()).toEqual(['Night', 'beach']);
  expect(screen.getByText('Amara')).toBeInTheDocument();

  press('Stop filtering by Night');
  expect(inUse()).toEqual(['beach']);
});

it('has one choice between any and all of them, open or closed, and one way to clear them', () => {
  render(<Page inUse={['beach', 'Pool']} />);
  press('All genres');
  fireEvent.click(opener());
  expect(screen.getByRole('button', { name: 'All genres' })).toHaveAttribute('aria-pressed', 'true');

  press('Clear');
  expect(ticked()).toEqual([]);
  expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
  // Nothing moves as the first ones are ticked: the choice is always there.
  expect(screen.getByRole('button', { name: 'Any genre' })).toBeInTheDocument();

  fireEvent.click(opener());
  expect(inUse()).toEqual([]);
  expect(screen.queryByRole('button', { name: 'Any genre' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
});

it('closes with Esc, back on its button', () => {
  render(<Page />);
  fireEvent.click(opener());
  screen.getByRole('checkbox', { name: 'Pool' }).focus();
  fireEvent.keyDown(document.activeElement, { key: 'Escape' });
  expect(boxes()).toEqual([]);
  expect(opener()).toHaveFocus();
});

it('has a genre in use that nothing here has, so it can be unticked', () => {
  render(<Page options={['Pool']} inUse={['From a link']} />);
  fireEvent.click(opener());
  expect(boxes().map(nameOf)).toEqual(['From a link', 'Pool']);
  tick('From a link');
  expect(boxes().map(nameOf)).toEqual(['Pool']);
});

it('is not there when there is nothing to choose from', () => {
  render(<Page options={[]} />);
  expect(opener()).toBeNull();
  expect(screen.getByText('Amara')).toBeInTheDocument();
});
