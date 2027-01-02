import { useState, useMemo } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import StarManager from './StarManager';
import { shuffleStarOrder } from './starOrder';
import * as storage from '../../utils/storage';
import Header from '../Header/Header';
import Feedback from '../common/feedback';
import { HeaderSlotContext } from '../Header/headerSlot';

const stars = [
  { Name: 'Amara Dawn', Image_Link: 'a.jpg' },
  { Name: 'Bea Noor', Image_Link: 'b.jpg' },
];

const Location = () => <p data-testid="location">{useLocation().pathname}</p>;

const renderPage = (updateStarDetails = jest.fn()) => {
  const result = render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<StarManager stars={stars} updateStarDetails={updateStarDetails} />} />
        <Route path="*" element={<Location />} />
      </Routes>
    </MemoryRouter>
  );
  return { ...result, updateStarDetails };
};

describe('actor cards', () => {
  it('are links, laid over the whole card (.card-link), to the actor', () => {
    renderPage();
    const link = screen.getByRole('link', { name: 'Bea Noor' });
    expect(link).toHaveClass('card-link');
    // The delete button is beside the link, not in it.
    expect(link.closest('.media-card')).toContainElement(screen.getByRole('button', { name: 'Delete Bea Noor' }));
    expect(link).not.toContainElement(screen.getByRole('button', { name: 'Delete Bea Noor' }));

    fireEvent.click(link);
    expect(screen.getByTestId('location')).toHaveTextContent('/actor/bea%20noor');
  });

  it('show initials when the photo fails', () => {
    renderPage();
    const card = screen.getByRole('link', { name: 'Amara Dawn' }).closest('.media-card');
    fireEvent.error(card.querySelector('img'));

    expect(card.querySelector('img')).toBeNull();
    expect(card.querySelector('.media-fallback')).toHaveTextContent('AD');
  });

  it('delete without opening the actor', () => {
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    const { updateStarDetails } = renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Bea Noor' }));
    expect(updateStarDetails).toHaveBeenCalledWith([stars[0]]);
    expect(screen.queryByTestId('location')).toBeNull();
  });
});

describe('deleting an actor', () => {
  const phoneStar = { Name: 'Aaron New', Image_Link: 'n.jpg' };

  /** The page with the roster in a state, as App keeps it, and a way to change it from outside. */
  const renderWithRoster = (updateStarDetails, changed) => {
    const Page = () => {
      const [roster, setRoster] = useState(stars);
      return (
        <MemoryRouter>
          <button type="button" onClick={() => setRoster(changed)}>Change from the phone</button>
          <StarManager stars={roster} updateStarDetails={updateStarDetails} />
          <Feedback />
        </MemoryRouter>
      );
    };
    render(<Page />);
  };
  const confirmDelete = () =>
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

  it('takes the actor out of the roster as it is when the question is answered', () => {
    const updateStarDetails = jest.fn();
    renderWithRoster(updateStarDetails, [phoneStar, ...stars]);

    fireEvent.click(screen.getByRole('button', { name: 'Delete Bea Noor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Change from the phone' }));
    confirmDelete();

    expect(updateStarDetails).toHaveBeenCalledWith([phoneStar, stars[0]]);
  });

  it('deletes nothing when the actor itself was changed in the meantime', () => {
    const updateStarDetails = jest.fn();
    renderWithRoster(updateStarDetails, [stars[0], { ...stars[1], Tags: ['Singer'] }]);

    fireEvent.click(screen.getByRole('button', { name: 'Delete Bea Noor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Change from the phone' }));
    confirmDelete();

    expect(updateStarDetails).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Bea Noor was changed or deleted in the meantime');
  });
});

describe('the order of the actors', () => {
  // Enough stars that a random order can't realistically come out A–Z.
  const many = Array.from({ length: 30 }, (_, i) => ({ Name: `Actor ${String(i).padStart(2, '0')}`, Image_Link: 'x' }));
  const names = many.map((star) => star.Name);

  const page = (list) => (
    <MemoryRouter>
      <StarManager stars={list} updateStarDetails={() => {}} />
    </MemoryRouter>
  );
  const shown = (container) => [...container.querySelectorAll('.card-link')].map((link) => link.textContent);

  beforeEach(() => {
    shuffleStarOrder(); // what opening the site afresh does
  });

  it('is random when the site opens, with every actor shown once', () => {
    const { container } = render(page(many));
    expect(shown(container)).not.toEqual(names);
    expect([...shown(container)].sort()).toEqual(names);
  });

  it('stays the same when coming back to the page', () => {
    const first = render(page(many));
    const before = shown(first.container);
    first.unmount();

    expect(shown(render(page(many)).container)).toEqual(before);
  });

  it('leaves the other cards in place when actors are edited, added or deleted', () => {
    const { container, rerender } = render(page(many));
    const before = shown(container);

    const edited = many.map((star) => (star.Name === 'Actor 05' ? { ...star, Image_Link: 'new' } : star));
    rerender(page(edited));
    expect(shown(container)).toEqual(before);

    rerender(page([{ Name: 'Brand New', Image_Link: 'x' }, ...edited.filter((star) => star.Name !== 'Actor 07')]));
    expect(shown(container)).toContain('Brand New');
    expect(shown(container).filter((name) => name !== 'Brand New')).toEqual(before.filter((name) => name !== 'Actor 07'));
  });

  it('can be sorted A–Z and shuffled again', () => {
    const { container } = render(page(many));

    fireEvent.click(screen.getByRole('button', { name: 'Sort actors alphabetically' }));
    expect(shown(container)).toEqual(names);

    fireEvent.click(screen.getByRole('button', { name: 'Shuffle actors' }));
    expect(shown(container)).not.toEqual(names);
  });
});

describe('filtering by genres', () => {
  // Star 0–2 are dancers and singers, 3–9 dancers, 10–19 singers, 20–21 neither.
  const tagsFor = (n) => [...(n < 10 ? ['Dancer'] : []), ...(n < 3 || (n > 9 && n < 20) ? ['Singer'] : [])];
  const tagged = Array.from({ length: 22 }, (_, n) => ({ Name: `Actor ${n}`, Image_Link: 'x', Tags: tagsFor(n) }));

  const open = (address, updateStarDetails = () => {}) =>
    render(
      <MemoryRouter initialEntries={[address]}>
        <StarManager stars={tagged} updateStarDetails={updateStarDetails} />
      </MemoryRouter>
    );
  const shown = (container) =>
    [...container.querySelectorAll('.card-link')].map((link) => Number(link.textContent.replace('Actor ', '')));
  const sorted = (numbers) => [...numbers].sort((a, b) => a - b);
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const click = (name) => fireEvent.click(screen.getByRole('button', { name }));

  beforeEach(() => {
    storage.removeItem(storage.KEYS.MATCH_ALL_TAGS);
    shuffleStarOrder();
  });

  it('picks them from every genre that an actor has', () => {
    const { container } = open('/');
    click('Filter by category');
    expect(screen.getAllByRole('checkbox').map((box) => box.closest('label').textContent)).toEqual(['Dancer', 'Singer']);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Singer' }));
    expect(sorted(shown(container))).toEqual([0, 1, 2, ...range(10, 19)]);
    expect(container.querySelector('.page-count')).toHaveTextContent('13');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Dancer' }));
    expect(sorted(shown(container))).toEqual(range(0, 19));
    click('All genres');
    expect(sorted(shown(container))).toEqual([0, 1, 2]);

    click('Clear');
    expect(shown(container)).toHaveLength(22);
  });

  it('shows the actors with any of them, those with the most of them first', () => {
    const { container } = open('/?genre=Dancer&genre=Singer');
    expect(sorted(shown(container).slice(0, 3))).toEqual([0, 1, 2]);
    expect(sorted(shown(container))).toEqual(range(0, 19));
    expect(container.querySelector('.page-count')).toHaveTextContent('20');

    // Sorted by name, they are in that order.
    click('Sort actors alphabetically');
    expect(shown(container).slice(0, 4)).toEqual([0, 1, 10, 11]);

    click('Stop filtering by Singer');
    expect(sorted(shown(container))).toEqual(range(0, 9));
    click('Stop filtering by Dancer');
    expect(shown(container)).toHaveLength(22);
  });

  it('can show only the actors with all of them', () => {
    const { container } = open('/?genre=Dancer&genre=Singer');
    click('All genres');
    expect(sorted(shown(container))).toEqual([0, 1, 2]);
  });

  it('says so when no actor has them', () => {
    const { container } = open('/?genre=Dancer&genre=Tall');
    click('All genres');
    expect(screen.getByText('No actor has all of these genres')).toBeInTheDocument();
    click('Show actors with any of the genres');
    expect(shown(container)).toHaveLength(10);

    click('Stop filtering by Dancer');
    expect(screen.getByText('No actors here')).toBeInTheDocument();
  });

  it('deletes the actor that was clicked', () => {
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    const updateStarDetails = jest.fn();
    open('/?genre=Singer', updateStarDetails);
    click('Delete Actor 12');
    expect(updateStarDetails).toHaveBeenCalledWith(tagged.filter((star) => star.Name !== 'Actor 12'));
  });
});

it('adds an actor from the page controls', () => {
  const { updateStarDetails } = renderPage();

  fireEvent.click(screen.getByRole('button', { name: 'Add actor' }));
  expect(screen.getByRole('heading', { name: 'Add New Actor' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('heading', { name: 'Add New Actor' })).toBeNull();
  expect(updateStarDetails).not.toHaveBeenCalled();
});

it("opens the new actor's page straight after Save Actor", () => {
  const { updateStarDetails } = renderPage();

  fireEvent.click(screen.getByRole('button', { name: 'Add actor' }));
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Cleo Vance' } });
  fireEvent.change(screen.getByLabelText('Image link'), { target: { value: 'https://example.test/c.jpg' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save Actor' }));

  expect(updateStarDetails).toHaveBeenCalledWith([...stars, expect.objectContaining({ Name: 'Cleo Vance' })]);
  expect(screen.getByTestId('location')).toHaveTextContent('/actor/cleo%20vance');
});

it('closes the Add Actor dialog with Esc', () => {
  const { updateStarDetails } = renderPage();

  fireEvent.click(screen.getByRole('button', { name: 'Add actor' }));
  fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Escape' });

  expect(screen.queryByRole('heading', { name: 'Add New Actor' })).toBeNull();
  expect(updateStarDetails).not.toHaveBeenCalled();
});

it('puts its controls in the header when there is one', () => {
  const WithHeader = () => {
    const [slot, setSlot] = useState(null);
    const value = useMemo(() => ({ slot, setSlot }), [slot]);
    return (
      <HeaderSlotContext.Provider value={value}>
        <Header onSignOut={() => {}} onSync={() => {}} onFetchData={() => {}} />
        <StarManager stars={stars} updateStarDetails={() => {}} />
      </HeaderSlotContext.Provider>
    );
  };
  render(
    <MemoryRouter>
      <WithHeader />
    </MemoryRouter>
  );

  const header = screen.getByRole('banner');
  for (const name of ['Add actor', 'Shuffle actors', 'Sort actors alphabetically']) {
    expect(within(header).getByRole('button', { name })).toBeInTheDocument();
  }
});
