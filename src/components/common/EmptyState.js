import Icon from './Icon';

/**
 * What a page shows when it has nothing to list.
 *
 * @param {string} icon   an Icon name
 * @param {string} title  what is missing
 * @param {string} [hint] what to do about it
 * @param {React.ReactNode} [children]  a button, if there is one to offer
 */
const EmptyState = ({ icon, title, hint, children }) => (
  <div className="empty-state">
    <span className="empty-state-icon">
      <Icon name={icon} size={28} strokeWidth={1.6} />
    </span>
    <p className="empty-state-title">{title}</p>
    {hint && <p className="empty-state-hint">{hint}</p>}
    {children}
  </div>
);

export default EmptyState;
