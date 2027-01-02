import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import Dropdown from './Dropdown';
import Modal from './Modal';

const options = ['None', 'Rosa', 'Bea', 'Rita'].map((label) => ({ value: label.toLowerCase(), label }));

const Picker = (props) => {
  const [value, setValue] = useState('none');
  return <Dropdown label="Actor" value={value} options={options} onSelect={setValue} {...props} />;
};

const box = () => screen.getByRole('button', { name: /Actor/ });
const press = (...keys) => keys.forEach((key) => fireEvent.keyDown(box(), { key }));

it('is picked from with the keyboard', () => {
  render(<Picker />);

  press('ArrowDown', 'ArrowDown', 'Enter');
  expect(box()).toHaveTextContent('Actor Rosa');
  expect(screen.queryByRole('listbox')).toBeNull();

  press('ArrowDown', 'End');
  expect(document.getElementById(box().getAttribute('aria-activedescendant'))).toHaveTextContent('Rita');
  press('Enter');
  expect(box()).toHaveTextContent('Actor Rita');
});

it('jumps to the name being typed', () => {
  render(<Picker />);
  press('ArrowDown', 'r', 'i', 'Enter');
  expect(box()).toHaveTextContent('Actor Rita');
});

it('closes with Esc without picking, and without closing the pop-up it is in', () => {
  const onClose = jest.fn();
  render(
    <Modal title="Edit" onClose={onClose}>
      <Picker />
    </Modal>
  );

  press('ArrowDown', 'ArrowDown', 'Escape');
  expect(screen.queryByRole('listbox')).toBeNull();
  expect(box()).toHaveTextContent('Actor None');
  expect(onClose).not.toHaveBeenCalled();
});

it('does not open when disabled', () => {
  render(<Picker disabled />);
  fireEvent.click(box());
  expect(screen.queryByRole('listbox')).toBeNull();
});
