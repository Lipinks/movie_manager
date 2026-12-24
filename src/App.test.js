import { render, screen, fireEvent, within } from '@testing-library/react';
import App from './App';
import * as autoSyncService from './services/autoSyncService';
import * as storage from './utils/storage';

beforeEach(() => {
  Object.values(storage.KEYS).forEach((key) => storage.removeItem(key));
  storage.setRaw(storage.KEYS.ACCESS_TOKEN, 'a token'); // signed in
  jest.spyOn(autoSyncService, 'start').mockImplementation(() => {});
});

it('does not bring a deleted category back when a star that had it is saved', async () => {
  storage.setItem(storage.KEYS.STARS, [{ Name: 'Amara', Image_Link: 'a.jpg', Tags: ['Dancer', 'Singer'] }]);
  window.location.hash = '#/category';
  render(<App />);

  fireEvent.click(await screen.findByRole('button', { name: 'Edit category Dancer' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete Category' }));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

  window.location.hash = '#/star/amara';
  fireEvent.click(await screen.findByRole('button', { name: /Edit Star/ }));
  fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));

  expect(storage.getItem(storage.KEYS.STARS)).toEqual([expect.objectContaining({ Name: 'Amara', Tags: ['Singer'] })]);
});
