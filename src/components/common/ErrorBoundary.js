import React from 'react';

/**
 * Catches render-time crashes so a single bad record (or a failed
 * localStorage write) shows a recoverable message instead of a blank page.
 *
 * @param {string} [resetKey]  when this changes (another page was opened, say)
 *                             the message goes away and the children get a new try
 */
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary] Unhandled render error:', error, errorInfo);
  }

  componentDidUpdate(previous) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    // The page's own code didn't arrive (offline, or the site was updated since
    // this tab was opened). Only loading the site again can fetch it.
    const missingCode = error.name === 'ChunkLoadError';

    return (
      <div className="page">
        <div className="empty-state" role="alert">
          <h2 className="empty-state-title">
            {missingCode ? "This page couldn't be loaded" : 'Something went wrong'}
          </h2>
          <p className="empty-state-hint">
            {missingCode
              ? 'Check your connection, then try again.'
              : error.message || 'An unexpected error occurred while rendering this page.'}
          </p>
          <button
            type="button"
            className="btn"
            onClick={() => (missingCode ? window.location.reload() : this.setState({ error: null }))}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
