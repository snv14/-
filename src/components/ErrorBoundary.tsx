import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorText: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorText: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let message = 'حدث خطأ غير متوقع في عرض الصفحة.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error?.includes('Missing or insufficient permissions')) {
        message = 'ليست لديك صلاحية للوصول إلى هذا السجل أو تعديله. يرجى التحقق من تسجيل الدخول.';
      } else if (parsed?.error) {
        message = parsed.error;
      }
    } catch {
      if (error.message && error.message.length < 200) {
        message = error.message;
      }
    }
    return { hasError: true, errorText: message };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen flex items-center justify-center bg-[#F4F7FA] dark:bg-[#07111F] p-6"
        >
          <div className="max-w-md w-full bg-white dark:bg-[#0F1E33] rounded-3xl p-8 border border-slate-200 dark:border-slate-800/60 text-center shadow-sm">
            <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-2">
              تعذّر إتمام العملية
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
              {this.state.errorText}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              إعادة تحميل التطبيق
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
