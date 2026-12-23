import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  Coins,
  Database,
  Download,
  FileText,
  Globe,
  Lock,
  Mic,
  Moon,
  Save,
  ScanLine,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { requestSystemNotifications, systemNotificationsSupported } from '../lib/systemNotifications';
import {
  exportFullJsonBackupLocal,
  importFullJsonBackupLocal,
  resetAllLocalData,
  updateBudgetSettingsLocal,
  updateProfileFieldsLocal,
} from '../lib/localDb';
import { formatMonthArabic, sha256Hex } from '../lib/calculations';
import { LANGUAGES, tr } from '../i18n';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { PdfExportModal } from '../components/PdfExportModal';

export const SettingsPage: React.FC = () => {
  const {
    profile,
    stores,
    debts,
    externalDebts,
    transactions,
    activeMonthKey,
    theme,
    toggleTheme,
    language,
    setLanguage,
    voiceEnabled,
    setVoiceEnabled,
    scanEnabled,
    setScanEnabled,
    lockPin,
    showToast,
  } = useApp();

  // General & Financial Settings
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [monthlySalary, setMonthlySalary] = useState(String(profile?.monthlySalary ?? 0));
  const [payday, setPayday] = useState(String(profile?.payday ?? 5));
  const [savingsGoal, setSavingsGoal] = useState(String(profile?.savingsGoal ?? 0));

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName ?? '');
      setMonthlySalary(String(profile.monthlySalary ?? 0));
      setPayday(String(profile.payday ?? 5));
      setSavingsGoal(String(profile.savingsGoal ?? 0));
    }
  }, [profile?.fullName, profile?.monthlySalary, profile?.payday, profile?.savingsGoal]);

  // Security PIN
  const [newPin, setNewPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  // Backup / Export / Reset
  const [confirmReset, setConfirmReset] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    const salaryNum = Number(monthlySalary);
    const paydayNum = Number(payday);
    const savingsNum = Number(savingsGoal);

    if (!fullName.trim()) {
      showToast('يرجى إدخال الاسم الكامل.', 'warning');
      return;
    }
    if (!Number.isFinite(salaryNum) || salaryNum < 0) {
      showToast('يرجى إدخال راتب شهري صحيح.', 'warning');
      return;
    }
    if (!Number.isFinite(paydayNum) || paydayNum < 1 || paydayNum > 31) {
      showToast('يوم استلام الراتب يجب أن يكون بين 1 و 31.', 'warning');
      return;
    }
    if (!Number.isFinite(savingsNum) || savingsNum < 0) {
      showToast('يرجى إدخال هدف ادخار صحيح.', 'warning');
      return;
    }

    updateProfileFieldsLocal({
      fullName: fullName.trim(),
      monthlySalary: salaryNum,
      payday: Math.round(paydayNum),
      savingsGoal: savingsNum,
    });
    updateBudgetSettingsLocal(activeMonthKey, salaryNum, savingsNum);
    showToast('تم حفظ الإعدادات المالية والعامة بنجاح.', 'success');
  };

  const handleToggleInAppNotif = () => {
    if (!profile) return;
    updateProfileFieldsLocal({
      notificationsEnabled: !profile.notificationsEnabled,
    });
    showToast(
      !profile.notificationsEnabled
        ? 'تم تفعيل التنبيهات داخل التطبيق.'
        : 'تم إيقاف التنبيهات داخل التطبيق.',
      'info'
    );
  };

  const handleToggleBrowserNotif = async () => {
    if (!profile) return;
    if (!profile.browserNotifications) {
      if (!systemNotificationsSupported()) {
        showToast('جهازك لا يدعم إشعارات النظام.', 'warning');
        return;
      }
      const granted = await requestSystemNotifications();
      if (!granted) {
        showToast('لم يتم منح صلاحية الإشعارات. فعّلها من إعدادات الهاتف.', 'warning');
        return;
      }
    }
    updateProfileFieldsLocal({
      browserNotifications: !profile.browserNotifications,
    });
    showToast('تم تحديث إعداد إشعارات النظام.', 'success');
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(newPin)) {
      showToast('يجب أن يتكون رمز PIN من 4 إلى 6 أرقام.', 'warning');
      return;
    }
    setPinBusy(true);
    try {
      const hash = await sha256Hex(newPin);
      updateProfileFieldsLocal({ securityPinHash: hash });
      setNewPin('');
      showToast('تم تفعيل قفل الأمان PIN بنجاح.', 'success');
    } finally {
      setPinBusy(false);
    }
  };

  const handleRemovePin = () => {
    updateProfileFieldsLocal({ securityPinHash: '' });
    showToast('تم إزالة رمز القفل المحلي.', 'info');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      importFullJsonBackupLocal(text);
      showToast('تمت استعادة النسخة الاحتياطية بنجاح.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر قراءة ملف النسخة الاحتياطية.', 'error');
    }
  };

  const handleResetAllData = () => {
    resetAllLocalData();
    try {
      window.localStorage.removeItem('mizaniyati-started');
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  return (
    <div className="max-w-3xl mx-auto space-y-2.5">
      {/* PWA Install Card */}
      <PWAInstallButton variant="card" />

      {/* 0. Language & Direction Selector */}
      <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 sm:p-3 border border-slate-200/80 dark:border-slate-800/60 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
            <Globe className="w-4 h-4 text-[#0E8490]" />
            {tr('اللغة والاتجاه')}
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {tr('اختر لغة التطبيق واتجاه العرض')}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {LANGUAGES.map((l) => {
            const active = language === l.id;
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => {
                  setLanguage(l.id);
                  showToast(tr('تم تغيير اللغة إلى {0}.', l.label), 'success');
                }}
                className={`py-2.5 px-2 rounded-xl border text-xs font-display font-bold flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
                  active
                    ? 'bg-teal-active text-white border-transparent shadow-sm'
                    : 'bg-slate-50 dark:bg-[#0A1626] text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:bg-[#EBF6FA] dark:hover:bg-[#143744]'
                }`}
              >
                <span>{l.label}</span>
                <span className={`text-[10px] font-normal ${active ? 'text-white/80' : 'text-slate-400'}`}>
                  {l.dir.toUpperCase()}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. General & Financial Settings */}
      <form
        onSubmit={handleSaveGeneral}
        className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 sm:p-3 border border-slate-200/80 dark:border-slate-800/60 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-emerald-600" />
            {tr('الإعدادات العامة والمالية')}
          </h3>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-medium">
            <Calendar className="w-3.5 h-3.5" />
            {tr('الشهر النشط: {0}', formatMonthArabic(activeMonthKey))}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              {tr('اسم المستخدم')}
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              placeholder={tr('اسم المستخدم')}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              {tr('العملة المعتمدة')}
            </label>
            <div className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#0A1626]/70 border border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-600 dark:text-slate-300 flex items-center gap-2">
              <Coins className="w-4 h-4 text-amber-500" />
              {tr('دينار جزائري (DZD)')}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              {tr('الراتب الشهري (دج)')}
            </label>
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={monthlySalary}
              onChange={(e) => setMonthlySalary(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-900 dark:text-white num-tabular"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              {tr('يوم استلام الراتب (1–31)')}
            </label>
            <input
              type="number"
              min="1"
              max="31"
              inputMode="numeric"
              value={payday}
              onChange={(e) => setPayday(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-900 dark:text-white num-tabular"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              {tr('هدف الادخار الشهري (دج)')}
            </label>
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={savingsGoal}
              onChange={(e) => setSavingsGoal(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-900 dark:text-white num-tabular"
            />
          </div>
        </div>

        <button
          type="submit"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-display font-medium text-[12px] cursor-pointer transition"
        >
          <Save className="w-3.5 h-3.5" />
          {tr('حفظ الإعدادات المالية')}
        </button>
      </form>

      {/* 2. Appearance & Notifications */}
      <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 sm:p-3 border border-slate-200/80 dark:border-slate-800/60 space-y-2">
        <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white">
          {tr('المظهر والتنبيهات')}
        </h3>

        <div className="flex items-center justify-between gap-2 py-1.5">
          <div className="flex items-center gap-3 min-w-0">
            {theme === 'dark' ? (
              <Moon className="w-[18px] h-[18px] text-emerald-500 shrink-0" />
            ) : (
              <Sun className="w-[18px] h-[18px] text-amber-500 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                الوضع الليلي / النهاري
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                الحالي: {theme === 'dark' ? 'الوضع الليلي' : 'الوضع النهاري'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/70 font-display font-bold text-xs text-slate-800 dark:text-slate-100 cursor-pointer shrink-0"
          >
            تبديل
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 py-2 border-t border-slate-100 dark:border-slate-800/50">
          <div className="flex items-center gap-3 min-w-0">
            <Bell className="w-[18px] h-[18px] text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                التنبيهات داخل التطبيق
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                سقف الدين 70% / 85% / 100% / التجاوز
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleToggleInAppNotif()}
            className={`px-4 py-2 rounded-xl font-display font-bold text-xs cursor-pointer shrink-0 ${
              profile?.notificationsEnabled
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {profile?.notificationsEnabled ? 'مفعّل' : 'موقوف'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 py-2 border-t border-slate-100 dark:border-slate-800/50">
          <div className="flex items-center gap-3 min-w-0">
            <Bell className="w-[18px] h-[18px] text-sky-600 shrink-0" />
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                إشعارات النظام والمتصفح
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                تجاوز السقف، وقبل موعد السداد بـ24 ساعة وبساعات
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleToggleBrowserNotif()}
            className={`px-4 py-2 rounded-xl font-display font-bold text-xs cursor-pointer shrink-0 ${
              profile?.browserNotifications
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {profile?.browserNotifications ? 'مفعّل' : 'تفعيل'}
          </button>
        </div>
      </div>

      {/* 2b. Voice & Receipt Scan (OCR) */}
      <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 sm:p-3 border border-slate-200/80 dark:border-slate-800/60 space-y-2">
        <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white">
          {tr('الصوت والمسح الضوئي')}
        </h3>

        <div className="flex items-center justify-between gap-3 py-1.5">
          <div className="flex items-center gap-3 min-w-0">
            <Mic className="w-[18px] h-[18px] text-purple-600 dark:text-purple-400 shrink-0" />
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                {tr('تفعيل التسجيل الصوتي')}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {tr('إظهار أزرار الإدخال الصوتي باللهجة الجزائرية داخل التطبيق')}
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-pressed={voiceEnabled}
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              showToast(tr(next ? 'تم تفعيل التسجيل الصوتي.' : 'تم إيقاف التسجيل الصوتي.'), 'info');
            }}
            className={`px-4 py-2 rounded-xl font-display font-bold text-xs cursor-pointer shrink-0 transition ${
              voiceEnabled
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {tr(voiceEnabled ? 'مفعّل' : 'موقوف')}
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 py-2 border-t border-slate-100 dark:border-slate-800/50">
          <div className="flex items-center gap-3 min-w-0">
            <ScanLine className="w-[18px] h-[18px] text-sky-600 dark:text-sky-400 shrink-0" />
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                {tr('تفعيل المسح الضوئي (OCR)')}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {tr('إظهار زر مسح الفواتير واستخراج التاريخ والمبلغ')}
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-pressed={scanEnabled}
            onClick={() => {
              const next = !scanEnabled;
              setScanEnabled(next);
              showToast(tr(next ? 'تم تفعيل المسح الضوئي (OCR).' : 'تم إيقاف المسح الضوئي (OCR).'), 'info');
            }}
            className={`px-4 py-2 rounded-xl font-display font-bold text-xs cursor-pointer shrink-0 transition ${
              scanEnabled
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {tr(scanEnabled ? 'مفعّل' : 'موقوف')}
          </button>
        </div>
      </div>

      {/* 3. Security PIN */}
      <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 sm:p-3 border border-slate-200/80 dark:border-slate-800/60 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            الأمان وحماية التطبيق
          </h3>
          {profile?.securityPinHash && (
            <button
              type="button"
              onClick={lockPin}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/60 text-[#0D2B54] dark:text-slate-200 text-[11px] font-medium cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              قفل الآن
            </button>
          )}
        </div>

        <form onSubmit={handleSetPin} className="flex gap-2">
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder={
              profile?.securityPinHash
                ? 'تغيير رمز PIN (4–6 أرقام)'
                : 'تعيين رمز PIN جديد (4–6 أرقام)'
            }
            className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={pinBusy}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-display font-bold text-xs cursor-pointer shrink-0"
          >
            حفظ
          </button>
        </form>

        {profile?.securityPinHash && (
          <button
            type="button"
            onClick={() => void handleRemovePin()}
            className="text-xs text-rose-600 dark:text-rose-400 font-semibold hover:underline cursor-pointer"
          >
            إزالة رمز القفل المحلي
          </button>
        )}
      </div>

      {/* 4. Local Data Overview, Backup, PDF & Reset */}
      <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 sm:p-3 border border-slate-200/80 dark:border-slate-800/60 space-y-2.5">
        <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
          <Database className="w-3.5 h-3.5 text-sky-600" />
          {tr('النسخ الاحتياطي وإدارة البيانات المحلية')}
        </h3>

        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="rounded-lg bg-slate-50 dark:bg-[#0A1626] p-2 border border-slate-100 dark:border-slate-800/50">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tr('المحلات')}</div>
            <div className="font-display text-[13px] font-medium text-slate-900 dark:text-white num-tabular mt-0.5">
              {stores.length}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-[#0A1626] p-2 border border-slate-100 dark:border-slate-800/50">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tr('الديون')}</div>
            <div className="font-display text-[13px] font-medium text-slate-900 dark:text-white num-tabular mt-0.5">
              {debts.length}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-[#0A1626] p-2 border border-slate-100 dark:border-slate-800/50">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tr('خارجية')}</div>
            <div className="font-display text-[13px] font-medium text-slate-900 dark:text-white num-tabular mt-0.5">
              {externalDebts.length}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-[#0A1626] p-2 border border-slate-100 dark:border-slate-800/50">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tr('العمليات')}</div>
            <div className="font-display text-[13px] font-medium text-slate-900 dark:text-white num-tabular mt-0.5">
              {transactions.length}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setPdfOpen(true)}
            className="w-full py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-display font-medium text-[12px] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            {tr('تصدير تقرير مالي شامل (PDF / طباعة)')}
          </button>

          <button
            type="button"
            onClick={async () => {
              try {
                if (await exportFullJsonBackupLocal()) {
                  showToast('تم تحميل نسخة احتياطية JSON بنجاح.', 'success');
                }
              } catch (err) {
                console.error(err);
                showToast('تعذّر حفظ الملف، يرجى المحاولة مرة أخرى.', 'error');
              }
            }}
            className="w-full py-2 rounded-lg bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-700/70 text-slate-900 dark:text-white font-display font-medium text-[12px] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {tr('تصدير نسخة احتياطية كاملة (JSON)')}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 font-display font-medium text-[12px] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            {tr('استعادة نسخة احتياطية (JSON)')}
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full py-2 rounded-lg bg-red-50 dark:bg-red-950/50 hover:bg-red-100 text-red-700 dark:text-red-300 font-display font-medium text-[12px] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {tr('إعادة تعيين جميع البيانات المحلية')}
            </button>
          ) : (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 space-y-2">
              <p className="text-[12px] font-medium text-red-800 dark:text-red-200 leading-relaxed">
                هل أنت متأكد من حذف جميع المحلات والديون والمصاريف المحفوظة على هذا الجهاز؟ لا يمكن التراجع عن هذا الإجراء.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleResetAllData}
                  className="flex-1 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-display font-medium text-[12px] cursor-pointer"
                >
                  تأكيد الحذف النهائي
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="flex-1 py-2 rounded-lg bg-white dark:bg-[#0A1626] text-slate-700 dark:text-slate-200 font-display font-medium text-[12px] border border-slate-200 dark:border-slate-800 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <PdfExportModal open={pdfOpen} onClose={() => setPdfOpen(false)} defaultPreset="full" />
    </div>
  );
};
