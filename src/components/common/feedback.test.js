import { act, render, screen, fireEvent } from '@testing-library/react';
import Feedback, { askToConfirm, notify } from './feedback';
import Modal from './Modal';

const ask = (options) =>
  act(() => askToConfirm({ title: 'Delete it?', message: 'For good.', confirmLabel: 'Delete', ...options }));

describe('askToConfirm', () => {
  it('goes ahead only from its own button, which has the focus', () => {
    const onConfirm = jest.fn();
    render(<Feedback />);

    ask({ onConfirm });
    expect(screen.getByRole('alertdialog', { name: 'Delete it?' })).toHaveTextContent('For good.');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();

    ask({ onConfirm });
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('closes with Esc before the pop-up it was asked from', () => {
    const onClose = jest.fn();
    render(
      <>
        <Modal title="Edit" onClose={onClose}>Form</Modal>
        <Feedback />
      </>
    );
    ask({ onConfirm: () => {} });

    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('notify', () => {
  it('shows a message for a few seconds, and an error for longer', () => {
    jest.useFakeTimers();
    render(<Feedback />);

    act(() => {
      notify('Uploaded.');
      notify('Failed.', 'error');
    });
    expect(screen.getByRole('status')).toHaveTextContent('Uploaded.');
    expect(screen.getByRole('alert')).toHaveTextContent('Failed.');

    act(() => jest.advanceTimersByTime(5000));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('alert')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('alert')).toBeNull();
    jest.useRealTimers();
  });
});

describe('a message with a button', () => {
  it('does what the button says, and goes away', () => {
    const onAction = jest.fn();
    render(<Feedback />);
    act(() => notify('Deleted “Night Walk”.', 'ok', { label: 'Undo', onAction }));

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

    expect(onAction).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Deleted “Night Walk”.')).toBeNull();
  });

  it('stays for longer than one without', () => {
    jest.useFakeTimers();
    try {
      render(<Feedback />);
      act(() => notify('Saved.'));
      act(() => notify('Deleted “Night Walk”.', 'ok', { label: 'Undo', onAction: () => {} }));

      act(() => jest.advanceTimersByTime(5000));
      expect(screen.queryByText('Saved.')).toBeNull();
      expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();

      act(() => jest.advanceTimersByTime(6000));
      expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
