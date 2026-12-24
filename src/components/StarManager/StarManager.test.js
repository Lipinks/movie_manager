import { useState, useMemo } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import StarManager from './StarManager';
import { shuffleStarOrder } from './starOrder';
import Header from '../Header/Header';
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

describe('star cards', () => {
  it('are links, laid over the whole card (.card-link), to the star', () => {
    renderPage();
    const link = screen.getByRole('link', { name: 'Bea Noor' });
    expect(link).toHaveClass('card-link');
    // The delete button is beside the link, not in it.
    expect(link.closest('.media-card')).toContainElement(screen.getByRole('button', { name: 'Delete Bea Noor' }));
    expect(link).not.toContainElement(screen.getByRole('button', { name: 'Delete Bea Noor' }));

    fireEvent.click(link);
    expect(screen.getByTestId('location')).toHaveTextContent('/star/bea%20noor');
  });

  it('show initials when the photo fails', () => {
    renderPage();
    const card = screen.getByRole('link', { name: 'Amara Dawn' }).closest('.media-card');
    fireEvent.error(card.querySelector('img'));

    expect(card.querySelector('img')).toBeNull();
    expect(card.querySelector('.media-fallback')).toHaveTextContent('AD');
  });

  it('delete without opening the star', () => {
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    const { updateStarDetails } = renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Bea Noor' }));
    expect(updateStarDetails).toHaveBeenCalledWith([stars[0]]);
    expect(screen.queryByTestId('location')).toBeNull();
  });
});

describe('the order of the stars', () => {
  // Enough stars that a random order can't realistically come out A–Z.
  const many = Array.from({ length: 30 }, (_, i) => ({ Name: `Star ${String(i).padStart(2, '0')}`, Image_Link: 'x' }));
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

  it('is random when the site opens, with every star shown once', () => {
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

  it('leaves the other cards in place when stars are edited, added or deleted', () => {
    const { container, rerender } = render(page(many));
    const before = shown(container);

    const edited = many.map((star) => (star.Name === 'Star 05' ? { ...star, Image_Link: 'new' } : star));
    rerender(page(edited));
    expect(shown(container)).toEqual(before);

    rerender(page([{ Name: 'Brand New', Image_Link: 'x' }, ...edited.filter((star) => star.Name !== 'Star 07')]));
    expect(shown(container)).toContain('Brand New');
    expect(shown(container).filter((name) => name !== 'Brand New')).toEqual(before.filter((name) => name !== 'Star 07'));
  });

  it('can be sorted A–Z and shuffled again', () => {
    const { container } = render(page(many));

    fireEvent.click(screen.getByRole('button', { name: 'Sort stars alphabetically' }));
    expect(shown(container)).toEqual(names);

    fireEvent.click(screen.getByRole('button', { name: 'Shuffle stars' }));
    expect(shown(container)).not.toEqual(names);
  });
});

it('adds a star from the page controls', () => {
  const { updateStarDetails } = renderPage();

  fireEvent.click(screen.getByRole('button', { name: 'Add star' }));
  expect(screen.getByRole('heading', { name: 'Add New Star' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('heading', { name: 'Add New Star' })).toBeNull();
  expect(updateStarDetails).not.toHaveBeenCalled();
});

it("opens the new star's page straight after Save Star", () => {
  const { updateStarDetails } = renderPage();

  fireEvent.click(screen.getByRole('button', { name: 'Add star' }));
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Cleo Vance' } });
  fireEvent.change(screen.getByLabelText('Image link'), { target: { value: 'https://example.test/c.jpg' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save Star' }));

  expect(updateStarDetails).toHaveBeenCalledWith([...stars, expect.objectContaining({ Name: 'Cleo Vance' })]);
  expect(screen.getByTestId('location')).toHaveTextContent('/star/cleo%20vance');
});

it('closes the Add Star dialog with Esc', () => {
  const { updateStarDetails } = renderPage();

  fireEvent.click(screen.getByRole('button', { name: 'Add star' }));
  fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Escape' });

  expect(screen.queryByRole('heading', { name: 'Add New Star' })).toBeNull();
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
  for (const name of ['Add star', 'Shuffle stars', 'Sort stars alphabetically']) {
    expect(within(header).getByRole('button', { name })).toBeInTheDocument();
  }
});
