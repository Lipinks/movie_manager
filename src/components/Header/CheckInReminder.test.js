import { act, render, screen, fireEvent } from '@testing-library/react';
import * as checkinService from '../../services/checkinService';
import * as storage from '../../utils/storage';
import Feedback from '../common/feedback';
import Modal from '../common/Modal';
import CheckInButton from './CheckInButton';
import CheckInReminder, { REMIND_AFTER_MS } from './CheckInReminder';

const MINUTE = 60 * 1000;

const renderSite = (extra = null) =>
  render(
    <>
      <CheckInButton />
      {extra}
      <CheckInReminder />
      <Feedback />
    </>
  );

/** Let this much time pass with the site as it is. */
const wait = (ms) => act(() => jest.advanceTimersByTime(ms));

/** Put the site's tab in the background, or bring it back. */
const show = (visible) =>
  act(() => {
    Object.defineProperty(document, 'visibilityState', { value: visible ? 'visible' : 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });

const question = () => screen.queryByRole('alertdialog', { name: 'Check in?' });
const answer = (name) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2027-01-02T10:00:00'));
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
});

afterEach(() => {
  show(true);
  jest.useRealTimers();
  localStorage.clear();
});

it('asks after five minutes on the site without a check-in, not before', () => {
  expect(REMIND_AFTER_MS).toBe(5 * MINUTE);
  renderSite();

  wait(5 * MINUTE - 1);
  expect(question()).toBeNull();

  wait(1);
  expect(question()).toHaveTextContent('You have been using the site for 5 minutes without checking in.');
  expect(screen.getByRole('button', { name: 'Not now' })).toBeInTheDocument();
});

it('checks in from the question, as the header\'s button would', () => {
  renderSite();
  wait(5 * MINUTE);

  fireEvent.click(screen.getByRole('alertdialog').querySelector('.btn--primary'));

  expect(question()).toBeNull();
  expect(checkinService.getOpen()).toBe(new Date('2027-01-02T10:05:00').getTime());
  expect(screen.getByText(/^Checked in at /)).toBeInTheDocument();
  // The header shows the visit under way, and the check-in can be taken back.
  expect(screen.getByRole('button', { name: /^Check out/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
});

describe('after "Not now"', () => {
  it('closes, and stays quiet for the rest of the visit', () => {
    renderSite();
    wait(5 * MINUTE);

    answer('Not now');
    expect(question()).toBeNull();
    expect(checkinService.getOpen()).toBeNull();

    wait(60 * MINUTE);
    show(false);
    show(true);
    wait(60 * MINUTE);
    expect(question()).toBeNull();
  });

  it('asks again five minutes after the next check-out', () => {
    renderSite();
    wait(5 * MINUTE);
    answer('Not now');

    answer('Check in');
    wait(30 * MINUTE);
    expect(question()).toBeNull();
    answer(/^Check out/);

    wait(5 * MINUTE - 1);
    expect(question()).toBeNull();
    wait(1);
    expect(question()).not.toBeNull();
  });

  it('is what Esc and the close button mean too', () => {
    renderSite();
    wait(5 * MINUTE);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(question()).toBeNull();
    expect(checkinService.getOpen()).toBeNull();

    wait(60 * MINUTE);
    expect(question()).toBeNull();
  });
});

it('is not answered by a key or a click that was meant for the page', () => {
  renderSite();
  wait(5 * MINUTE);

  // No button has the keyboard, so Enter and Space go nowhere.
  expect(screen.getByRole('alertdialog')).toHaveFocus();
  // A click beside the pop-up leaves it open.
  fireEvent.mouseDown(document.querySelector('.modal-overlay'));

  expect(question()).not.toBeNull();
  expect(checkinService.getOpen()).toBeNull();
});

describe('while checked in', () => {
  it('does not ask', () => {
    checkinService.checkIn();
    renderSite();

    wait(60 * MINUTE);

    expect(question()).toBeNull();
  });

  it('does not ask when the check-in came within the five minutes', () => {
    renderSite();
    wait(4 * MINUTE);
    answer('Check in');

    wait(60 * MINUTE);

    expect(question()).toBeNull();
  });

  it('takes the question away when the check-in is made somewhere else', () => {
    renderSite();
    wait(5 * MINUTE);
    expect(question()).not.toBeNull();

    // Another tab, or another device through Drive.
    act(() => storage.setItem(storage.KEYS.CHECKINS, { open: Date.now(), sessions: [] }, { fromRemote: true }));

    expect(question()).toBeNull();

    // It doesn't come straight back at the check-out: the five minutes start again.
    answer(/^Check out/);
    expect(question()).toBeNull();
    wait(5 * MINUTE);
    expect(question()).not.toBeNull();
  });
});

describe('time with the site out of sight', () => {
  it('does not count', () => {
    renderSite();
    wait(3 * MINUTE);

    show(false);
    wait(60 * MINUTE);
    expect(question()).toBeNull();

    show(true);
    wait(2 * MINUTE - 1);
    expect(question()).toBeNull();
    wait(1);
    expect(question()).not.toBeNull();
  });

  it('does not count when the site was opened in the background', () => {
    show(false);
    renderSite();
    wait(60 * MINUTE);
    expect(question()).toBeNull();

    show(true);
    wait(5 * MINUTE);
    expect(question()).not.toBeNull();
  });
});

it('waits for another pop-up to close, and then asks', () => {
  // The same reminder throughout: only the other pop-up comes and goes.
  const Site = ({ editing }) => (
    <>
      {editing && <Modal title="Edit Video" onClose={() => {}} />}
      <CheckInReminder key="reminder" />
      <Feedback key="feedback" />
    </>
  );
  const { rerender } = render(<Site editing />);

  wait(20 * MINUTE);
  expect(question()).toBeNull();
  expect(screen.getByRole('dialog', { name: 'Edit Video' })).toBeInTheDocument();

  rerender(<Site editing={false} />);
  expect(question()).toBeNull();
  wait(3000);

  expect(question()).not.toBeNull();
});

it('leaves no timer behind when the site is left', () => {
  const { unmount } = renderSite();
  wait(MINUTE);

  unmount();

  expect(jest.getTimerCount()).toBe(0);
});
