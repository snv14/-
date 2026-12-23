import React, { useState } from 'react';
import { CheckCircle2, Mail, Send } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { submitContactMessageLocal } from '../lib/localDb';

export const ContactPage: React.FC = () => {
  const { contactMessages, showToast } = useApp();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      showToast('يرجى تعبئة الموضوع ونص الرسالة.', 'warning');
      return;
    }
    setSending(true);
    try {
      submitContactMessageLocal(subject, message);
      showToast('تم حفظ رسالتك محلياً بنجاح. شكراً لتواصلك!', 'success');
      setSubject('');
      setMessage('');
    } catch {
      showToast('تعذّر حفظ الرسالة حالياً.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-2.5">
      <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 sm:p-3 border border-slate-200/80 dark:border-slate-800/60">
        <div className="flex items-center gap-2 mb-3">
          <Mail className="text-emerald-600 shrink-0" />
          <div>
            <h2 className="font-display text-[14px] font-medium text-slate-900 dark:text-white">
              اتصل بنا
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              أرسل ملاحظاتك أو اقتراحاتك لتطوير تطبيق ميزانيتي
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5">
          <div>
            <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              الموضوع *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="مثال: اقتراح ميزة جديدة أو استفسار"
              className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              نص الرسالة *
            </label>
            <textarea
              required
              rows={5}
              maxLength={1500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="اكتب رسالتك هنا..."
              className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={sending}
            className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-display font-medium text-[13px] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Send />
            {sending ? 'جاري الإرسال...' : 'إرسال الرسالة'}
          </button>
        </form>
      </div>

      {contactMessages.length > 0 && (
        <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 sm:p-3 border border-slate-200/80 dark:border-slate-800/60">
          <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white mb-2">
            رسائلك المحفوظة ({contactMessages.length})
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/50">
            {contactMessages.map((m) => (
              <div key={m.id} className="py-3 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-1 shrink-0" />
                <div>
                  <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                    {m.subject}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{m.message}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
