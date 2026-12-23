import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatDZD, getTodayDateKey, makeSafeId } from '../lib/calculations';
import { recordCashExpenseLocal, recordDebtPaymentLocal, recordNewDebtLocal } from '../lib/localDb';
import {
  getSpeechErrorArabic,
  getSpeechRecognitionCtor,
  parseLocalTransactionVoice,
  type SpeechRecognitionLike,
} from '../lib/localVoiceParser';
import type { EntryMethod, TransactionType, VoiceParsedDraft } from '../types/finance';

export const TransactionModal: React.FC = () => {
  const { profile, stores, debts, txModal, closeTxModal, voiceEnabled, showToast } = useApp();

  const [type, setType] = useState<TransactionType>('debt');
  const [storeId, setStoreId] = useState('');
  const [debtId, setDebtId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayDateKey());
  const [dueDate, setDueDate] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [entryMethod, setEntryMethod] = useState<EntryMethod>('manual');

  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceDraftInfo, setVoiceDraftInfo] = useState<VoiceParsedDraft | null>(null);
  const [voiceError, setVoiceError] = useState('');
  const [manualTextToParse, setManualTextToParse] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [mutationId, setMutationId] = useState(() => makeSafeId('mut'));

  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceTranscriptRef = useRef('');

  const activeStores = useMemo(() => stores.filter((s) => !s.isArchived), [stores]);

  const openDebtsForStore = useMemo(() => {
    return debts
      .filter((d) => d.status !== 'paid' && d.remainingAmount > 0)
      .filter((d) => (!storeId ? true : d.storeId === storeId))
      .sort((a, b) => a.originalDate.localeCompare(b.originalDate));
  }, [debts, storeId]);

  const selectedDebt = useMemo(() => debts.find((d) => d.id === debtId) ?? null, [debts, debtId]);
  const selectedStore = useMemo(() => activeStores.find((s) => s.id === storeId) ?? null, [activeStores, storeId]);

  const nextDebtNumber = useMemo(() => {
    return debts.reduce((max, d) => Math.max(max, d.debtNumber), 0) + 1;
  }, [debts]);

  // Reset form when opened
  useEffect(() => {
    if (!txModal.open) return;
    const initType = txModal.defaultType ?? 'debt';
    setType(initType);
    const defaultS = txModal.defaultStoreId || activeStores[0]?.id || '';
    setStoreId(defaultS);
    setDebtId(txModal.defaultDebtId || '');
    if (txModal.defaultDebtId) {
      const targetDebt = debts.find((d) => d.id === txModal.defaultDebtId);
      if (targetDebt) {
        setStoreId(targetDebt.storeId);
      }
    }
    setAmount('');
    setDate(getTodayDateKey());
    setDueDate('');
    setDescription('');
    setNotes('');
    setEntryMethod('manual');
    setVoiceTranscript('');
    setVoiceDraftInfo(null);
    setVoiceError('');
    setManualTextToParse('');
    setFormError('');
    setMutationId(makeSafeId('mut'));
  }, [txModal.open, txModal.defaultType, txModal.defaultStoreId, txModal.defaultDebtId]);

  // Cleanup speech recognition on unmount / close
  useEffect(() => {
    return () => {
      if (speechRecRef.current) {
        try {
          speechRecRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  if (!txModal.open) return null;

  const applyParsedDraft = (draft: VoiceParsedDraft) => {
    setVoiceDraftInfo(draft);
    setVoiceTranscript(draft.rawTranscript);
    if (draft.type === 'debt' || draft.type === 'payment' || draft.type === 'cash_expense') {
      setType(draft.type);
    }
    if (draft.amount > 0) {
      setAmount(String(Math.round(draft.amount)));
    }
    if (draft.date && /^\d{4}-\d{2}-\d{2}$/.test(draft.date)) {
      setDate(draft.date);
    }
    if (draft.description) setDescription(draft.description);
    if (draft.notes) setNotes(draft.notes);
    setEntryMethod('voice');

    // Match closest store name
    if (draft.storeName && activeStores.length > 0) {
      const normalized = draft.storeName.trim().toLowerCase();
      const matched =
        activeStores.find((s) => s.name.toLowerCase() === normalized) ||
        activeStores.find((s) => s.name.toLowerCase().includes(normalized) || normalized.includes(s.name.toLowerCase()));
      if (matched) {
        setStoreId(matched.id);
        if (draft.type === 'payment') {
          const firstOpen = debts.find((d) => d.storeId === matched.id && d.status !== 'paid');
          if (firstOpen) setDebtId(firstOpen.id);
        }
      }
    }
    showToast('تم تحويل الصوت إلى نموذج قابل للتعديل — راجع البيانات ثم أكد الحفظ.', 'info');
  };

  const sendToVoiceParser = (payload: { transcript: string }) => {
    const cleaned = payload.transcript.trim();
    if (!cleaned) {
      setVoiceError('يرجى نطق أو كتابة الجملة أولاً.');
      return;
    }
    setVoiceError('');
    setVoiceBusy(true);
    try {
      const draft = parseLocalTransactionVoice(
        cleaned,
        activeStores.map((s) => s.name),
        getTodayDateKey()
      );
      applyParsedDraft(draft);
      setManualTextToParse('');
      voiceTranscriptRef.current = '';
    } finally {
      setVoiceBusy(false);
    }
  };

  const startVoiceRecording = () => {
    if (!voiceEnabled) return;
    setVoiceError('');
    setVoiceTranscript('');
    voiceTranscriptRef.current = '';

    const RecCtor = getSpeechRecognitionCtor();
    if (!RecCtor) {
      setVoiceError(
        'هذا المتصفح لا يدعم التسجيل المباشر هنا. اضغط في الخانة أدناه ثم استخدم أيقونة الميكروفون في لوحة مفاتيح هاتفك.'
      );
      return;
    }

    try {
      const rec = new RecCtor();
      rec.lang = 'ar-DZ';
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onresult = (e) => {
        let combined = '';
        let hasFinal = false;
        for (let i = 0; i < e.results.length; i++) {
          const item = e.results[i];
          const text = item?.[0]?.transcript || '';
          combined += (combined ? ' ' : '') + text;
          if (item?.isFinal) hasFinal = true;
        }
        const trimmed = combined.trim();
        if (trimmed) {
          voiceTranscriptRef.current = trimmed;
          setVoiceTranscript(trimmed);
          setManualTextToParse(trimmed);
          if (hasFinal) {
            setVoiceActive(false);
            try {
              rec.stop();
            } catch {
              // ignore
            }
            sendToVoiceParser({ transcript: trimmed });
          }
        }
      };

      rec.onerror = (e) => {
        setVoiceActive(false);
        const msg = getSpeechErrorArabic(e?.error || '');
        if (msg) setVoiceError(msg);
      };

      rec.onend = () => {
        setVoiceActive(false);
        const captured = voiceTranscriptRef.current.trim();
        if (captured) {
          voiceTranscriptRef.current = '';
          sendToVoiceParser({ transcript: captured });
        }
      };

      speechRecRef.current = rec;
      setVoiceActive(true);
      rec.start();
    } catch {
      setVoiceActive(false);
      setVoiceError(
        'تعذّر تشغيل ميكروفون الهاتف هنا. يمكنك استخدام أيقونة الميكروفون في لوحة مفاتيح هاتفك داخل الخانة أدناه.'
      );
    }
  };

  const stopVoiceRecording = () => {
    setVoiceActive(false);
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
    }
    const captured = voiceTranscriptRef.current.trim();
    if (captured) {
      voiceTranscriptRef.current = '';
      sendToVoiceParser({ transcript: captured });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setFormError('');

    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError('يرجى إدخال مبلغ صحيح أكبر من صفر.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setFormError('يرجى اختيار تاريخ صحيح.');
      return;
    }

    setSubmitting(true);
    try {
      if (type === 'debt') {
        if (!selectedStore) {
          setFormError('يرجى اختيار المحل أولاً.');
          setSubmitting(false);
          return;
        }
        recordNewDebtLocal(profile, {
          store: selectedStore,
          amount: amt,
          date,
          description: description || `دين جديد - ${selectedStore.name}`,
          notes,
          dueDate,
          entryMethod,
          nextDebtNumber,
          clientMutationId: mutationId,
        });
        showToast(`تم تسجيل دين جديد (${formatDZD(amt)}) بنجاح.`, 'success');
      } else if (type === 'payment') {
        if (!selectedDebt) {
          setFormError('يرجى اختيار بطاقة الدين المراد تسديدها.');
          setSubmitting(false);
          return;
        }
        if (amt > selectedDebt.remainingAmount + 0.01) {
          setFormError(`المبلغ يتجاوز الباقي (${formatDZD(selectedDebt.remainingAmount)}).`);
          setSubmitting(false);
          return;
        }
        recordDebtPaymentLocal(profile, {
          debt: selectedDebt,
          amount: amt,
          date,
          description,
          notes,
          entryMethod,
          clientMutationId: mutationId,
        });
        showToast(
          amt >= selectedDebt.remainingAmount - 0.01
            ? `تم السداد الكلي للدين #${String(selectedDebt.debtNumber).padStart(3, '0')} بنجاح.`
            : `تم تسجيل سداد جزئي (${formatDZD(amt)}) بنجاح.`,
          'success'
        );
      } else {
        recordCashExpenseLocal(profile, {
          amount: amt,
          date,
          description: description || 'مصروف نقدي يومي',
          notes,
          storeId: selectedStore?.id ?? '',
          storeName: selectedStore?.name ?? 'مصروف نقدي',
          entryMethod,
          clientMutationId: mutationId,
        });
        showToast(`تم تسجيل مصروف نقدي (${formatDZD(amt)}) بنجاح.`, 'success');
      }
      closeTxModal();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذّر حفظ العملية، يرجى المحاولة مرة أخرى.';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white dark:bg-[#0F1E33] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-white/95 dark:bg-[#0F1E33]/95 backdrop-blur-md border-b border-slate-100 dark:border-slate-800/60">
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              تسجيل عملية مالية جديدة
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {voiceEnabled
                ? 'يدوياً أو بالصوت باللهجة الجزائرية (تُراجع البيانات قبل الحفظ)'
                : 'إدخال يدوي دقيق (تُراجع البيانات قبل الحفظ)'}
            </p>
          </div>
          <button
            type="button"
            onClick={closeTxModal}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700/50 text-slate-500 cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Voice Recording Panel (Phone-Native, Local Without Internet) */}
          {voiceEnabled && (
          <div className="p-2.5 rounded-lg bg-gradient-to-l from-emerald-50 to-teal-50/60 dark:from-emerald-950/50 dark:to-teal-950/40 border border-emerald-200/80 dark:border-emerald-800/50">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${voiceActive ? 'bg-red-500 text-white' : 'bg-emerald-600 text-white'}`}>
                  {voiceActive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                </div>
                <div className="min-w-0">
                  <div className="font-display font-medium text-[13px] text-emerald-950 dark:text-emerald-100 truncate">
                    التسجيل الصوتي من الهاتف (بدون إنترنت)
                  </div>
                  <div className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 truncate">
                    مثال: "ديت من عند الخضر 1500 دج اليوم" أو "سددت 2000 للخضر"
                  </div>
                </div>
              </div>

              {voiceActive ? (
                <button
                  type="button"
                  onClick={stopVoiceRecording}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[12px] font-medium whitespace-nowrap cursor-pointer shrink-0"
                >
                  <Square className="w-3 h-3 fill-current" />
                  إيقاف
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startVoiceRecording}
                  disabled={voiceBusy}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {voiceBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
                  {voiceBusy ? 'جاري التحليل...' : 'سجّل'}
                </button>
              )}
            </div>

            {/* Quick text / phone keyboard dictation input */}
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={manualTextToParse}
                onChange={(e) => setManualTextToParse(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && manualTextToParse.trim()) {
                    e.preventDefault();
                    sendToVoiceParser({ transcript: manualTextToParse.trim() });
                  }
                }}
                placeholder="أو استخدم ميكروفون لوحة المفاتيح / اكتب الجملة..."
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0A1626] border border-emerald-200/80 dark:border-slate-700 text-[12px] text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={voiceBusy || !manualTextToParse.trim()}
                onClick={() => sendToVoiceParser({ transcript: manualTextToParse.trim() })}
                className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[12px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-50 inline-flex items-center gap-1 shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                تحليل
              </button>
            </div>

            {voiceTranscript && (
              <div className="mt-2.5 p-2.5 rounded-xl bg-white/80 dark:bg-[#0A1626]/80 text-xs text-slate-700 dark:text-slate-200">
                <span className="font-bold text-emerald-700 dark:text-emerald-300">النص المسموع: </span>
                {voiceTranscript}
                {voiceDraftInfo && (
                  <span className="inline-flex items-center gap-1 mr-2 text-[11px] text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3 h-3" />
                    راجع وعدّل الحقول أدناه قبل التأكيد
                  </span>
                )}
              </div>
            )}

            {voiceError && (
              <div className="mt-2.5 flex items-start gap-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 p-2.5 rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{voiceError}</span>
              </div>
            )}
          </div>
          )}

          {/* Transaction Type Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-[#0A1626] rounded-2xl">
            {(
              [
                { id: 'debt', label: 'دين جديد' },
                { id: 'payment', label: 'تسجيل سداد' },
                { id: 'cash_expense', label: 'مصروف نقدي' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setType(tab.id)}
                className={`py-2.5 rounded-xl text-xs sm:text-sm font-display font-bold transition cursor-pointer ${
                  type === tab.id
                    ? tab.id === 'debt'
                      ? 'bg-rose-600 text-white shadow-sm'
                      : tab.id === 'payment'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-semibold">
                {formError}
              </div>
            )}

            {/* Store Selector */}
            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {type === 'cash_expense' ? 'المحل (اختياري للمصروف النقدي)' : 'المحل *'}
              </label>
              <select
                value={storeId}
                onChange={(e) => {
                  setStoreId(e.target.value);
                  setDebtId('');
                }}
                required={type !== 'cash_expense'}
                className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              >
                {type === 'cash_expense' && <option value="">مصروف عام (بدون محل محدد)</option>}
                {activeStores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.icon} {s.name} — الباقي: {formatDZD(s.remainingBalance)}
                  </option>
                ))}
              </select>
              {activeStores.length === 0 && type !== 'cash_expense' && (
                <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                  لا توجد محلات بعد. يرجى إضافة محل من صفحة المحلات أولاً.
                </p>
              )}
            </div>

            {/* Debt Card Selector when Payment */}
            {type === 'payment' && (
              <div>
                <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  اختر بطاقة الدين المراد تسديدها *
                </label>
                <select
                  value={debtId}
                  onChange={(e) => setDebtId(e.target.value)}
                  required
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">— اختر الدين —</option>
                  {openDebtsForStore.map((d) => (
                    <option key={d.id} value={d.id}>
                      دين #{String(d.debtNumber).padStart(3, '0')} ({d.storeName}) — المتبقي: {formatDZD(d.remainingAmount)} ({d.originalDate})
                    </option>
                  ))}
                </select>
                {selectedDebt && (
                  <div className="mt-2 flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200">
                    <span>المبلغ المتبقي للدين: <strong>{formatDZD(selectedDebt.remainingAmount)}</strong></span>
                    <button
                      type="button"
                      onClick={() => setAmount(String(selectedDebt.remainingAmount))}
                      className="font-bold underline cursor-pointer"
                    >
                      سداد كامل
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  المبلغ (DZD) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="مثال: 1500"
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-base font-bold num-tabular text-right text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  تاريخ العملية *
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {type === 'debt' && (
              <div>
                <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  تاريخ السداد المستحق (اختياري للتنبيه)
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                الوصف
              </label>
              <input
                type="text"
                maxLength={240}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  type === 'debt'
                    ? 'مثال: مشتريات خضر أسبوعية'
                    : type === 'payment'
                    ? 'مثال: سداد جزئي من الراتب'
                    : 'مثال: فواتير كهرباء أو نقل'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                ملاحظات إضافية (اختياري)
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="أي تفاصيل أخرى..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white resize-none"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>طريقة الإدخال: {entryMethod === 'voice' ? '🎤 صوتي (قابل للتعديل)' : '⌨️ يدوي'}</span>
              {type === 'debt' && selectedStore && selectedStore.debtCap > 0 && Number(amount) > 0 && (
                <span>
                  الرصيد بعد العملية: <strong className="num-tabular">{formatDZD(selectedStore.remainingBalance + Number(amount))}</strong>
                </span>
              )}
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-display font-extrabold text-sm sm:text-base transition cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'جاري الحفظ...' : 'تأكيد وحفظ العملية'}
              </button>
              <button
                type="button"
                onClick={closeTxModal}
                className="px-5 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/60 hover:bg-slate-200 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 font-display font-bold text-sm cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
