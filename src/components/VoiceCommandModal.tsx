import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Loader2, Mic, RotateCcw, Square, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { formatDZD, getTodayDateKey, makeSafeId } from '../lib/calculations';
import { CATEGORY_MAP, STORE_CATEGORIES } from '../lib/constants';
import {
  createDailyPurchaseLocal,
  createExternalDebtLocal,
  createMonthlyDebtLocal,
  createOtherIncomeLocal,
  createStoreLocal,
  recordCashExpenseLocal,
  recordDebtPaymentLocal,
  recordExternalDebtPaymentLocal,
  recordMonthlyDebtPaymentLocal,
  recordNewDebtLocal,
} from '../lib/localDb';
import { parseVoiceCommand, type VoiceAction } from '../lib/voice/voiceCommand';
import type { AppPage, StoreCategory } from '../types/finance';

const ACTIONS: Array<{ id: VoiceAction; label: string }> = [
  { id: 'store_debt', label: 'دين محل' },
  { id: 'payment', label: 'سداد دين' },
  { id: 'store_new', label: 'فتح محل' },
  { id: 'purchase', label: 'مشتريات' },
  { id: 'expense', label: 'مصروف' },
  { id: 'monthly_debt', label: 'دين شهري' },
  { id: 'external_debt', label: 'دين خارجي' },
  { id: 'income', label: 'مدخول' },
];

const EXAMPLES = [
  'سدد دين إلى أحمد 5000 دينار',
  'دين جديد عند محل الخضر 1500',
  'افتح محل الجزار سقف 15000',
  'شريت بـ 800 دينار البارح',
  'دين شهري الأنترنت 3000',
  'افتح التقارير',
];

const PAGE_ACTION: Partial<Record<AppPage, VoiceAction>> = {
  stores: 'store_new',
  'daily-log': 'purchase',
  payments: 'payment',
  'monthly-debts': 'monthly_debt',
  'external-debts': 'external_debt',
};

// Inline: the app's global icon rule would shrink it.
const BIG_ICON = { width: 52, height: 52 };

const FIELD =
  'w-full px-3.5 py-3 rounded-xl bg-white dark:bg-[#0A1626] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white';
const LABEL = 'block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1.5';

interface Draft {
  transcript: string;
  action: VoiceAction;
  amount: string;
  date: string;
  name: string;
  targetKey: string;
  category: StoreCategory;
  mutationId: string;
}

/** Covers the whole screen, side rail included, so nothing gets in the way while speaking. */
export const VoiceCommandModal: React.FC = () => {
  const { voiceOpen } = useApp();
  return voiceOpen ? <VoiceCommandScreen /> : null;
};

const VoiceCommandScreen: React.FC = () => {
  const {
    profile,
    stores,
    debts,
    monthlyDebts,
    externalDebts,
    currentPage,
    selectedStoreId,
    navigate,
    closeVoice,
    showToast,
  } = useApp();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');

  const activeStores = useMemo(() => stores.filter((s) => !s.isArchived), [stores]);
  const storeTargets = useMemo(
    () => activeStores.map((s) => ({ key: `store:${s.id}`, name: s.name })),
    [activeStores]
  );

  /** Every debt that can still be paid; a store counts once for all its open cards. */
  const payables = useMemo(() => {
    const byStore = activeStores.map((s) => ({
      key: `store:${s.id}`,
      name: s.name,
      group: 'المحلات',
      remaining: debts
        .filter((d) => d.storeId === s.id && d.status !== 'paid')
        .reduce((sum, d) => sum + d.remainingAmount, 0),
    }));
    const monthly = monthlyDebts.map((d) => ({
      key: `monthly:${d.id}`,
      name: d.name,
      group: 'ديون الشهر',
      remaining: d.remainingAmount,
    }));
    const external = externalDebts.map((d) => ({
      key: `external:${d.id}`,
      name: d.personName,
      group: 'الديون الخارجية',
      remaining: d.remainingAmount,
    }));
    return [...byStore, ...monthly, ...external].filter((x) => x.remaining > 0);
  }, [activeStores, debts, monthlyDebts, externalDebts]);

  const understand = (text: string) => {
    const transcript = text.trim();
    if (!transcript) return;
    setError('');
    const command = parseVoiceCommand(transcript, {
      stores: storeTargets,
      payables,
      todayKey: getTodayDateKey(),
      fallback: PAGE_ACTION[currentPage] ?? 'store_debt',
    });
    if (command.openPage) {
      closeVoice();
      navigate(command.openPage);
      return;
    }
    if (command.openStoreKey) {
      closeVoice();
      navigate('store-detail', command.openStoreKey.replace('store:', ''));
      return;
    }
    // Inside a store's page, an unnamed store means this one.
    const here = currentPage === 'store-detail' && selectedStoreId ? `store:${selectedStoreId}` : '';
    const targetKey =
      command.targetKey ||
      (command.action === 'store_debt' || payables.some((p) => p.key === here) ? here : '');
    const owed = payables.find((p) => p.key === targetKey)?.remaining ?? 0;
    const amount =
      command.payAll && owed
        ? owed
        : command.amount || (command.action === 'store_new' ? CATEGORY_MAP[command.category].defaultCap : 0);
    setDraft({
      transcript,
      action: command.action,
      amount: amount ? String(amount) : '',
      date: command.date,
      name: command.name,
      targetKey,
      category: command.category,
      mutationId: makeSafeId('voice'),
    });
  };

  const voice = useVoiceRecorder({
    onText: (text) => {
      setTyped(text);
      understand(text);
    },
    onError: setError,
  });
  const recording = voice.status === 'recording';
  const busy = voice.status === 'transcribing';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeVoice();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [closeVoice]);

  const patch = (fields: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...fields } : d));
  const options = draft?.action === 'payment' ? payables : storeTargets;
  // Changing the action can leave a target that is no longer in the list.
  const targetKey = draft && options.some((o) => o.key === draft.targetKey) ? draft.targetKey : '';
  const owed = payables.find((p) => p.key === targetKey)?.remaining ?? 0;
  const needsTarget = draft?.action === 'payment' || draft?.action === 'store_debt';
  const needsName =
    draft?.action === 'store_new' || draft?.action === 'monthly_debt' || draft?.action === 'external_debt';

  const save = (): string => {
    if (!profile || !draft) throw new Error('الحساب غير جاهز.');
    const { action, date, transcript, mutationId } = draft;
    const name = draft.name.trim();
    const amount = Number(draft.amount || 0);
    if (!Number.isFinite(amount) || amount < 0 || (amount === 0 && action !== 'store_new')) {
      throw new Error('يرجى إدخال مبلغ صحيح أكبر من صفر.');
    }
    if (needsName && !name) throw new Error('يرجى إدخال الاسم.');
    if (needsTarget && !targetKey) {
      throw new Error(action === 'payment' ? 'اختر الدين الذي تريد سداده.' : 'اختر المحل.');
    }
    const id = targetKey.slice(targetKey.indexOf(':') + 1);
    const description = transcript.slice(0, 120);

    switch (action) {
      case 'store_new':
        createStoreLocal({ name, category: draft.category, debtCap: amount });
        return `تمت إضافة محل "${name}".`;
      case 'store_debt': {
        const store = activeStores.find((s) => s.id === id);
        if (!store) throw new Error('اختر المحل.');
        recordNewDebtLocal(profile, {
          store,
          amount,
          date,
          description,
          notes: '',
          entryMethod: 'voice',
          nextDebtNumber: debts.reduce((max, d) => Math.max(max, d.debtNumber), 0) + 1,
          clientMutationId: mutationId,
        });
        return `تم تسجيل دين ${formatDZD(amount)} عند ${store.name}.`;
      }
      case 'payment': {
        if (amount > owed + 0.01) throw new Error(`المبلغ يتجاوز الباقي (${formatDZD(owed)}).`);
        if (targetKey.startsWith('monthly:')) {
          recordMonthlyDebtPaymentLocal(id, amount, date, { clientMutationId: mutationId });
        } else if (targetKey.startsWith('external:')) {
          recordExternalDebtPaymentLocal(id, amount, { paymentDate: date, clientMutationId: mutationId });
        } else {
          // Oldest cards first, until the amount is used up.
          let left = amount;
          const open = debts
            .filter((d) => d.storeId === id && d.status !== 'paid' && d.remainingAmount > 0)
            .sort((a, b) => a.originalDate.localeCompare(b.originalDate));
          for (const debt of open) {
            if (left < 0.01) break;
            const part = Math.min(left, debt.remainingAmount);
            recordDebtPaymentLocal(profile, {
              debt,
              amount: part,
              date,
              description,
              entryMethod: 'voice',
              clientMutationId: `${mutationId}-${debt.id}`,
            });
            left = Math.round((left - part) * 100) / 100;
          }
        }
        return `تم تسجيل سداد ${formatDZD(amount)}.`;
      }
      case 'monthly_debt':
        createMonthlyDebtLocal({ name, amount, paymentDate: date });
        return `تمت إضافة الدين الشهري "${name}".`;
      case 'external_debt':
        createExternalDebtLocal({ personName: name, debtName: '', amount, dueDate: date });
        return `تمت إضافة دين ${name}.`;
      case 'purchase':
        createDailyPurchaseLocal({ date, amount, entryMethod: 'voice' });
        return `تم تسجيل مشتريات بقيمة ${formatDZD(amount)}.`;
      case 'expense':
        recordCashExpenseLocal(profile, {
          amount,
          date,
          description,
          notes: '',
          entryMethod: 'voice',
          clientMutationId: mutationId,
        });
        return `تم تسجيل مصروف ${formatDZD(amount)}.`;
      case 'income':
        createOtherIncomeLocal({ label: description, amount, date, clientMutationId: mutationId });
        return `تم تسجيل مدخول ${formatDZD(amount)}.`;
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const message = save();
      showToast(message, 'success');
      closeVoice();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر الحفظ، حاول مرة أخرى.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="التسجيل الصوتي"
      className="no-print fixed inset-0 z-[60] overflow-y-auto bg-[#F2FCFD] dark:bg-[#07161D]"
    >
      <div className="min-h-full max-w-lg mx-auto px-4 py-4 flex flex-col">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-medium text-[#0B4D59] dark:text-white">
            {draft ? 'راجع ثم أكّد' : 'التسجيل الصوتي'}
          </h2>
          <button
            type="button"
            onClick={closeVoice}
            aria-label="إغلاق"
            className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 text-[13px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 p-3 rounded-xl"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!draft ? (
          <>
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError('');
                  if (recording) voice.stop();
                  else void voice.start();
                }}
                aria-label={recording ? 'إيقاف وتحويل' : 'ابدأ التسجيل'}
                className={`w-32 h-32 rounded-full text-white flex items-center justify-center shadow-xl transition cursor-pointer ${
                  recording
                    ? 'bg-red-600 ring-8 ring-red-500/25'
                    : 'bg-[#7C3AED] ring-8 ring-[#7C3AED]/15 disabled:opacity-70'
                }`}
              >
                {busy ? (
                  <Loader2 className="animate-spin" style={BIG_ICON} />
                ) : recording ? (
                  <Square className="fill-current" style={BIG_ICON} />
                ) : (
                  <Mic style={BIG_ICON} />
                )}
              </button>
              <div aria-live="polite" className="mt-5 text-[15px] font-medium text-[#0B3B46] dark:text-white">
                {recording
                  ? 'تكلّم الآن... اضغط المربع عند الانتهاء'
                  : busy
                    ? 'جاري تحويل الصوت...'
                    : 'اضغط ثم تكلّم'}
              </div>
              <div className="mt-1 text-[12px] text-[#4C7E8A] dark:text-[#98CAD2] num-tabular">
                {recording
                  ? `${voice.seconds} / 30 ثانية`
                  : busy
                    ? 'المرة الأولى قد تستغرق وقتاً أطول'
                    : 'يعمل بدون إنترنت، وصوتك لا يغادر الهاتف'}
              </div>
            </div>

            {/* Hidden, not removed, so the button stays under the finger while recording */}
            <div className={`space-y-3 pb-2 ${recording || busy ? 'invisible' : ''}`}>
              <div className="text-[12px] text-[#4C7E8A] dark:text-[#98CAD2]">أمثلة تقدر تقولها:</div>
              <div className="flex flex-wrap gap-1.5">
                {EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => setTyped(example)}
                    className="px-2.5 py-1.5 rounded-full bg-white dark:bg-[#0D2A34] border border-[#BBE4EC] dark:border-[#1B4250] text-[12px] text-[#0B4D59] dark:text-[#CBEBF0] cursor-pointer"
                  >
                    {example}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  understand(typed);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  aria-label="اكتب الجملة"
                  placeholder="أو اكتب الجملة هنا"
                  className={`${FIELD} flex-1 min-w-0`}
                />
                <button
                  type="submit"
                  disabled={!typed.trim()}
                  className="px-4 rounded-xl bg-teal-active text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
                >
                  تحليل
                </button>
              </form>
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="mt-3 space-y-4 pb-4">
            <div className="p-3 rounded-xl bg-[#F3ECFF] dark:bg-[#21153A] text-[13px] text-[#3B1D78] dark:text-purple-100">
              «{draft.transcript}»
            </div>

            <div>
              <span className={LABEL}>العملية</span>
              <div className="grid grid-cols-4 gap-1.5">
                {ACTIONS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    aria-pressed={draft.action === a.id}
                    onClick={() => patch({ action: a.id })}
                    className={`py-2.5 px-1 rounded-xl text-[12px] font-medium border cursor-pointer ${
                      draft.action === a.id
                        ? 'bg-teal-active text-white border-transparent'
                        : 'bg-white dark:bg-[#0D2A34] text-[#0B4D59] dark:text-[#CBEBF0] border-[#BBE4EC] dark:border-[#1B4250]'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>

            {needsTarget && (
              <label className="block">
                <span className={LABEL}>{draft.action === 'payment' ? 'سداد إلى *' : 'المحل *'}</span>
                <select value={targetKey} onChange={(e) => patch({ targetKey: e.target.value })} className={FIELD}>
                  <option value="">— اختر —</option>
                  {draft.action === 'payment'
                    ? payables.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.group}: {p.name} — الباقي {formatDZD(p.remaining)}
                        </option>
                      ))
                    : storeTargets.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.name}
                        </option>
                      ))}
                </select>
                {options.length === 0 && (
                  <span className="block mt-1 text-xs text-amber-700 dark:text-amber-400">
                    {draft.action === 'payment' ? 'لا توجد ديون غير مسددة.' : 'لا توجد محلات بعد. اختر «فتح محل» أولاً.'}
                  </span>
                )}
              </label>
            )}

            {needsName && (
              <label className="block">
                <span className={LABEL}>
                  {draft.action === 'store_new'
                    ? 'اسم المحل *'
                    : draft.action === 'monthly_debt'
                      ? 'اسم الدين *'
                      : 'اسم الشخص *'}
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={draft.name}
                  onChange={(e) => patch({ name: e.target.value })}
                  className={FIELD}
                />
              </label>
            )}

            {draft.action === 'store_new' && (
              <label className="block">
                <span className={LABEL}>نوع المحل</span>
                <select
                  value={draft.category}
                  onChange={(e) => patch({ category: e.target.value as StoreCategory })}
                  className={FIELD}
                >
                  {STORE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.emoji} {c.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className={`grid gap-3 ${draft.action === 'store_new' ? '' : 'grid-cols-2'}`}>
              <label className="block min-w-0">
                <span className={LABEL}>{draft.action === 'store_new' ? 'سقف الدين (دج)' : 'المبلغ (دج) *'}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={draft.amount}
                  onChange={(e) => patch({ amount: e.target.value })}
                  className={`${FIELD} num-tabular`}
                />
              </label>
              {draft.action !== 'store_new' && (
                <label className="block min-w-0">
                  <span className={LABEL}>
                    {draft.action === 'monthly_debt' || draft.action === 'external_debt' ? 'تاريخ السداد *' : 'التاريخ *'}
                  </span>
                  <input
                    type="date"
                    required
                    value={draft.date}
                    onChange={(e) => patch({ date: e.target.value })}
                    className={FIELD}
                  />
                </label>
              )}
            </div>

            {draft.action === 'payment' && owed > 0 && (
              <button
                type="button"
                onClick={() => patch({ amount: String(owed) })}
                className="text-[13px] font-medium text-emerald-700 dark:text-emerald-300 underline cursor-pointer"
              >
                سداد كامل الباقي: {formatDZD(owed)}
              </button>
            )}

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-5 h-5" />
              تأكيد وحفظ
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setError('');
              }}
              className="w-full py-3 rounded-2xl text-[#6D28D9] dark:text-purple-300 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              إعادة التسجيل
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
