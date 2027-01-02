import { act, render, screen, fireEvent } from '@testing-library/react';
import * as checkinService from '../../services/checkinService';
import { formatClock, formatDay } from '../../utils/dateUtils';
import * as storage from '../../utils/storage';
import Feedback from '../common/feedback';
import Modal from '../common/Modal';
import CheckInButton from './CheckInButton';
import CheckOutReminder from './CheckOutReminder';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const at = (clock) => new Date(`2027-01-02T${clock}`).getTime();

const Site = ({ editing = false }) => (
  <>
    <CheckInButton />
    {editing && <Modal title="Edit Video" onClose={() => {}} />}
    <CheckOutReminder key="reminder" />
    <Feedback key="feedback" />
  </>
);

/** Open the site. @returns a function that closes it */
const open = () => render(<Site />).unmount;

/** Time passes with the site running: it notes so every minute. */
const run = (ms) => act(() => jest.advanceTimersByTime(ms));

/** Time passes with nothing running: the site is closed, or the computer asleep. */
const sleep = (ms) => jest.setSystemTime(Date.now() + ms);

/** Put the site's tab in the background, or bring it back. */
const show = (visible) =>
  act(() => {
    Object.defineProperty(document, 'visibilityState', { value: visible ? 'visible' : 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });

const question = () => screen.queryByRole('alertdialog', { name: 'Still checked in?' });
const answer = (name) => fireEvent.click(screen.getByRole('button', { name }));
const visits = () => checkinService.getSessions().map(({ start, end }) => [start, end]);

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(at('20:00:00'));
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  checkinService.checkIn();
});

afterEach(() => {
  show(true);
  jest.useRealTimers();
  localStorage.clear();
});

it('says nothing while the site is running, however long the visit', () => {
  open();
  run(6 * HOUR);

  expect(question()).toBeNull();
  expect(checkinService.getOpen()).toBe(at('20:00:00'));
});

it('says nothing when the site was closed for less than half an hour', () => {
  const close = open();
  run(10 * MINUTE);
  close();
  sleep(30 * MINUTE - 1);

  open();

  expect(question()).toBeNull();
});

describe('back after half an hour or more with the visit still under way', () => {
  /** In from 20:00, the site closed at 21:42, opened again at 23:30. */
  const comeBack = () => {
    const close = open();
    run(102 * MINUTE);
    close();
    sleep(108 * MINUTE);
    open();
  };

  it('asks, saying when the visit began and when the site was last open', () => {
    comeBack();

    expect(question()).toHaveTextContent(
      `You checked in at ${formatClock(at('20:00'))}, and the site was last open at ${formatClock(at('21:42'))}.`
    );
    expect(screen.getByRole('button', { name: 'Keep going' })).toBeInTheDocument();
    // Nothing is ended before the answer.
    expect(checkinService.getOpen()).toBe(at('20:00:00'));
    expect(visits()).toEqual([]);
  });

  it('ends the visit at the time the site was last open', () => {
    comeBack();

    answer(`Check out at ${formatClock(at('21:42'))}`);

    expect(question()).toBeNull();
    expect(checkinService.getOpen()).toBeNull();
    expect(visits()).toEqual([[at('20:00:00'), at('21:42:00')]]);
    expect(screen.getByText('Checked out after 1 h 42 min.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check in' })).toBeInTheDocument();
  });

  it('goes on with the visit when that check-out is taken back, without asking again', () => {
    comeBack();
    answer(`Check out at ${formatClock(at('21:42'))}`);

    answer('Undo');
    run(5 * MINUTE);

    expect(checkinService.getOpen()).toBe(at('20:00:00'));
    expect(visits()).toEqual([]);
    expect(question()).toBeNull();
  });

  it('leaves the visit as it is on "Keep going", and does not ask again', () => {
    comeBack();

    answer('Keep going');
    run(2 * HOUR);

    expect(question()).toBeNull();
    expect(checkinService.getOpen()).toBe(at('20:00:00'));
    expect(visits()).toEqual([]);
  });

  it('takes Esc for "Keep going"', () => {
    comeBack();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(question()).toBeNull();
    expect(checkinService.getOpen()).toBe(at('20:00:00'));
  });

  it('asks again after another long while away', () => {
    comeBack();
    answer('Keep going');
    run(20 * MINUTE);
    sleep(45 * MINUTE);
    run(MINUTE);

    expect(question()).toHaveTextContent(`the site was last open at ${formatClock(at('23:50'))}`);
  });

  it('is not answered by a key or a click that was meant for the page', () => {
    comeBack();

    expect(screen.getByRole('alertdialog')).toHaveFocus();
    fireEvent.mouseDown(document.querySelector('.modal-overlay'));

    expect(question()).not.toBeNull();
    expect(checkinService.getOpen()).toBe(at('20:00:00'));
  });
});

it('keeps the time it asks about until it is answered, also when the site is closed again', () => {
  const close = open();
  run(102 * MINUTE);
  close();
  sleep(108 * MINUTE);
  const closeAgain = open();
  expect(question()).not.toBeNull();

  // Ten minutes with the question unanswered, then the site is closed and opened once more.
  run(10 * MINUTE);
  closeAgain();
  sleep(MINUTE);
  open();

  expect(question()).toHaveTextContent(`the site was last open at ${formatClock(at('21:42'))}`);
});

it('names the day when that was not today', () => {
  const close = open();
  run(102 * MINUTE);
  close();
  sleep(13 * HOUR);

  open();

  const [began, stopped] = [at('20:00'), at('21:42')];
  expect(question()).toHaveTextContent(
    `You checked in at ${formatClock(began)} on ${formatDay(began)}, and the site was last open at ${formatClock(stopped)} on ${formatDay(stopped)}.`
  );
  expect(screen.getByRole('button', { name: `Check out at ${formatClock(stopped)}` })).toBeInTheDocument();
});

describe('what counts as away', () => {
  it('a computer that slept with the site open', () => {
    open();
    run(102 * MINUTE);

    // No timer runs while it sleeps; the next one comes on waking.
    sleep(8 * HOUR);
    run(MINUTE);

    expect(question()).toHaveTextContent(`the site was last open at ${formatClock(at('21:42'))}`);
  });

  it('not a tab in the background that is still running: a video may be playing in another', () => {
    open();
    show(false);

    run(4 * HOUR);
    show(true);

    expect(question()).toBeNull();
  });

  it('a tab the browser put to sleep in the background, found on coming back to it', () => {
    open();
    run(10 * MINUTE);
    show(false);

    sleep(2 * HOUR);
    show(true);

    expect(question()).toHaveTextContent(`the site was last open at ${formatClock(at('20:10'))}`);
  });

  it('from the very moment the site was left, not the last full minute', () => {
    const close = open();
    run(10 * MINUTE + 30 * 1000);
    show(false);
    close();
    sleep(40 * MINUTE);
    show(true);

    open();
    answer(/^Check out at/);

    expect(visits()).toEqual([[at('20:00:00'), at('20:10:30')]]);
  });
});

describe('a visit this browser knows too little about', () => {
  it('is left alone when it was checked in to somewhere else while the site was closed here', () => {
    // This browser last ran the site during an earlier visit, long over.
    storage.setRaw(storage.KEYS.CHECKIN_SEEN, String(at('12:00:00')));

    open();

    expect(question()).toBeNull();
    expect(checkinService.getOpen()).toBe(at('20:00:00'));
  });

  it('is followed from now on', () => {
    storage.setRaw(storage.KEYS.CHECKIN_SEEN, String(at('12:00:00')));
    const close = open();
    run(15 * MINUTE);
    close();
    sleep(HOUR);

    open();

    expect(question()).toHaveTextContent(`the site was last open at ${formatClock(at('20:15'))}`);
  });
});

it('says nothing when there is no visit under way', () => {
  checkinService.checkOut();
  const close = open();
  run(10 * MINUTE);
  close();
  sleep(5 * HOUR);

  open();
  run(HOUR);

  expect(question()).toBeNull();
});

it('waits for another pop-up to close, and then asks', () => {
  const close = open();
  run(102 * MINUTE);
  close();
  sleep(108 * MINUTE);

  const { rerender } = render(<Site editing />);
  run(10 * MINUTE);
  expect(question()).toBeNull();

  rerender(<Site />);
  run(MINUTE);

  expect(question()).toHaveTextContent(`the site was last open at ${formatClock(at('21:42'))}`);
});

it('takes the question away when the visit is checked out of somewhere else', () => {
  const close = open();
  run(102 * MINUTE);
  close();
  sleep(108 * MINUTE);
  open();
  expect(question()).not.toBeNull();

  act(() =>
    storage.setItem(
      storage.KEYS.CHECKINS,
      { open: null, sessions: [{ id: 1, start: at('20:00:00'), end: at('22:00:00') }] },
      { fromRemote: true }
    )
  );

  expect(question()).toBeNull();
  expect(visits()).toEqual([[at('20:00:00'), at('22:00:00')]]);
});

it('leaves no timer behind when the site is left', () => {
  const close = open();
  run(MINUTE);

  close();

  expect(jest.getTimerCount()).toBe(0);
});
