import React from 'react';
import { AlertCircle, CheckCircle2, Info, WifiOff, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { tr } from '../i18n';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  const isOnline = useOnlineStatus();

  return (
    <>
      {!isOnline && (
        <div className="no-print fixed top-3 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500 text-white text-xs font-medium shadow-lg">
          <WifiOff className="w-4 h-4 shrink-0" />
          {tr('وضع دون اتصال — يتم حفظ بياناتك محلياً على هذا الجهاز')}
        </div>
      )}

      <div className="no-print fixed bottom-20 lg:bottom-6 end-4 start-4 sm:start-auto sm:w-96 z-50 space-y-2 pointer-events-none">
        {toasts.map((toast) => {
          const styles =
            toast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : toast.type === 'error'
              ? 'bg-red-600 text-white border-red-500'
              : toast.type === 'warning'
              ? 'bg-amber-500 text-white border-amber-400'
              : 'bg-slate-900 text-white border-slate-700';

          const Icon =
            toast.type === 'success'
              ? CheckCircle2
              : toast.type === 'error' || toast.type === 'warning'
              ? AlertCircle
              : Info;

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-2xl border shadow-xl animate-slide-up text-sm font-medium ${styles}`}
            >
              <Icon className="w-5 h-5 shrink-0 mt-0.5" />
              <span className="flex-1 leading-snug">{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="p-0.5 opacity-80 hover:opacity-100 cursor-pointer"
                aria-label={tr('إغلاق')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
};
