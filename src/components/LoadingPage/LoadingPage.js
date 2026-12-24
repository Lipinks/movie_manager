import { useScrollLock } from '../../hooks/useScrollLock';
import './LoadingPage.css';

/** Covers the page while a Fetch or Sync from the menu is running. */
const LoadingPage = ({ message }) => {
  useScrollLock();
  return (
    <div className="loading-page">
      <div className="loading-page-box" role="status">
        <div className="spinner" />
        {message}
      </div>
    </div>
  );
};

export default LoadingPage;
