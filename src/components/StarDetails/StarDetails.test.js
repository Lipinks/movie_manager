import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import * as storage from '../../utils/storage';
import StarDetails from './StarDetails';

const tagsOfVideo = (name) =>
  storage.getItem(storage.KEYS.FAVORITES)['amara dawn'].find((video) => video.name === name).tags;

const chipsOnCard = (container, name) =>
  [...container.querySelectorAll('.video-card')]
    .find((card) => card.textContent.includes(name))
    .querySelectorAll('.video-tag');

const Page = () => {
  const [stars, setStars] = useState([{ Name: 'Amara Dawn', Image_Link: 'a.jpg', Tags: ['Drama'] }]);
  return <StarDetails stars={stars} onStarsUpdate={setStars} />;
};

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  storage.setItem(storage.KEYS.TAGS, ['Drama', 'Travel', 'Music']);
  storage.setItem(storage.KEYS.FAVORITES, {
    'amara dawn': [
      { id: 1, name: 'Desert Road Trip', imageUrl: '1.jpg', url: 'https://example.test/1', tags: ['Drama', 'Music'] },
      { id: 2, name: 'Night Walk', imageUrl: '2.jpg', url: 'https://example.test/2', tags: [] },
    ],
  });
});

it("adds and removes a star's tags on all of that star's videos", () => {
  const { container } = render(
    <MemoryRouter initialEntries={['/star/amara%20dawn']}>
      <Routes>
        <Route path="/star/:starName" element={<Page />} />
      </Routes>
    </MemoryRouter>
  );

  fireEvent.click(screen.getByRole('button', { name: /Edit Star/ }));
  expect(screen.getByText(/all 2 of Amara Dawn's videos/)).toBeInTheDocument();

  fireEvent.click(screen.getByText('Travel', { selector: '.tag-editor-tag.available' }));
  fireEvent.click(screen.getByText('Drama', { selector: '.tag-editor-tag.selected' }));
  fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));

  // Saved: Travel added everywhere, Drama removed, other tags kept.
  expect(tagsOfVideo('Desert Road Trip')).toEqual(['Music', 'Travel']);
  expect(tagsOfVideo('Night Walk')).toEqual(['Travel']);
  // And the page shows it straight away.
  expect([...chipsOnCard(container, 'Desert Road Trip')].map((chip) => chip.textContent)).toEqual(['Music', 'Travel']);
});

describe('site links', () => {
  // Joined so the linter doesn't take this test input for a real script link.
  const SCRIPT_URL = ['javascript', 'alert(1)'].join(':');
  let saved;

  /** The star's page with the given links; `saved` follows what gets stored. */
  const renderStar = (Links) => {
    const StarPage = () => {
      const [stars, setStars] = useState([
        { Name: 'Amara Dawn', Image_Link: 'a.jpg', Tags: ['Drama'], ...(Links && { Links }) },
        { Name: 'Bela Stone', Image_Link: 'b.jpg', Tags: [] },
      ]);
      saved = stars;
      return <StarDetails stars={stars} onStarsUpdate={setStars} />;
    };
    render(
      <MemoryRouter initialEntries={['/star/amara%20dawn']}>
        <Routes>
          <Route path="/star/:starName" element={<StarPage />} />
        </Routes>
      </MemoryRouter>
    );
  };

  const sites = () => within(screen.getByRole('region', { name: 'Sites' }));
  const shownLinks = () => sites().queryAllByRole('link').map((link) => link.getAttribute('href'));
  const add = (typed) => {
    const box = sites().getByRole('textbox', { name: 'Add a site' });
    fireEvent.change(box, { target: { value: typed } });
    fireEvent.submit(box.closest('form'));
    return box;
  };

  it('starts with just the add box, and adds addresses to this star only', () => {
    renderStar();
    expect(shownLinks()).toEqual([]);

    expect(add('example.com')).toHaveValue('');
    add('https://www.example.org/amara/');

    expect(shownLinks()).toEqual(['https://example.com/', 'https://www.example.org/amara/']);
    expect(sites().getByRole('link', { name: 'example.org/amara' })).toHaveAttribute('target', '_blank');
    expect(saved[0]).toMatchObject({ Tags: ['Drama'], Links: ['https://example.com/', 'https://www.example.org/amara/'] });
    expect(saved[1].Links).toBeUndefined();
  });

  it('removes only the chosen address', () => {
    renderStar(['https://a.test/', 'https://b.test/', 'https://c.test/']);
    fireEvent.click(sites().getByRole('button', { name: 'Remove b.test' }));
    expect(shownLinks()).toEqual(['https://a.test/', 'https://c.test/']);
    expect(saved[0].Links).toEqual(['https://a.test/', 'https://c.test/']);
  });

  it.each([
    ['text that is not an address', 'not a site', /not a valid site address/],
    ['a script address', SCRIPT_URL, /not a valid site address/],
    ['an address already in the list', 'a.test', /already in the list/],
  ])('refuses %s and keeps what was typed', (_, typed, message) => {
    renderStar(['https://a.test/']);
    expect(add(typed)).toHaveValue(typed);
    expect(sites().getByRole('alert')).toHaveTextContent(message);
    expect(shownLinks()).toEqual(['https://a.test/']);
  });

  it('never shows a stored value that is not a web address', () => {
    renderStar([SCRIPT_URL, null, 'https://a.test/']);
    expect(shownLinks()).toEqual(['https://a.test/']);
  });

  it('keeps the links when the star is edited', () => {
    renderStar(['https://a.test/']);
    fireEvent.click(screen.getByRole('button', { name: /Edit Star/ }));
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));
    expect(saved[0].Links).toEqual(['https://a.test/']);
  });
});
