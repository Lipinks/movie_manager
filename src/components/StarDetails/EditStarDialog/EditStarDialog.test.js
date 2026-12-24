import { render, screen, fireEvent } from '@testing-library/react';
import * as storage from '../../../utils/storage';
import EditStarDialog from './EditStarDialog';
import AddStarDialog from '../../StarManager/AddStarDialog/AddStarDialog';

const tagsShown = (kind) => [...document.querySelectorAll(`.tag-editor-tag.${kind}`)].map((el) => el.textContent);
const selectedTags = () => tagsShown('selected');

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  storage.setItem(storage.KEYS.STARS, [
    { Name: 'Amara Dawn', Image_Link: 'a', Tags: ['Drama'] },
    { Name: 'Bela Stone', Image_Link: 'b', Tags: ['Travel', 'Drama'] },
    // Saved before stars had tags, and with something that isn't a tag.
    { Name: 'Cora Lane', Image_Link: 'c' },
    { Name: 'Dina Vale', Image_Link: 'd', Tags: [null, ' '] },
  ]);
  storage.setItem(storage.KEYS.TAGS, ['Comedy']); // a video tag
});

it.each([
  ['Edit Star', /Save Changes/, <EditStarDialog star={{ Name: 'Amara', Image_Link: '' }} onSave={() => {}} onCancel={() => {}} />],
  ['Add Star', /Save Star/, <AddStarDialog onSave={() => {}} onCancel={() => {}} />],
])('%s keeps Save, Cancel and the error outside the part that scrolls', (_, saveLabel, dialog) => {
  render(dialog);
  const scrolls = document.querySelector('.modal-scroll');
  expect(scrolls).toContainElement(screen.getByPlaceholderText('Create new tag'));

  // Saving without an image is refused, with the reason shown.
  fireEvent.click(screen.getByRole('button', { name: saveLabel }));
  expect(scrolls).not.toContainElement(screen.getByRole('alert'));
  expect(scrolls).not.toContainElement(screen.getByRole('button', { name: saveLabel }));
  expect(scrolls).not.toContainElement(screen.getByRole('button', { name: 'Cancel' }));
});

describe('Edit Star', () => {
  it("shows the star's tags and saves changes to them", () => {
    const onSave = jest.fn();
    render(
      <EditStarDialog
        star={{ Name: 'Amara Dawn', Image_Link: 'https://example.test/a.jpg', Tags: ['Drama'] }}
        onSave={onSave}
        onCancel={() => {}}
      />
    );
    expect(selectedTags()).toEqual(['Drama']);
    expect(tagsShown('available')).toEqual(['Travel']);

    fireEvent.click(screen.getByText('Travel', { selector: '.available .chip-text' }));
    fireEvent.click(screen.getByText('Drama', { selector: '.selected .chip-text' }));
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ Name: 'Amara Dawn', Tags: ['Travel'] }));
  });

  it('closes with Esc, without saving', () => {
    const onSave = jest.fn();
    const onCancel = jest.fn();
    render(<EditStarDialog star={{ Name: 'Amara', Image_Link: 'x' }} onSave={onSave} onCancel={onCancel} />);

    fireEvent.keyDown(screen.getByLabelText('Image link'), { key: 'Escape' });

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('copes with stars saved before they had tags', () => {
    render(<EditStarDialog star={{ Name: 'Old', Image_Link: 'x' }} onSave={() => {}} onCancel={() => {}} />);
    expect(selectedTags()).toEqual([]);
  });
});

describe('Add Star', () => {
  it('saves the tags picked for the new star, reusing an existing spelling', () => {
    const create = (tag) => {
      fireEvent.change(screen.getByPlaceholderText(/new tag/i), { target: { value: tag } });
      fireEvent.keyDown(screen.getByPlaceholderText(/new tag/i), { key: 'Enter' });
    };
    const onSave = jest.fn();
    render(<AddStarDialog onSave={onSave} onCancel={() => {}} isDuplicateName={() => false} />);

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Bea Noor' } });
    fireEvent.change(screen.getByLabelText('Image link'), { target: { value: 'https://example.test/b.jpg' } });
    fireEvent.click(screen.getByText('Travel', { selector: '.available .chip-text' }));
    // Typing "drama" when "Drama" exists picks "Drama" rather than adding a twin.
    create('drama');
    create('Dancer');
    create('dancer');
    // The same goes for a tag that videos have: it is one category.
    create('comedy');
    fireEvent.click(screen.getByRole('button', { name: 'Save Star' }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ Name: 'Bea Noor', Tags: ['Travel', 'Drama', 'Dancer', 'Comedy'] })
    );
    // None of it was added to the video tags.
    expect(storage.getItem(storage.KEYS.TAGS)).toEqual(['Comedy']);
  });
});
