import { useState } from 'react';
import { act, render, screen, fireEvent } from '@testing-library/react';
import PasteInput from './PasteInput';

/** What the clipboard holds, or an error it gives instead. */
const clipboardHolds = (text) =>
  Object.defineProperty(navigator, 'clipboard', {
    value: { readText: text instanceof Error ? jest.fn().mockRejectedValue(text) : jest.fn().mockResolvedValue(text) },
    configurable: true,
  });

/** A field as the pop-ups have them: one onChange for every field of the form, told apart by name. */
const Form = ({ onChange = () => {}, disabled = false }) => {
  const [form, setForm] = useState({ title: 'Old name' });
  return (
    <label>
      <span>Name</span>
      <PasteInput
        what="the name"
        type="text"
        name="title"
        disabled={disabled}
        value={form.title}
        onChange={(event) => {
          onChange(event.target.name, event.target.value);
          setForm({ ...form, [event.target.name]: event.target.value });
        }}
      />
    </label>
  );
};

const field = () => screen.getByLabelText('Name');
const paste = () => fireEvent.click(screen.getByRole('button', { name: 'Paste the name' }));

afterEach(() => {
  delete navigator.clipboard;
});

it("puts what was copied in place of what the field holds, through the field's own onChange", async () => {
  clipboardHolds('  Night Walk\n');
  const onChange = jest.fn();
  render(<Form onChange={onChange} />);

  paste();

  expect(await screen.findByRole('button', { name: 'Pasted' })).toBeInTheDocument();
  expect(field()).toHaveValue('Night Walk');
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith('title', 'Night Walk');
  // Ready to go on typing.
  expect(field()).toHaveFocus();
});

it('leaves the field as it is when nothing is copied', async () => {
  clipboardHolds('  \n');
  const onChange = jest.fn();
  render(<Form onChange={onChange} />);

  paste();

  expect(await screen.findByRole('button', { name: 'Nothing is copied' })).toBeInTheDocument();
  expect(field()).toHaveValue('Old name');
  expect(onChange).not.toHaveBeenCalled();
});

it('says so when the browser keeps the clipboard from the site', async () => {
  clipboardHolds(new Error('Read permission denied.'));
  render(<Form />);

  paste();

  expect(await screen.findByRole('button', { name: /^Couldn't paste/ })).toBeInTheDocument();
  expect(field()).toHaveValue('Old name');
});

it('says so too where there is no clipboard to read', async () => {
  render(<Form />);

  paste();

  expect(await screen.findByRole('button', { name: /^Couldn't paste/ })).toBeInTheDocument();
});

it('shows the paste icon again after a moment', async () => {
  jest.useFakeTimers();
  try {
    clipboardHolds('Night Walk');
    render(<Form />);

    paste();
    await act(async () => {});
    expect(screen.getByRole('button', { name: 'Pasted' })).toBeInTheDocument();

    act(() => jest.advanceTimersByTime(1500));
    expect(screen.getByRole('button', { name: 'Paste the name' })).toBeInTheDocument();
  } finally {
    jest.useRealTimers();
  }
});

it('stays out of the Tab order, so the fields of a form are one Tab apart', () => {
  render(<Form />);
  expect(screen.getByRole('button', { name: 'Paste the name' })).toHaveAttribute('tabindex', '-1');
});

it('has no button on a field that is switched off', () => {
  render(<Form disabled />);
  expect(screen.queryByRole('button')).toBeNull();
});
