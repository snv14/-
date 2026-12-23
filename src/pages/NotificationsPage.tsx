import React from 'react';
import { AlertTriangle, Bell, Calendar, CheckCheck, RefreshCw, Trash2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { deleteNotificationLocal, markAllNotificationsReadLocal, markNotificationReadLocal } from '../lib/localDb';

export const NotificationsPage: React.FC = () => {
  const { notifications, unreadCount, navigate, showToast } = useApp();

  const handleMarkAll = () => {
    markAllNotificationsReadLocal();
    showToast('تم تحديد جميع التنبيهات كمقروءة.', 'success');
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-[14px] sm:text-[16px] font-medium text-slate-900 dark:text-white">
            التنبيهات والرسائل ({unreadCount} غير مقروءة)
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            تنبيهات السقف (70%، 85%، 100%، التجاوز)، الديون المتأخرة، ويوم استلام الراتب
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAll}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-display font-medium text-[12px] cursor-pointer"
          >
            <CheckCheck />
            تحديد الكل كمقروء
          </button>
        )}
      </div>

      <div className="bg-white dark:bg-[#0F1E33] rounded-lg border border-slate-200/80 dark:border-slate-800/60 overflow-hidden">
        {notifications.length > 0 ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/50">
            {notifications.map((n) => {
              const isDanger = n.type === 'cap_exceeded' || n.type === 'cap_100' || n.type === 'overdue';
              const isWarn = n.type === 'cap_85' || n.type === 'cap_70' || n.type === 'due_soon';
              const Icon =
                n.type === 'payday'
                  ? Calendar
                  : n.type === 'rollover'
                  ? RefreshCw
                  : isDanger || isWarn
                  ? AlertTriangle
                  : Bell;

              return (
                <div
                  key={n.id}
                  className={`p-2 flex items-start justify-between gap-2 transition ${
                    n.read ? 'opacity-70' : 'bg-emerald-50/40 dark:bg-emerald-950/20'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!n.read) markNotificationReadLocal(n.id);
                      if (n.storeId) navigate('store-detail', n.storeId);
                    }}
                    className="flex items-start gap-3 text-right flex-1 cursor-pointer"
                  >
                    <Icon
                      className={`mt-1 shrink-0 ${
                        isDanger
                          ? 'text-red-600'
                          : isWarn
                          ? 'text-amber-600'
                          : n.type === 'payday'
                          ? 'text-emerald-600'
                          : 'text-sky-600'
                      }`}
                    />
                    <div>
                      <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                        {n.title}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                        {n.message}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteNotificationLocal(n.id)}
                    className="p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                    aria-label="حذف التنبيه"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-6 text-center">
            <Bell className="text-slate-300 dark:text-[#0D2B54] mx-auto mb-2" />
            <p className="font-display font-medium text-[13px] text-slate-700 dark:text-slate-200">
              لا توجد تنبيهات حالياً
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              ستظهر هنا إشعارات تجاوز السقف، مواعيد السداد، ويوم استلام الراتب تلقائياً.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
