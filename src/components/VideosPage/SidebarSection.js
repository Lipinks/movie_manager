import { useEffect, useId, useState } from 'react';
import Icon from '../common/Icon';
import { NARROW_SCREEN, useMediaQuery } from '../../hooks/useMediaQuery';

/**
 * One titled block of the sidebar. On phones, where the sidebar sits above the
 * videos, it is a button that opens the block, so the videos aren't pushed
 * down the page.
 *
 * @param {string} title
 * @param {number} [count]   how many things it holds
 * @param {React.ReactNode} [action]  a small button beside the title
 * @param {*} [closeWhen]    on phones, the block closes when this changes
 */
const SidebarSection = ({ title, count, action, closeWhen, children }) => {
  const narrow = useMediaQuery(NARROW_SCREEN);
  const [open, setOpen] = useState(false);
  const panelId = useId();

  useEffect(() => setOpen(false), [closeWhen]);

  const heading = (
    <>
      {title}
      {count > 0 && <span className="sidebar-count">{count}</span>}
    </>
  );

  return (
    <section className="sidebar-section" aria-label={title}>
      {narrow ? (
        <button
          type="button"
          className={`btn sidebar-toggle ${open ? 'is-open' : ''}`.trim()}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={() => setOpen((value) => !value)}
        >
          {heading}
          <Icon name="chevron-down" size={16} />
        </button>
      ) : (
        <div className="sidebar-heading">
          <h2 className="sidebar-title">{heading}</h2>
          {action}
        </div>
      )}

      {(open || !narrow) && (
        <div className="sidebar-panel" id={panelId}>
          {children}
          {narrow && action}
        </div>
      )}
    </section>
  );
};

export default SidebarSection;
