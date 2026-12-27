import { useState, useRef, useEffect, useId } from 'react';
import Icon from './Icon';
import './Dropdown.css';

/** Menus open downwards unless there is less room than this below the box. */
const MENU_ROOM = 290;

/** Letters typed this close together search for one word: "ro" finds "Rosa". */
const TYPING_PAUSE_MS = 700;

/**
 * Pick one option from a list, or several.
 *
 * Works from the keyboard like the browser's own select: arrows, Home and End
 * move, typing jumps to a name, Enter picks and Esc closes.
 *
 * With `multiple`, each option can be ticked and unticked, and the list stays
 * open for the next one. The option whose value is '' stands for none of them.
 *
 * @param {string|string[]} value           currently selected option value; a
 *                                          list of them with `multiple`
 * @param {{value:string,label:string}[]} options
 * @param {(value:string)=>void} onSelect   the option that was clicked
 * @param {boolean} multiple
 * @param {string} [label]                  what is being picked, shown in the box
 * @param {string} placeholder              shown when no option matches `value`
 * @param {boolean} openUp                  list the options above the box, for
 *                                          one at the bottom of a pop-up
 * @param {boolean} defaultOpen             start with the options showing
 * @param {boolean} disabled
 */
const Dropdown = ({
  value,
  options,
  onSelect,
  multiple = false,
  label,
  placeholder = 'None',
  openUp = false,
  defaultOpen = false,
  disabled = false,
}) => {
  const id = useId();
  const ref = useRef(null);
  const typing = useRef({ text: '', at: 0 });
  const selected = multiple ? value : [value];
  const isSelected = (option) => (selected.length ? selected.includes(option.value) : option.value === '');
  const selectedIndex = options.findIndex(isSelected);
  const selectedLabel = selected.length > 1 ? `${selected.length} selected` : options[selectedIndex]?.label;

  const [open, setOpen] = useState(defaultOpen);
  const [above, setAbove] = useState(openUp);
  /** The option the keyboard or mouse is on; Enter picks it. */
  const [active, setActive] = useState(selectedIndex);

  const show = () => {
    const box = ref.current.getBoundingClientRect();
    const below = window.innerHeight - box.bottom;
    setAbove(openUp || (below < MENU_ROOM && box.top > below));
    setActive(selectedIndex);
    setOpen(true);
  };

  const choose = (option) => {
    if (option) onSelect(option.value);
    if (!multiple || !option?.value) setOpen(false);
  };

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (event) => {
      if (!ref.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  useEffect(() => {
    if (open) ref.current.querySelector('.dropdown-option.is-focused')?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active]);

  const midWord = () => Date.now() - typing.current.at < TYPING_PAUSE_MS;

  /** Jump to the next option starting with what was typed. */
  const findTyped = (letter) => {
    const text = (midWord() ? typing.current.text : '') + letter.toLowerCase();
    typing.current = { text, at: Date.now() };
    const start = text.length > 1 ? Math.max(active, 0) : active + 1;
    const order = [...options.keys()].map((i) => (start + i) % options.length);
    const match = order.find((i) => options[i].label.toLowerCase().startsWith(text));
    if (match !== undefined) setActive(match);
  };

  const handleKeyDown = (event) => {
    const { key } = event;
    if (!open) {
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        event.preventDefault();
        show();
      }
      return;
    }

    const last = options.length - 1;
    const moves = {
      ArrowDown: Math.min(active + 1, last),
      ArrowUp: Math.max(active - 1, 0),
      Home: 0,
      End: last,
    };
    if (key in moves) {
      event.preventDefault();
      setActive(moves[key]);
    } else if (key === 'Enter' || (key === ' ' && !midWord())) {
      event.preventDefault();
      choose(options[active]);
    } else if (key === 'Escape') {
      event.stopPropagation(); // closes the list, not the pop-up it is in
      setOpen(false);
    } else if (key === 'Tab') {
      setOpen(false);
    } else if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      findTyped(key);
    }
  };

  return (
    <div className={`dropdown ${open ? 'is-open' : ''}`.trim()} ref={ref} onKeyDown={handleKeyDown}>
      <button
        type="button"
        className="dropdown-trigger"
        onClick={() => (open ? setOpen(false) : show())}
        disabled={disabled}
        autoFocus={defaultOpen}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
      >
        {label && <span className="dropdown-label">{label} </span>}
        <span className={selectedLabel ? 'dropdown-selected' : 'dropdown-placeholder'}>
          {selectedLabel || placeholder}
        </span>
        <Icon name="chevron-down" size={16} className="dropdown-arrow" />
      </button>

      {open && (
        <div
          className={`dropdown-menu ${above ? 'open-up' : ''}`.trim()}
          id={`${id}-menu`}
          role="listbox"
          aria-multiselectable={multiple || undefined}
        >
          {options.map((option, index) => (
            <div
              key={option.value}
              id={`${id}-${index}`}
              role="option"
              aria-selected={isSelected(option)}
              className={`dropdown-option ${isSelected(option) ? 'active' : ''} ${index === active ? 'is-focused' : ''}`}
              onMouseMove={() => index !== active && setActive(index)}
              // While the list stays open, so does the keyboard on it: Esc closes it.
              onMouseDown={(event) => multiple && event.preventDefault()}
              onClick={() => choose(option)}
            >
              {multiple && option.value && (
                <span className="dropdown-tick"><Icon name="check" size={12} strokeWidth={3.5} /></span>
              )}
              {option.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Dropdown;
