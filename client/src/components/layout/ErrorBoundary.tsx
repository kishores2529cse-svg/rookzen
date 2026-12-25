import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred while rendering this page.',
    };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <main className="mx-auto max-w-[480px] px-4 py-16">
          <div className="rz-card p-6 text-center space-y-4">
            <h1 className="text-lg font-medium text-ink">Something went wrong</h1>
            <p className="text-sm text-ink-2 break-words">{this.state.message}</p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="rz-btn-primary inline-flex items-center gap-1.5 rounded-[8px] px-4 py-2 text-sm font-medium"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                Reload page
              </button>
              <a
                href="/"
                className="rz-btn-secondary inline-flex rounded-[8px] px-4 py-2 text-sm font-medium"
              >
                Home
              </a>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
