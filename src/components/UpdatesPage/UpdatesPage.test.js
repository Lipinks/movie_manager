import { render, screen, fireEvent, within } from '@testing-library/react';
import * as storage from '../../utils/storage';
import Feedback from '../common/feedback';
import UpdatesPage from './UpdatesPage';

const sites = (count) =>
  Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `Site ${i + 1}`, url: `https://s${i + 1}.test/`, isVPN: i === 0 }));

const renderPage = (count) => {
  storage.setItem(storage.KEYS.UPDATES, sites(count));
  render(
    <>
      <UpdatesPage />
      <Feedback />
    </>
  );
};
const click = (name) => fireEvent.click(screen.getByRole('button', { name }));

let open;
beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  open = jest.spyOn(window, 'open').mockImplementation(() => null);
});

it('makes each card a link to its site', () => {
  renderPage(2);
  const link = screen.getByRole('link', { name: 'Site 1' });
  expect(link).toHaveAttribute('href', 'https://s1.test/');
  expect(link).toHaveAttribute('target', '_blank');
  expect(link.closest('.site-card')).toHaveTextContent('VPN Required');
});

it('adds a site, or says what is missing', () => {
  renderPage(0);
  click('Add Website');
  expect(screen.getByRole('alert')).toHaveTextContent('Enter a name for the website.');

  fireEvent.change(screen.getByRole('textbox', { name: 'Website name' }), { target: { value: 'News' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Website link' }), { target: { value: 'news.test' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'VPN Required' }));
  click('Add Website');

  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByRole('link', { name: 'News' })).toBeInTheDocument();
  expect(storage.getItem(storage.KEYS.UPDATES)).toEqual([
    expect.objectContaining({ name: 'News', url: 'https://news.test/', isVPN: true }),
  ]);
});

it('removes a site after asking', () => {
  renderPage(2);
  click('Remove Site 2');
  expect(storage.getItem(storage.KEYS.UPDATES)).toHaveLength(2);
  click('Remove');
  expect(storage.getItem(storage.KEYS.UPDATES).map((site) => site.name)).toEqual(['Site 1']);
});

it('opens a few links at once, each in its own named tab when asked', () => {
  renderPage(2);
  click('Open All Links');
  expect(open.mock.calls.map(([url, target]) => [url, target])).toEqual([
    ['https://s1.test/', '_blank'],
    ['https://s2.test/', '_blank'],
  ]);

  open.mockClear();
  click('Open All Links in New Tabs');
  expect(open.mock.calls.map(([, target]) => target)).toEqual(['updates-1', 'updates-2']);
});

it('asks first when there are many', () => {
  renderPage(6);
  click('Open All Links');
  expect(open).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Open all' }));
  expect(open).toHaveBeenCalledTimes(6);
});

it('puts a removed site back where it was with Undo', () => {
  renderPage(3);
  click('Remove Site 2');
  click('Remove');
  expect(screen.getByRole('status')).toHaveTextContent('Removed Site 2.');

  click('Undo');

  expect(storage.getItem(storage.KEYS.UPDATES).map((site) => site.name)).toEqual(['Site 1', 'Site 2', 'Site 3']);
  expect(screen.getByRole('link', { name: 'Site 2' })).toBeInTheDocument();
});

it('adds a site from a copied link, with the paste button of the field', async () => {
  Object.defineProperty(navigator, 'clipboard', {
    value: { readText: jest.fn().mockResolvedValue(' news.test/latest ') },
    configurable: true,
  });
  renderPage(0);
  fireEvent.change(screen.getByRole('textbox', { name: 'Website name' }), { target: { value: 'News' } });

  click('Paste the website link');
  expect(await screen.findByDisplayValue('news.test/latest')).toBe(screen.getByRole('textbox', { name: 'Website link' }));
  click('Add Website');

  expect(storage.getItem(storage.KEYS.UPDATES)).toEqual([
    expect.objectContaining({ name: 'News', url: 'https://news.test/latest' }),
  ]);
  delete navigator.clipboard;
});
