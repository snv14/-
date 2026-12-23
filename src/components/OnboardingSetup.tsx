import React, { useState } from 'react';
import { Bell, Check, Lock, ShieldCheck, Store, Wallet } from 'lucide-react';
import { AVATAR_OPTIONS } from '../lib/constants';
import { UserAvatar } from './UserAvatar';
import { sha256Hex } from '../lib/calculations';
import { seedDefaultStoresLocal, upsertInitialProfileLocal } from '../lib/localDb';
import { useApp } from '../contexts/AppContext';
import { requestSystemNotifications, systemNotificationsSupported } from '../lib/systemNotifications';

export const OnboardingSetup: React.FC = () => {
  const { theme, showToast } = useApp();
  const [fullName, setFullName] = useState('');
  const [salary, setSalary] = useState('');
  const [payday, setPayday] = useState('5');
  const [savingsGoal, setSavingsGoal] = useState('0');
  const [avatarId, setAvatarId] = useState('av1');
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [browserNotifications, setBrowserNotifications] = useState(false);
  const [pin, setPin] = useState('');
  const [addDefaultStores, setAddDefaultStores] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleRequestBrowserNotif = async () => {
    if (!systemNotificationsSupported()) {
      showToast('جهازك لا يدعم إشعارات النظام.', 'warning');
      return;
    }
    const granted = await requestSystemNotifications();
    setBrowserNotifications(granted);
    if (granted) {
      showToast('تم تفعيل إشعارات النظام بنجاح.', 'success');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const salaryNum = Number(salary);
    const paydayNum = Number(payday);
    const savingsNum = Number(savingsGoal || 0);

    if (!fullName.trim()) {
      setError('يرجى إدخال الاسم واللقب.');
      return;
    }
    if (!Number.isFinite(salaryNum) || salaryNum < 0) {
      setError('يرجى إدخال راتب شهري صحيح.');
      return;
    }
    if (!Number.isInteger(paydayNum) || paydayNum < 1 || paydayNum > 31) {
      setError('يوم استلام الراتب يجب أن يكون بين 1 و 31.');
      return;
    }
    if (pin && !/^\d{4,6}$/.test(pin)) {
      setError('رمز الحماية PIN يجب أن يتكون من 4 إلى 6 أرقام.');
      return;
    }

    setSaving(true);
    try {
      const securityPinHash = pin ? await sha256Hex(pin) : '';
      upsertInitialProfileLocal({
        fullName: fullName.trim(),
        avatarId,
        monthlySalary: salaryNum,
        payday: paydayNum,
        savingsGoal: savingsNum >= 0 ? savingsNum : 0,
        notificationsEnabled,
        browserNotifications,
        theme,
        securityPinHash,
        onboardingComplete: true,
      });

      if (addDefaultStores) {
        seedDefaultStoresLocal();
      }

      showToast('مرحباً بك في ميزانيتي! تم إعداد حسابك بنجاح.', 'success');
    } catch (err) {
      console.error(err);
      setError('تعذّر حفظ الإعدادات، يرجى المحاولة مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] dark:bg-[#07111F] py-8 px-4 flex items-center justify-center">
      <div className="w-full max-w-2xl bg-white dark:bg-[#0F1E33] rounded-3xl border border-slate-200 dark:border-slate-800/60 shadow-xl shadow-slate-950/5 overflow-hidden">
        <div className="bg-brand-hero p-6 sm:p-8 text-white">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
              <Wallet className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold">الإعداد الأولي لحسابك</h1>
              <p className="text-sm text-emerald-100/80">خطوة سريعة لضبط ميزانيتك بالدينار الجزائري (DZD)</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
          {error && (
            <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm">
              {error}
            </div>
          )}

          {/* Avatar Picker */}
          <div>
            <label className="block font-display font-bold text-sm text-slate-800 dark:text-slate-100 mb-3">
              اختر صورتك الشخصية (Avatar)
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {AVATAR_OPTIONS.map((av) => {
                const selected = avatarId === av.id;
                return (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setAvatarId(av.id)}
                    className={`relative aspect-square rounded-2xl transition cursor-pointer ${
                      selected
                        ? 'ring-2 ring-[#0D2B54] dark:ring-emerald-500 ring-offset-2 dark:ring-offset-[#0F1E33] scale-105 shadow-md'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                    aria-label={av.label}
                    title={av.label}
                  >
                    <UserAvatar option={av} name={fullName} size="fill" />
                    {selected && (
                      <span className="absolute -bottom-1 -left-1 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block font-display font-bold text-sm text-slate-800 dark:text-slate-100 mb-1.5">
                الاسم واللقب *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثال: أحمد محمد"
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800/70 text-slate-900 dark:text-white text-sm"
              />
            </div>

            <div>
              <label className="block font-display font-bold text-sm text-slate-800 dark:text-slate-100 mb-1.5">
                الراتب الشهري (DZD) *
              </label>
              <input
                type="number"
                required
                min="0"
                step="any"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
                placeholder="مثال: 85000"
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800/70 text-slate-900 dark:text-white text-sm num-tabular text-right"
              />
            </div>

            <div>
              <label className="block font-display font-bold text-sm text-slate-800 dark:text-slate-100 mb-1.5">
                يوم استلام الراتب (1–31) *
              </label>
              <input
                type="number"
                required
                min="1"
                max="31"
                value={payday}
                onChange={(e) => setPayday(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800/70 text-slate-900 dark:text-white text-sm num-tabular text-right"
              />
            </div>

            <div>
              <label className="block font-display font-bold text-sm text-slate-800 dark:text-slate-100 mb-1.5">
                هدف الادخار الشهري (اختياري)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={savingsGoal}
                onChange={(e) => setSavingsGoal(e.target.value)}
                placeholder="0"
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800/70 text-slate-900 dark:text-white text-sm num-tabular text-right"
              />
            </div>

            <div>
              <label className="block font-display font-bold text-sm text-slate-800 dark:text-slate-100 mb-1.5">
                العملة الأساسية
              </label>
              <div className="w-full px-4 py-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 text-sm font-semibold">
                🇩🇿 دينار جزائري (DZD)
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800/50">
            <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200/80 dark:border-slate-800/50 cursor-pointer">
              <input
                type="checkbox"
                checked={addDefaultStores}
                onChange={(e) => setAddDefaultStores(e.target.checked)}
                className="mt-1 w-4 h-4 accent-emerald-600"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-900 dark:text-white">
                  <Store className="w-4 h-4 text-emerald-600" />
                  إنشاء المحلات الافتراضية تلقائياً (10 محلات)
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  الخضر، الفواكه، الصيدلية، المواد الغذائية، الحليب، اللحوم، الملابس، الوقود، الكتب، محلات أخرى — بدون أي ديون وهمية.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200/80 dark:border-slate-800/50 cursor-pointer">
              <input
                type="checkbox"
                checked={notificationsEnabled}
                onChange={(e) => setNotificationsEnabled(e.target.checked)}
                className="mt-1 w-4 h-4 accent-emerald-600"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-900 dark:text-white">
                  <Bell className="w-4 h-4 text-emerald-600" />
                  تفعيل تنبيهات السقف (70%، 85%، 100%) وموعد الراتب
                </div>
                <button
                  type="button"
                  onClick={handleRequestBrowserNotif}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline mt-1 cursor-pointer"
                >
                  {browserNotifications ? '✓ إشعارات النظام مفعّلة' : 'تفعيل إشعارات النظام في المتصفح (اختياري)'}
                </button>
              </div>
            </label>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200/80 dark:border-slate-800/50">
              <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-900 dark:text-white mb-2">
                <Lock className="w-4 h-4 text-emerald-600" />
                رمز قفل سريع اختياري (PIN)
              </div>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="اتركه فارغاً إن لم ترغب بقفل محلي (4–6 أرقام)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0F1E33] border border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-display font-extrabold text-base shadow-lg shadow-emerald-600/20 transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-5 h-5" />
            {saving ? 'جاري حفظ إعدادات حسابك...' : 'حفظ والبدء باستخدام ميزانيتي'}
          </button>
        </form>
      </div>
    </div>
  );
};
