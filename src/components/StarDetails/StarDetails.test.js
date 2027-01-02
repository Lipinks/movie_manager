import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom';
import * as starsService from '../../services/starsService';
import * as storage from '../../utils/storage';
import StarDetails from './StarDetails';

const texts = (selector) => [...document.querySelectorAll(selector)].map((el) => el.textContent);

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
});

describe("an actor's genres", () => {
  const renderStar = () => {
    storage.setItem(storage.KEYS.STARS, [
      { Name: 'Amara Dawn', Image_Link: 'a.jpg', Tags: ['Dancer'] },
      { Name: 'Bela Stone', Image_Link: 'b.jpg', Tags: ['Singer'] },
    ]);
    // "Dancer" is from when stars and videos shared this list.
    storage.setItem(storage.KEYS.TAGS, ['Dancer', 'Drama', 'Music', 'Travel']);
    storage.setItem(storage.KEYS.FAVORITES, {
      'amara dawn': [{ id: 1, name: 'Night Walk', imageUrl: '1.jpg', url: '', tags: ['Drama', 'Dancer', 'Music'] }],
      'bela stone': [{ id: 2, name: 'Day Walk', imageUrl: '2.jpg', url: '', tags: ['Drama'] }],
    });

    const StarPage = () => {
      const [stars, setStars] = useState(() => starsService.getStars());
      return <StarDetails stars={stars} onStarsUpdate={(next) => setStars(starsService.saveStars(next))} />;
    };
    render(
      <MemoryRouter initialEntries={['/actor/amara%20dawn']}>
        <Routes>
          <Route path="/actor/:starName" element={<StarPage />} />
        </Routes>
      </MemoryRouter>
    );
  };
  const storedTags = (star) => storage.getItem(storage.KEYS.FAVORITES)[star][0].tags;
  const create = (tag) => {
    fireEvent.change(screen.getByPlaceholderText('New genre'), { target: { value: tag } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Genre' }));
  };

  it('come off their videos when the actor gets them', () => {
    renderStar();
    fireEvent.click(screen.getByRole('button', { name: /Edit Actor/ }));
    // The other stars' tags are offered, not the videos' ones.
    expect(texts('.tag-editor-tag.available')).toEqual(['Singer']);
    create('drama'); // the videos' "Drama"
    create('Model');
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));

    expect(texts('.star-profile-tags li')).toEqual(['Dancer', 'Drama', 'Model']);
    expect(starsService.getStars()[0].Tags).toEqual(['Dancer', 'Drama', 'Model']);
    expect(storedTags('amara dawn')).toEqual(['Music']);
    expect(texts('.video-tag')).toEqual(['Music']);
    expect(storedTags('bela stone')).toEqual(['Drama']);
  });

  it('stay on the videos if the actor could not be saved', () => {
    renderStar();
    fireEvent.click(screen.getByRole('button', { name: /Edit Actor/ }));
    create('Drama');

    const saving = jest.spyOn(starsService, 'saveStars').mockImplementation(() => {
      throw new Error('Storage is full');
    });
    const handled = (event) => event.preventDefault(); // or it is printed
    window.addEventListener('error', handled);
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));
    expect(saving).toHaveBeenCalled();
    window.removeEventListener('error', handled);
    saving.mockRestore();

    expect(storedTags('amara dawn')).toEqual(['Drama', 'Dancer', 'Music']);
  });

  it('are not on the videos either once the actor no longer has them', () => {
    renderStar();
    // Its copy of the star's tag, made by an earlier version, isn't shown.
    expect(texts('.video-tag')).toEqual(['Drama', 'Music']);

    fireEvent.click(screen.getByRole('button', { name: /Edit Actor/ }));
    fireEvent.click(screen.getByText('Dancer', { selector: '.selected .chip-text' }));
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));

    expect(texts('.video-tag')).toEqual(['Drama', 'Music']);
    expect(storedTags('amara dawn')).toEqual(['Drama', 'Music']);
  });

  it('are not given to a new video, nor offered for it', () => {
    renderStar();
    fireEvent.click(screen.getByRole('button', { name: 'Add Video' }));
    expect(texts('.tag-editor-tag.selected')).toEqual([]);
    expect(texts('.tag-editor-tag.available')).toEqual(['Drama', 'Music', 'Travel']);
  });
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
      <MemoryRouter initialEntries={['/actor/amara%20dawn']}>
        <Routes>
          <Route path="/actor/:starName" element={<StarPage />} />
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

  it('starts with just the add box, and adds addresses to this actor only', () => {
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

  it('keeps the links when the actor is edited', () => {
    renderStar(['https://a.test/']);
    fireEvent.click(screen.getByRole('button', { name: /Edit Actor/ }));
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));
    expect(saved[0].Links).toEqual(['https://a.test/']);
  });
});

it("closes an actor's pop-up when another actor is opened, instead of keeping it for that one", () => {
  storage.setItem(storage.KEYS.STARS, [
    { Name: 'Amara Dawn', Image_Link: 'a.jpg', Tags: ['Dancer'] },
    { Name: 'Bela Stone', Image_Link: 'b.jpg', Tags: ['Singer'] },
  ]);
  // As the search does from over the page.
  const OpenBela = () => {
    const navigate = useNavigate();
    return <button type="button" onClick={() => navigate('/actor/bela%20stone')}>Open Bela</button>;
  };
  render(
    <MemoryRouter initialEntries={['/actor/amara%20dawn']}>
      <OpenBela />
      <Routes>
        <Route path="/actor/:starName" element={<StarDetails stars={starsService.getStars()} onStarsUpdate={() => {}} />} />
      </Routes>
    </MemoryRouter>
  );

  fireEvent.click(screen.getByRole('button', { name: /Edit Actor/ }));
  expect(screen.getByRole('dialog', { name: 'Edit Actor' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Open Bela' }));

  expect(screen.getByRole('heading', { name: 'Bela Stone' })).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).toBeNull();
});
