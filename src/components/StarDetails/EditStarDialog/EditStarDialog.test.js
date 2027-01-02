import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import * as storage from '../../../utils/storage';
import EditStarDialog from './EditStarDialog';
import AddStarDialog from '../../StarManager/AddStarDialog/AddStarDialog';
import Feedback from '../../common/feedback';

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
  ['Edit Actor', /Save Changes/, <EditStarDialog star={{ Name: 'Amara', Image_Link: '' }} onSave={() => {}} onCancel={() => {}} />],
  ['Add Actor', /Save Actor/, <AddStarDialog onSave={() => {}} onCancel={() => {}} />],
])('%s keeps Save, Cancel and the error outside the part that scrolls', (_, saveLabel, dialog) => {
  render(dialog);
  const scrolls = document.querySelector('.modal-scroll');
  expect(scrolls).toContainElement(screen.getByPlaceholderText('New genre'));

  // Saving without an image is refused, with the reason shown.
  fireEvent.click(screen.getByRole('button', { name: saveLabel }));
  expect(scrolls).not.toContainElement(screen.getByRole('alert'));
  expect(scrolls).not.toContainElement(screen.getByRole('button', { name: saveLabel }));
  expect(scrolls).not.toContainElement(screen.getByRole('button', { name: 'Cancel' }));
});

describe('Edit Actor', () => {
  it("shows the actor's genres and saves changes to them", () => {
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

  describe('the name, which can\'t be changed', () => {
    const star = { Name: 'Amara Dawn', Image_Link: 'https://example.test/a.jpg' };
    const copyButton = () => screen.getByLabelText(/Name/).closest('.paste-field').querySelector('button');

    afterEach(() => {
      delete navigator.clipboard;
    });

    it('has a copy button in its field that copies it', async () => {
      const writeText = jest.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      render(<EditStarDialog star={star} onSave={() => {}} onCancel={() => {}} />);

      expect(screen.getByLabelText(/Name/)).toBeDisabled();
      expect(copyButton()).toHaveAccessibleName('Copy actor name');
      fireEvent.click(copyButton());

      expect(writeText).toHaveBeenCalledWith('Amara Dawn');
      await waitFor(() => expect(copyButton()).toHaveAccessibleName('Copied'));
    });

    it('says so when the browser refuses to copy', async () => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: jest.fn().mockRejectedValue(new Error('denied')) },
        configurable: true,
      });
      render(<EditStarDialog star={star} onSave={() => {}} onCancel={() => {}} />);

      fireEvent.click(copyButton());

      await waitFor(() => expect(copyButton()).toHaveAccessibleName("Couldn't copy"));
    });

    it('is the only field with a copy button', () => {
      render(<EditStarDialog star={star} onSave={() => {}} onCancel={() => {}} />);
      expect(document.querySelectorAll('.copy-btn')).toHaveLength(1);
    });
  });

  describe('the link symbols above the link fields', () => {
    const open = (what) => screen.queryByRole('link', { name: `Open ${what}` });

    it('open the picture and the Data Base page the actor has', () => {
      render(
        <EditStarDialog
          star={{ Name: 'Amara', Image_Link: 'https://example.test/a.jpg', Data_Base: 'https://db.example.test/amara' }}
          onSave={() => {}}
          onCancel={() => {}}
        />
      );

      expect(open('the image link')).toHaveAttribute('href', 'https://example.test/a.jpg');
      expect(open('the Data Base link')).toHaveAttribute('href', 'https://db.example.test/amara');
      expect(open('the image link')).toHaveAttribute('target', '_blank');
    });

    it('follow what is typed, before it is saved', () => {
      const onSave = jest.fn();
      render(<EditStarDialog star={{ Name: 'Amara', Image_Link: 'https://example.test/a.jpg' }} onSave={onSave} onCancel={() => {}} />);
      // No Data Base link yet: nothing to open.
      expect(open('the Data Base link')).toBeNull();

      fireEvent.change(screen.getByLabelText(/Data Base link/, { selector: 'input' }), { target: { value: 'https://db.example.test/new' } });
      fireEvent.change(screen.getByLabelText('Image link'), { target: { value: 'https://example.test/other.jpg' } });

      expect(open('the Data Base link')).toHaveAttribute('href', 'https://db.example.test/new');
      expect(open('the image link')).toHaveAttribute('href', 'https://example.test/other.jpg');
      expect(onSave).not.toHaveBeenCalled();
    });

    it('sit in the label above their field, not above the name', () => {
      render(<EditStarDialog star={{ Name: 'Amara', Image_Link: 'https://example.test/a.jpg' }} onSave={() => {}} onCancel={() => {}} />);

      expect(screen.getByLabelText('Image link').closest('label').querySelector('.field-head .field-open')).not.toBeNull();
      expect(screen.getByLabelText(/Name/).closest('label').querySelector('.field-open')).toBeNull();
      expect(document.querySelectorAll('.field-open')).toHaveLength(2);
    });
  });

  it('closes with Esc, without saving', () => {
    const onSave = jest.fn();
    const onCancel = jest.fn();
    render(<EditStarDialog star={{ Name: 'Amara', Image_Link: 'x' }} onSave={onSave} onCancel={onCancel} />);

    fireEvent.keyDown(screen.getByLabelText('Image link'), { key: 'Escape' });

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('copes with actors saved before they had genres', () => {
    render(<EditStarDialog star={{ Name: 'Old', Image_Link: 'x' }} onSave={() => {}} onCancel={() => {}} />);
    expect(selectedTags()).toEqual([]);
  });
});

describe('Add Actor', () => {
  it('gets a link symbol above a link field once it holds a link', () => {
    render(<AddStarDialog onSave={() => {}} onCancel={() => {}} isDuplicateName={() => false} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(document.querySelectorAll('.field-open.is-off')).toHaveLength(2);

    fireEvent.change(screen.getByLabelText('Image link'), { target: { value: 'https://example.test/b.jpg' } });
    fireEvent.change(screen.getByLabelText(/Data Base link/, { selector: 'input' }), { target: { value: 'db.example.test/bea' } });

    expect(screen.getByRole('link', { name: 'Open the image link' })).toHaveAttribute('href', 'https://example.test/b.jpg');
    expect(screen.getByRole('link', { name: 'Open the Data Base link' })).toHaveAttribute('href', 'https://db.example.test/bea');
    // The name is typed here, so it has a paste button, not a copy button.
    expect(document.querySelector('.copy-btn')).toBeNull();
  });

  it('saves the genres picked for the new actor, reusing an existing spelling', () => {
    const create = (tag) => {
      fireEvent.change(screen.getByPlaceholderText(/new genre/i), { target: { value: tag } });
      fireEvent.keyDown(screen.getByPlaceholderText(/new genre/i), { key: 'Enter' });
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
    fireEvent.click(screen.getByRole('button', { name: 'Save Actor' }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ Name: 'Bea Noor', Tags: ['Travel', 'Drama', 'Dancer', 'Comedy'] })
    );
    // None of it was added to the video tags.
    expect(storage.getItem(storage.KEYS.TAGS)).toEqual(['Comedy']);
  });
});

describe('deleting actor genres', () => {
  const amara = { Name: 'Amara Dawn', Image_Link: 'a', Tags: ['Drama'] };
  const starTags = () => storage.getItem(storage.KEYS.STARS).slice(0, 2).map((star) => star.Tags);
  const askToDelete = (tag) => {
    fireEvent.click(screen.getByRole('button', { name: `Delete ${tag}` }));
    return within(screen.getByRole('alertdialog'));
  };

  beforeEach(() => {
    storage.setItem(storage.KEYS.FAVORITES, {
      'cora lane': [{ id: 1, name: 'Clip', imageUrl: 'x', tags: ['Drama'] }],
    });
  });

  it('takes a genre off every actor after asking, also one that is selected', () => {
    const onSave = jest.fn();
    render(<><EditStarDialog star={amara} onSave={onSave} onCancel={() => {}} /><Feedback /></>);
    expect(screen.queryByRole('button', { name: 'Delete Drama' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Delete genres' }));
    expect(tagsShown('deletable')).toEqual(['Drama', 'Travel']);

    const question = askToDelete('Drama');
    expect(question.getByText('Delete the actor genre “Drama”?')).toBeInTheDocument();
    expect(question.getByText(/removed from 2 actors\. The actors themselves will not be deleted\./)).toHaveTextContent(
      '1 video has this genre too and keeps it.'
    );
    expect(starTags()).toEqual([['Drama'], ['Travel', 'Drama']]);
    fireEvent.click(question.getByRole('button', { name: 'Delete' }));

    expect(starTags()).toEqual([[], ['Travel']]);
    expect(storage.getItem(storage.KEYS.FAVORITES)['cora lane'][0].tags).toEqual(['Drama']);
    expect(selectedTags()).toEqual([]);
    expect(tagsShown('deletable')).toEqual(['Travel']);

    // Saving the star doesn't bring it back.
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(tagsShown('available')).toEqual(['Travel']);
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ Tags: [] }));
  });

  it('changes nothing when the answer is Cancel', () => {
    render(<><AddStarDialog onSave={() => {}} onCancel={() => {}} /><Feedback /></>);
    fireEvent.click(screen.getByRole('button', { name: 'Delete genres' }));
    fireEvent.click(askToDelete('Travel').getByRole('button', { name: 'Cancel' }));

    expect(starTags()).toEqual([['Drama'], ['Travel', 'Drama']]);
    expect(tagsShown('deletable')).toEqual(['Drama', 'Travel']);
    // The keyboard is back in the pop-up.
    expect(screen.getByRole('button', { name: 'Done' })).toHaveFocus();
  });
});
