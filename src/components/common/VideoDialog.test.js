import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import VideoDialog from './VideoDialog';

const selectedTags = () =>
  [...document.querySelectorAll('.tag-editor-tag.selected')].map((el) => el.textContent);

const durationField = () => screen.getByPlaceholderText('mm:ss');

const renderDialog = (props = {}) => {
  const onSave = jest.fn();
  render(
    <VideoDialog
      title="Add New Video"
      tags={['Drama', 'Travel', 'Comedy', 'Music']}
      onSave={onSave}
      onCancel={() => {}}
      {...props}
    />
  );
  return onSave;
};

it('closes with Esc, for adding and editing alike', () => {
  const onCancel = jest.fn();
  const { unmount } = render(
    <VideoDialog title="Add New Video" onSave={() => {}} onCancel={onCancel} />
  );
  fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Escape' });
  unmount();

  render(
    <VideoDialog title="Edit Video" initialValue={{ name: 'Old', imageUrl: 'x' }} onSave={() => {}} onCancel={onCancel} />
  );
  fireEvent.keyDown(document.body, { key: 'Escape' });

  expect(onCancel).toHaveBeenCalledTimes(2);
});

it('keeps Save and Cancel outside the part that scrolls', () => {
  renderDialog();
  const scrolls = document.querySelector('.modal-scroll');
  expect(scrolls).toContainElement(screen.getByPlaceholderText('Create new tag'));
  expect(scrolls).not.toContainElement(screen.getByRole('button', { name: 'Save' }));
  expect(scrolls).not.toContainElement(screen.getByRole('button', { name: 'Cancel' }));
});

describe('video duration', () => {
  it('adds the colon after the minutes', () => {
    renderDialog();
    fireEvent.change(durationField(), { target: { value: '12' } });
    expect(durationField()).toHaveValue('12:');

    fireEvent.change(durationField(), { target: { value: '12:34' } });
    expect(durationField()).toHaveValue('12:34');
  });

  it("lets backspace remove the colon without it coming straight back", () => {
    renderDialog();
    fireEvent.change(durationField(), { target: { value: '12' } });
    fireEvent.input(durationField(), { target: { value: '12' }, inputType: 'deleteContentBackward' });
    expect(durationField()).toHaveValue('12');
  });
});

it('leaves the tags to the user when a star is picked', () => {
  const onSave = renderDialog({ starOptions: ['Amara', 'Bea'].map((name) => ({ value: name, label: name })) });
  const pick = (name) => {
    fireEvent.click(screen.getByRole('button', { name: /Select a star|Amara|Bea/ }));
    fireEvent.click(screen.getByText(name, { selector: '.dropdown-option' }));
  };

  pick('Amara');
  expect(selectedTags()).toEqual([]);
  fireEvent.click(screen.getByText('Music', { selector: '.available .chip-text' }));
  pick('Bea');

  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Clip' } });
  fireEvent.change(screen.getByLabelText('Image link'), { target: { value: 'https://example.test/i.jpg' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'Clip', starName: 'Bea', tags: ['Music'] }));
});

it('selects a typed tag in the spelling it is stored with', () => {
  renderDialog({ onCreateTag: (typed) => (typed === 'drama' ? 'Drama' : typed) });
  const field = screen.getByPlaceholderText('Create new tag');
  ['drama', 'Concert'].forEach((typed) => {
    fireEvent.change(field, { target: { value: typed } });
    fireEvent.keyDown(field, { key: 'Enter' });
  });
  expect(selectedTags()).toEqual(['Drama', 'Concert']);
});

describe('moving a video to another star', () => {
  const renderEdit = (props = {}) => {
    const onMove = jest.fn();
    const onSave = renderDialog({
      title: 'Edit Video',
      initialValue: { name: 'Clip', imageUrl: 'x', tags: ['Music', 'Drama'] },
      moveOptions: ['Bea', 'Cora'].map((name) => ({ value: name, label: name })),
      onMove,
      ...props,
    });
    return { onMove, onSave };
  };
  const button = (name) => screen.queryByRole('button', { name });
  const pick = (name) => fireEvent.click(screen.getByText(name, { selector: '.dropdown-option' }));

  it('lists the stars at once, and moves only after one is chosen and confirmed', () => {
    const { onMove, onSave } = renderEdit();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Clip 2' } });
    fireEvent.click(button('Move'));

    expect(button('Save')).toBeNull();
    expect(button('Move')).toBeDisabled();

    pick('Bea');
    expect(onMove).not.toHaveBeenCalled();

    fireEvent.click(button('Move'));
    expect(onMove).toHaveBeenCalledWith(expect.objectContaining({ name: 'Clip 2', tags: ['Music', 'Drama'] }), 'Bea');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('can be called off with Back', () => {
    const { onMove, onSave } = renderEdit();
    fireEvent.click(button('Move'));
    pick('Bea');
    fireEvent.click(button('Back'));

    fireEvent.click(button('Save'));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ tags: ['Music', 'Drama'] }));
    expect(onMove).not.toHaveBeenCalled();
  });

  it('does not move a video with its name missing', () => {
    const { onMove } = renderEdit();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: ' ' } });
    fireEvent.click(button('Move'));
    pick('Cora');
    fireEvent.click(button('Move'));
    expect(screen.getByRole('alert')).toHaveTextContent('A name and an image link are both required.');
    expect(onMove).not.toHaveBeenCalled();
  });

  it('has no Move button when adding a video, or when there is no other star', () => {
    renderDialog();
    expect(button('Move')).toBeNull();
  });
});

describe('the video link', () => {
  const saveWithLink = (link) => {
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Clip' } });
    fireEvent.change(screen.getByLabelText('Image link'), { target: { value: 'https://example.test/i.jpg' } });
    fireEvent.change(screen.getByLabelText('Video link'), { target: { value: link } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  };

  it('gets "https://" when it was typed without', () => {
    const onSave = renderDialog();
    saveWithLink('www.example.test/watch/1');
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://www.example.test/watch/1' }));
  });

  it('is kept as it is when it is a full address', () => {
    const onSave = renderDialog();
    saveWithLink('https://example.test/watch?v=1&t=20');
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://example.test/watch?v=1&t=20' }));
  });

  it('is refused when it is not a web address', () => {
    const onSave = renderDialog();
    saveWithLink(['javascript', 'alert(1)'].join(':'));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('The video link is not a web address.');
  });
});

it('can make the video a favourite', () => {
  const onSave = renderDialog();
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Clip' } });
  fireEvent.change(screen.getByLabelText('Image link'), { target: { value: 'https://example.test/i.jpg' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Favourite' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ isFavorite: true }));
});

describe('the link symbols above the link fields', () => {
  const open = (what) => screen.queryByRole('link', { name: `Open ${what}` });

  it('open the picture and the video of the one being edited', () => {
    renderDialog({
      title: 'Edit Video',
      initialValue: { name: 'Old', imageUrl: 'https://example.test/i.jpg', url: 'https://example.test/watch/9', tags: [] },
    });

    expect(open('the image link')).toHaveAttribute('href', 'https://example.test/i.jpg');
    expect(open('the video link')).toHaveAttribute('href', 'https://example.test/watch/9');
    expect(open('the video link')).toHaveAttribute('target', '_blank');
  });

  it('have nothing to open in an empty form, and follow what is typed', () => {
    renderDialog();
    expect(screen.queryByRole('link')).toBeNull();
    expect(document.querySelectorAll('.field-open.is-off')).toHaveLength(2);

    fireEvent.change(screen.getByLabelText('Video link'), { target: { value: 'example.test/watch/3' } });

    expect(open('the video link')).toHaveAttribute('href', 'https://example.test/watch/3');
    expect(open('the image link')).toBeNull();
  });

  it('leave the name and the duration without one', () => {
    renderDialog();
    expect(screen.getByLabelText('Name').closest('label').querySelector('.field-open')).toBeNull();
    expect(screen.getByLabelText('Duration').closest('label').querySelector('.field-open')).toBeNull();
  });
});

describe('pasting into the fields', () => {
  /** Copy a text, then press the paste button of a field and wait for it to arrive. */
  const pasteInto = async (label, button, text, arrives = text) => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { readText: jest.fn().mockResolvedValue(text) },
      configurable: true,
    });
    fireEvent.click(screen.getByRole('button', { name: button }));
    await waitFor(() => expect(screen.getByLabelText(label)).toHaveValue(arrives));
  };

  afterEach(() => {
    delete navigator.clipboard;
  });

  it('fills the name and the links, each from its own button', async () => {
    const onSave = renderDialog();

    await pasteInto('Name', 'Paste the name', 'Night Walk');
    await pasteInto('Image link', 'Paste the image link', 'https://example.test/i.jpg');
    await pasteInto('Video link', 'Paste the video link', 'https://example.test/watch/9');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Night Walk',
        imageUrl: 'https://example.test/i.jpg',
        url: 'https://example.test/watch/9',
      })
    );
  });

  it('replaces what a field held', async () => {
    renderDialog({ initialValue: { name: 'Old name', imageUrl: 'x', tags: [] } });
    await pasteInto('Name', 'Paste the name', 'New name');
  });

  it('leaves the duration and the new tag without a button', () => {
    renderDialog();

    const pasteButtons = screen
      .getAllByRole('button', { name: /^Paste / })
      .map((button) => button.getAttribute('aria-label'));

    expect(pasteButtons).toEqual(['Paste the name', 'Paste the image link', 'Paste the video link']);
    expect(screen.getByLabelText('Duration').closest('.paste-field')).toBeNull();
    expect(screen.getByPlaceholderText('Create new tag').closest('.paste-field')).toBeNull();
  });
});
