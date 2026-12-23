import React, { useState } from 'react';
import {
  Bell,
  Calendar,
  ChevronLeft,
  Info,
  Mail,
  Moon,
  Save,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { AvatarPicker } from '../components/AvatarPicker';
import { UserAvatar } from '../components/UserAvatar';
import { updateProfileFieldsLocal } from '../lib/localDb';
import { formatDZD } from '../lib/calculations';

export const ProfilePage: React.FC = () => {
  const { profile, theme, toggleTheme, navigate, showToast } = useApp();
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [monthlySalary, setMonthlySalary] = useState(String(profile?.monthlySalary ?? 0));
  const [payday, setPayday] = useState(String(profile?.payday ?? 5));
  const [avatarId, setAvatarId] = useState(profile?.avatarId ?? 'av1');
  const [avatarPhoto, setAvatarPhoto] = useState(profile?.avatarPhoto ?? '');
  const [saving, setSaving] = useState(false);

  // The picture is saved at once; the form below has its own button.
  const handleAvatar = (next: { avatarId: string; photo: string }) => {
    try {
      updateProfileFieldsLocal({ avatarId: next.avatarId, avatarPhoto: next.photo });
      setAvatarId(next.avatarId);
      setAvatarPhoto(next.photo);
      showToast('تم تغيير صورتك.', 'success');
    } catch {
      showToast('تعذّر حفظ الصورة.', 'error');
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      updateProfileFieldsLocal({
        fullName,
        monthlySalary: Number(monthlySalary || 0),
        payday: Number(payday || 5),
      });
      showToast('تم تحديث ملفك الشخصي بنجاح.', 'success');
    } catch {
      showToast('تعذّر حفظ التعديلات.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-2.5">
      {/* Avatar Header */}
      <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 sm:p-3 border border-slate-200/80 dark:border-slate-800 text-center">
        <UserAvatar
          avatarId={avatarId}
          photo={avatarPhoto}
          name={profile?.fullName}
          size="xl"
          className="mx-auto shadow-lg ring-4 ring-slate-100 dark:ring-slate-800"
        />
        <h2 className="font-display text-[15px] font-medium text-slate-900 dark:text-white mt-2">
          {profile?.fullName || 'مستخدم ميزانيتي'}
        </h2>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          حساب محلي محفوظ على هذا الجهاز
        </p>

        <div className="max-w-md mx-auto mt-3">
          <AvatarPicker avatarId={avatarId} photo={avatarPhoto} name={profile?.fullName} onChange={handleAvatar} />
        </div>
      </div>

      {/* Edit Form */}
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 sm:p-3 border border-slate-200/80 dark:border-slate-800/60 space-y-2.5"
      >
        <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white">
          البيانات الشخصية والمالية
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              الاسم واللقب
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              <Wallet className="w-4 h-4 text-emerald-600" />
              الراتب الشهري (DZD)
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={monthlySalary}
              onChange={(e) => setMonthlySalary(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm font-bold num-tabular text-right text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              <Calendar className="w-4 h-4 text-emerald-600" />
              يوم استلام الراتب
            </label>
            <input
              type="number"
              min="1"
              max="31"
              value={payday}
              onChange={(e) => setPayday(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm font-bold num-tabular text-right text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#0A1626] text-[12px]">
          <span className="font-medium text-slate-700 dark:text-slate-200">العملة المعتمدة</span>
          <span className="font-medium text-emerald-700 dark:text-emerald-300">🇩🇿 دينار جزائري (DZD)</span>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-display font-medium text-[13px] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <Save />
          {saving ? 'جاري الحفظ...' : `حفظ التعديلات (${formatDZD(Number(monthlySalary || 0))})`}
        </button>
      </form>

      {/* Quick Menu Links matching Mockup screen 8 */}
      <div className="bg-white dark:bg-[#0F1E33] rounded-lg border border-slate-200/80 dark:border-slate-800/60 divide-y divide-slate-100 dark:divide-slate-800/50 overflow-hidden">
        {[
          { label: 'إشعارات وتنبيهات', icon: Bell, action: () => navigate('notifications') },
          { label: 'الأمان والحماية والإعدادات', icon: ShieldCheck, action: () => navigate('settings') },
          {
            label: `المظهر (${theme === 'dark' ? 'الوضع الليلي' : 'الوضع النهاري'})`,
            icon: Moon,
            action: toggleTheme,
          },
          { label: 'من نحن', icon: Info, action: () => navigate('about') },
          { label: 'اتصل بنا', icon: Mail, action: () => navigate('contact') },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.action}
              className="w-full px-3 py-2.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/35 transition cursor-pointer text-[13px] font-display font-medium text-slate-800 dark:text-slate-100"
            >
              <span className="flex items-center gap-2">
                <Icon className="text-emerald-600" />
                {item.label}
              </span>
              <ChevronLeft className="text-slate-400" />
            </button>
          );
        })}
      </div>
    </div>
  );
};
