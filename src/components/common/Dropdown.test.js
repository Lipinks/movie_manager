import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import Dropdown from './Dropdown';
import Modal from './Modal';

const options = ['None', 'Rosa', 'Bea', 'Rita'].map((label) => ({ value: label.toLowerCase(), label }));

const Picker = (props) => {
  const [value, setValue] = useState('none');
  return <Dropdown label="Star" value={value} options={options} onSelect={setValue} {...props} />;
};

const box = () => screen.getByRole('button', { name: /Star/ });
const press = (...keys) => keys.forEach((key) => fireEvent.keyDown(box(), { key }));

it('is picked from with the keyboard', () => {
  render(<Picker />);

  press('ArrowDown', 'ArrowDown', 'Enter');
  expect(box()).toHaveTextContent('Star Rosa');
  expect(screen.queryByRole('listbox')).toBeNull();

  press('ArrowDown', 'End');
  expect(document.getElementById(box().getAttribute('aria-activedescendant'))).toHaveTextContent('Rita');
  press('Enter');
  expect(box()).toHaveTextContent('Star Rita');
});

it('jumps to the name being typed', () => {
  render(<Picker />);
  press('ArrowDown', 'r', 'i', 'Enter');
  expect(box()).toHaveTextContent('Star Rita');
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
  expect(box()).toHaveTextContent('Star None');
  expect(onClose).not.toHaveBeenCalled();
});

it('does not open when disabled', () => {
  render(<Picker disabled />);
  fireEvent.click(box());
  expect(screen.queryByRole('listbox')).toBeNull();
});

describe('picking several', () => {
  const SeveralPicker = () => {
    const [value, setValue] = useState([]);
    const toggle = (name) => setValue(value.includes(name) ? value.filter((other) => other !== name) : [...value, name]);
    return (
      <Dropdown
        label="Stars"
        multiple
        value={value}
        options={[{ value: '', label: 'Everyone' }, ...options.slice(1)]}
        onSelect={(name) => (name ? toggle(name) : setValue([]))}
      />
    );
  };
  const option = (name) => screen.getByRole('option', { name });
  const picked = () => screen.queryAllByRole('option', { selected: true }).map((el) => el.textContent);

  it('ticks and unticks with the list staying open, and says how many are picked', () => {
    render(<SeveralPicker />);
    expect(box()).toHaveTextContent('Stars Everyone');

    fireEvent.click(box());
    expect(picked()).toEqual(['Everyone']);
    fireEvent.click(option('Bea'));
    expect(box()).toHaveTextContent('Stars Bea');
    fireEvent.click(option('Rosa'));
    expect(box()).toHaveTextContent('Stars 2 selected');
    expect(picked()).toEqual(['Rosa', 'Bea']);

    fireEvent.click(option('Bea'));
    expect(box()).toHaveTextContent('Stars Rosa');
    expect(picked()).toEqual(['Rosa']);
  });

  it('unticks them all with the first option, and closes', () => {
    render(<SeveralPicker />);
    fireEvent.click(box());
    fireEvent.click(option('Bea'));
    fireEvent.click(option('Rosa'));
    fireEvent.click(option('Everyone'));

    expect(screen.queryByRole('listbox')).toBeNull();
    expect(box()).toHaveTextContent('Stars Everyone');
  });

  it('works from the keyboard, also after using the mouse', () => {
    render(<SeveralPicker />);
    press('ArrowDown', 'ArrowDown', 'Enter', 'ArrowDown', 'Enter');
    expect(picked()).toEqual(['Rosa', 'Bea']);

    // A mouse press on an option must not take the keyboard away from the box.
    expect(fireEvent.mouseDown(option('Rita'))).toBe(false);
    fireEvent.click(option('Rita'));
    press('Escape');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(box()).toHaveTextContent('Stars 3 selected');
  });
});
