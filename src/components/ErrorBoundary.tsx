import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{children: React.ReactNode}, State> {
  state: State = {hasError: false, message: ''};

  static getDerivedStateFromError(error: Error): State {
    return {hasError: true, message: error.message || 'Something went wrong.'};
  }

  componentDidCatch(error: Error) {
    console.error('Kids Playground ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-canvas dark:bg-canvas-dark p-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-surface-dark p-6">
            <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
              Playground paused for a moment
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Your local creations in IndexedDB are still safe. Tap below to reload the app.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-coral text-white text-sm font-medium hover:bg-coral-hover cursor-pointer"
            >
              Reload Playground
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
