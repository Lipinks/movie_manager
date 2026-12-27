/**
 * The row at the top of every page.
 *
 * @param {string} title
 * @param {'h1'|'h2'} [as]  h2 when the page's name is somewhere else
 * @param {number} [count]  how many things the page is showing
 * @param {React.ReactNode} [children]  beside the title: the filters in use
 * @param {React.ReactNode} [actions]   the page's buttons, at the far end
 */
const PageHeader = ({ title, as: Heading = 'h1', count, children, actions }) => (
  <div className="page-header">
    <Heading className="page-title">{title}</Heading>
    {count !== undefined && <span className="page-count">{count.toLocaleString()}</span>}
    {children && <div className="page-header-filters">{children}</div>}
    {actions && <div className="page-header-actions">{actions}</div>}
  </div>
);

export default PageHeader;
