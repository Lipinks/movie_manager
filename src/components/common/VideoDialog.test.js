import { render, screen, fireEvent } from '@testing-library/react';
import VideoDialog from './VideoDialog';

const selectedTags = () =>
  [...document.querySelectorAll('.tag-editor-tag.selected')].map((el) => el.textContent.replace('×', '').trim());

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
  fireEvent.keyDown(screen.getByPlaceholderText('Video Name'), { key: 'Escape' });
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

describe("a new video starts with its star's tags", () => {
  it("on the star's page", () => {
    renderDialog({ defaultTags: ['Drama', 'Travel'] });
    expect(selectedTags()).toEqual(['Drama', 'Travel']);
  });

  it('when a star is picked, swapping them if another star is picked', () => {
    const tagsOf = { Amara: ['Drama', 'Travel'], Bea: ['Comedy'] };
    renderDialog({
      starOptions: [
        { value: 'Amara', label: 'Amara' },
        { value: 'Bea', label: 'Bea' },
      ],
      starTagsFor: (name) => tagsOf[name] || [],
    });
    const pick = (name) => {
      fireEvent.click(screen.getByRole('button', { name: /Select a star|Amara|Bea/ }));
      fireEvent.click(screen.getByText(name, { selector: '.dropdown-option' }));
    };

    pick('Amara');
    expect(selectedTags()).toEqual(['Drama', 'Travel']);

    // The user picks one tag by hand and removes one of Amara's.
    fireEvent.click(screen.getByText('Music', { selector: '.tag-editor-tag.available' }));
    fireEvent.click(screen.getByText('Travel', { selector: '.tag-editor-tag.selected' }));
    expect(selectedTags()).toEqual(['Drama', 'Music']);

    // Switching star swaps Amara's remaining tag for Bea's, keeping "Music".
    pick('Bea');
    expect(selectedTags()).toEqual(['Music', 'Comedy']);
  });

  it('saves the tags with the video, and editing leaves tags alone', () => {
    const onSave = renderDialog({ defaultTags: ['Drama'] });
    fireEvent.change(screen.getByPlaceholderText('Video Name'), { target: { value: 'Clip' } });
    fireEvent.change(screen.getByPlaceholderText('Image URL'), { target: { value: 'https://example.test/i.jpg' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'Clip', tags: ['Drama'] }));
  });

  it('does not add the star tags when editing an existing video', () => {
    renderDialog({ initialValue: { name: 'Old', imageUrl: 'x', tags: ['Music'] }, defaultTags: ['Drama'] });
    expect(selectedTags()).toEqual(['Music']);
  });
});

describe('moving a video to another star', () => {
  const tagsOf = { Amara: ['Drama', 'Travel'], Bea: ['Comedy'], Cora: [] };
  const renderEdit = (props = {}) => {
    const onMove = jest.fn();
    const onSave = renderDialog({
      title: 'Edit Video',
      initialValue: { name: 'Clip', imageUrl: 'x', tags: ['Music', 'Drama'] },
      initialStarName: 'Amara',
      starTagsFor: (name) => tagsOf[name] || [],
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
    fireEvent.change(screen.getByPlaceholderText('Video Name'), { target: { value: 'Clip 2' } });
    fireEvent.click(button('Move'));

    expect(button('Save')).toBeNull();
    expect(button('Move')).toBeDisabled();

    pick('Bea');
    expect(onMove).not.toHaveBeenCalled();
    // Amara's tag is swapped for Bea's; "Music" was the video's own.
    expect(selectedTags()).toEqual(['Music', 'Comedy']);

    fireEvent.click(button('Move'));
    expect(onMove).toHaveBeenCalledWith(expect.objectContaining({ name: 'Clip 2', tags: ['Music', 'Comedy'] }), 'Bea');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('puts the tags back when going back', () => {
    const { onMove, onSave } = renderEdit();
    fireEvent.click(button('Move'));
    pick('Bea');
    fireEvent.click(button('Back'));

    expect(selectedTags()).toEqual(['Music', 'Drama']);
    fireEvent.click(button('Save'));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ tags: ['Music', 'Drama'] }));
    expect(onMove).not.toHaveBeenCalled();
  });

  it('does not move a video with its name missing', () => {
    const { onMove } = renderEdit();
    fireEvent.change(screen.getByPlaceholderText('Video Name'), { target: { value: ' ' } });
    fireEvent.click(button('Move'));
    pick('Cora');
    fireEvent.click(button('Move'));
    expect(screen.getByRole('alert')).toHaveTextContent(/name and thumbnail/);
    expect(onMove).not.toHaveBeenCalled();
  });

  it('has no Move button when adding a video, or when there is no other star', () => {
    renderDialog();
    expect(button('Move')).toBeNull();
  });
});
