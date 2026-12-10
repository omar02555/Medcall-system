import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  public static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }

  public componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: null });
    }
  }

  public componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('MEDCALL UI ErrorBoundary caught error:', error, info);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="mx-auto my-10 max-w-lg rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm"
        >
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            حدث خطأ غير متوقع أثناء عرض هذه الشاشة
          </h2>
          {this.state.errorMessage && (
            <p
              dir="ltr"
              className="mt-2 rounded-lg bg-slate-50 px-3 py-2 font-mono text-xs text-slate-600"
            >
              {this.state.errorMessage}
            </p>
          )}
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: null });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#217FB3] px-4 py-2 text-xs font-bold text-white hover:bg-[#075B87]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              إعادة تحميل الصفحة
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
