import React from 'react';
import { useLocation } from 'react-router-dom';

interface BoundaryProps {
  children: React.ReactNode;
}

interface BoundaryState {
  error: Error | null;
}

/**
 * Catches a render crash anywhere below it and shows a recovery screen
 * instead of a blank white page.
 */
class ErrorBoundaryInner extends React.Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[AppErrorBoundary] Page crashed:', error, info?.componentStack);
  }

  private handleRetry = () => this.setState({ error: null });

  private handleReload = () => window.location.reload();

  private handleHome = () => {
    window.location.assign('/');
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background: 'var(--bg, #f6f4ef)',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: 440,
            width: '100%',
            background: '#fff',
            border: '1px solid rgba(0,0,0,0.08)',
            borderRadius: 12,
            padding: '28px 28px 24px',
            boxShadow: '0 8px 30px rgba(0,0,0,0.06)',
          }}
        >
          <h1 style={{ fontSize: 18, fontWeight: 600, margin: '0 0 8px', color: '#1a1a1a' }}>
            Something went wrong
          </h1>
          <p style={{ fontSize: 13, lineHeight: 1.5, color: '#555', margin: '0 0 16px' }}>
            This page hit an error and stopped. Your saved work is kept. Try again, or reload the page.
          </p>
          <pre
            style={{
              fontSize: 11,
              background: '#f6f4ef',
              color: '#7a3b12',
              borderRadius: 8,
              padding: '8px 10px',
              margin: '0 0 18px',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              maxHeight: 96,
              overflow: 'auto',
            }}
          >
            {error.message || String(error)}
          </pre>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-share" onClick={this.handleRetry}>
              Try again
            </button>
            <button type="button" className="btn btn-sec" onClick={this.handleReload}>
              Reload page
            </button>
            <button type="button" className="btn btn-sec" onClick={this.handleHome}>
              Go to home
            </button>
          </div>
        </div>
      </div>
    );
  }
}

/** Resets the boundary whenever the route changes, so navigating away recovers. */
export const AppErrorBoundary: React.FC<BoundaryProps> = ({ children }) => {
  const location = useLocation();
  return <ErrorBoundaryInner key={location.pathname}>{children}</ErrorBoundaryInner>;
};
