import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'خطای غیرمنتظره در اجرای برنامه رخ داد.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F5F1] px-6 py-16 text-[#161614]" dir="rtl">
          <div className="mx-auto max-w-xl rounded-lg border border-[#E4E1D9] bg-white p-6">
            <h1 className="text-lg font-semibold text-[#B91C1C]">خطای اجرایی سیستم</h1>
            <p className="mt-2 text-xs leading-relaxed text-[#5E5B53]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 cursor-pointer rounded-md bg-[#275770] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D4357]"
            >
              بارگذاری مجدد صفحه
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
