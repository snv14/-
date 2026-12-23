import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  BadgeDollarSign,
  BarChart3,
  CalendarDays,
  Check,
  CheckCircle2,
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  Loader2,
  Mic,
  MicOff,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  RotateCw,
  ScanLine,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { downloadExcel } from '../lib/excel';
import { printPage, saveFile } from '../lib/nativeDevice';
import { useApp } from '../contexts/AppContext';
import {
  formatDZD,
  formatMonthArabic,
  getPrevMonthKey,
  getTodayDateKey,
} from '../lib/calculations';
import {
  addArchivedReceiptMetaLocal,
  createDailyPurchaseLocal,
  deleteArchivedReceiptMetaLocal,
  deleteDailyPurchaseLocal,
  updateDailyPurchaseLocal,
} from '../lib/localDb';
import {
  deleteReceiptImageIdb,
  enhanceReceiptImage,
  getReceiptImageIdb,
  saveReceiptImageIdb,
} from '../lib/receiptStore';
import {
  getSpeechErrorArabic,
  getSpeechRecognitionCtor,
  parseLocalDateAndAmount,
  type SpeechRecognitionLike,
} from '../lib/localVoiceParser';
import type { DailyPurchase } from '../types/finance';

type PeriodFilter = 'today' | 'this_month' | 'prev_month' | 'exact_date' | 'range' | 'all';

interface PendingReviewDraft {
  source: 'voice' | 'scan';
  date: string;
  amount: string;
  transcript?: string;
  originalUrl?: string;
  previewUrl?: string;
  highContrast?: boolean;
  rotateDeg?: number;
  confidence?: number;
  offlineFallback?: boolean;
}

function formatSlashDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatPlainDZD(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toLocaleString('en-US')} دج`;
}

export const DailyLogPage: React.FC = () => {
  const { dailyPurchases, receipts, activeMonthKey, profile, voiceEnabled, scanEnabled, showToast } = useApp();

  const todayKey = getTodayDateKey();
  const prevMonthKey = useMemo(() => getPrevMonthKey(activeMonthKey), [activeMonthKey]);

  // Date search & filters
  const [period, setPeriod] = useState<PeriodFilter>('this_month');
  const [exactDate, setExactDate] = useState<string>(todayKey);
  const [rangeFrom, setRangeFrom] = useState<string>(`${activeMonthKey}-01`);
  const [rangeTo, setRangeTo] = useState<string>(todayKey);

  // View toggle for integrated reports panel
  const [showReports, setShowReports] = useState(false);

  // Inline add row state (ONLY Date + Amount)
  const [addingRow, setAddingRow] = useState(false);
  const [newDate, setNewDate] = useState<string>(todayKey);
  const [newAmount, setNewAmount] = useState<string>('');
  const newAmountRef = useRef<HTMLInputElement>(null);

  // Inline edit row state (ONLY Date + Amount)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState<string>('');
  const [editAmount, setEditAmount] = useState<string>('');
  const editAmountRef = useRef<HTMLInputElement>(null);

  // Inline delete confirm
  const [confirmId, setConfirmId] = useState<string | null>(null);

  // Voice recording & OCR scanning state (always review before save)
  const [smartBusy, setSmartBusy] = useState(false);
  const [smartMode, setSmartMode] = useState<'voice' | 'scan' | null>(null);
  const [smartError, setSmartError] = useState('');
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceTextInput, setVoiceTextInput] = useState('');
  const [voicePanelOpen, setVoicePanelOpen] = useState(false);
  const [reviewDraft, setReviewDraft] = useState<PendingReviewDraft | null>(null);

  // Archived receipts browser
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveQuery, setArchiveQuery] = useState('');
  const [archivePreviewId, setArchivePreviewId] = useState<string | null>(null);
  const [archivePreviewUrl, setArchivePreviewUrl] = useState<string | null>(null);

  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceTranscriptRef = useRef('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Printing portal state
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    if (addingRow) {
      setTimeout(() => newAmountRef.current?.focus(), 30);
    }
  }, [addingRow]);

  useEffect(() => {
    if (editingId) {
      setTimeout(() => {
        editAmountRef.current?.focus();
        editAmountRef.current?.select();
      }, 30);
    }
  }, [editingId]);

  // Cleanup voice recognizer on unmount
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

  // Filtered purchases (sorted newest first for easy daily review, or chronological in table)
  const filteredPurchases = useMemo(() => {
    return dailyPurchases
      .filter((item) => {
        if (period === 'today') return item.date === todayKey;
        if (period === 'this_month') return item.date.slice(0, 7) === activeMonthKey;
        if (period === 'prev_month') return item.date.slice(0, 7) === prevMonthKey;
        if (period === 'exact_date') return exactDate ? item.date === exactDate : true;
        if (period === 'range') {
          if (rangeFrom && item.date < rangeFrom) return false;
          if (rangeTo && item.date > rangeTo) return false;
          return true;
        }
        return true;
      })
      .sort((a, b) => `${a.date} ${a.createdAt}`.localeCompare(`${b.date} ${b.createdAt}`));
  }, [dailyPurchases, period, todayKey, activeMonthKey, prevMonthKey, exactDate, rangeFrom, rangeTo]);

  // Real independent totals
  const totals = useMemo(() => {
    const todayTotal = dailyPurchases
      .filter((p) => p.date === todayKey)
      .reduce((s, p) => s + p.amount, 0);
    const todayCount = dailyPurchases.filter((p) => p.date === todayKey).length;

    const monthTotal = dailyPurchases
      .filter((p) => p.date.slice(0, 7) === activeMonthKey)
      .reduce((s, p) => s + p.amount, 0);
    const monthCount = dailyPurchases.filter((p) => p.date.slice(0, 7) === activeMonthKey).length;

    const filteredTotal = filteredPurchases.reduce((s, p) => s + p.amount, 0);
    const filteredCount = filteredPurchases.length;

    return { todayTotal, todayCount, monthTotal, monthCount, filteredTotal, filteredCount };
  }, [dailyPurchases, filteredPurchases, todayKey, activeMonthKey]);

  // Report breakdown by day (for filtered list)
  const dailySummary = useMemo(() => {
    const map = new Map<string, { date: string; total: number; count: number }>();
    filteredPurchases.forEach((p) => {
      const curr = map.get(p.date) || { date: p.date, total: 0, count: 0 };
      curr.total += p.amount;
      curr.count += 1;
      map.set(p.date, curr);
    });
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredPurchases]);

  // Report breakdown by month (across all records)
  const monthlySummary = useMemo(() => {
    const map = new Map<string, { monthKey: string; total: number; count: number }>();
    dailyPurchases.forEach((p) => {
      const mk = p.date.slice(0, 7);
      const curr = map.get(mk) || { monthKey: mk, total: 0, count: 0 };
      curr.total += p.amount;
      curr.count += 1;
      map.set(mk, curr);
    });
    return Array.from(map.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [dailyPurchases]);

  const periodLabel = useMemo(() => {
    if (period === 'today') return `اليوم (${formatSlashDate(todayKey)})`;
    if (period === 'this_month') return formatMonthArabic(activeMonthKey);
    if (period === 'prev_month') return formatMonthArabic(prevMonthKey);
    if (period === 'exact_date') return exactDate ? formatSlashDate(exactDate) : 'تاريخ محدد';
    if (period === 'range') {
      return `من ${rangeFrom ? formatSlashDate(rangeFrom) : '—'} إلى ${rangeTo ? formatSlashDate(rangeTo) : '—'}`;
    }
    return 'جميع السجلات';
  }, [period, todayKey, activeMonthKey, prevMonthKey, exactDate, rangeFrom, rangeTo]);

  // Ensure a newly added or edited date becomes visible immediately
  const ensureDateVisible = (isoDate: string) => {
    const mk = isoDate.slice(0, 7);
    if (period === 'today' && isoDate !== todayKey) {
      setPeriod(mk === activeMonthKey ? 'this_month' : 'all');
    } else if (period === 'this_month' && mk !== activeMonthKey) {
      setPeriod(mk === prevMonthKey ? 'prev_month' : 'all');
    } else if (period === 'prev_month' && mk !== prevMonthKey) {
      setPeriod(mk === activeMonthKey ? 'this_month' : 'all');
    } else if (period === 'exact_date' && isoDate !== exactDate) {
      setExactDate(isoDate);
    } else if (period === 'range') {
      if (rangeFrom && isoDate < rangeFrom) setRangeFrom(isoDate);
      if (rangeTo && isoDate > rangeTo) setRangeTo(isoDate);
    }
  };

  // --- CRUD Handlers ---
  const handleStartAdd = () => {
    setEditingId(null);
    setConfirmId(null);
    setNewDate(getTodayDateKey());
    setNewAmount('');
    setAddingRow(true);
  };

  const handleSaveNew = () => {
    try {
      const amountNum = Number(newAmount);
      if (!newAmount.trim() || !Number.isFinite(amountNum) || amountNum <= 0) {
        showToast('المبلغ إلزامي ويجب أن يكون أكبر من صفر.', 'warning');
        newAmountRef.current?.focus();
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
        showToast('يرجى اختيار تاريخ صحيح.', 'warning');
        return;
      }
      createDailyPurchaseLocal({ date: newDate, amount: amountNum, entryMethod: 'manual' });
      ensureDateVisible(newDate);
      setAddingRow(false);
      setNewAmount('');
      showToast(`تم تسجيل عملية الشراء (${formatPlainDZD(amountNum)}) بنجاح.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر حفظ العملية.', 'error');
    }
  };

  const handleStartEdit = (item: DailyPurchase) => {
    setAddingRow(false);
    setConfirmId(null);
    setEditingId(item.id);
    setEditDate(item.date);
    setEditAmount(String(item.amount));
  };

  const handleSaveEdit = () => {
    if (!editingId) return;
    try {
      const amountNum = Number(editAmount);
      if (!editAmount.trim() || !Number.isFinite(amountNum) || amountNum <= 0) {
        showToast('المبلغ إلزامي ويجب أن يكون أكبر من صفر.', 'warning');
        editAmountRef.current?.focus();
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(editDate)) {
        showToast('يرجى اختيار تاريخ صحيح.', 'warning');
        return;
      }
      updateDailyPurchaseLocal(editingId, { date: editDate, amount: amountNum });
      ensureDateVisible(editDate);
      setEditingId(null);
      showToast('تم تعديل العملية بنجاح.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر تعديل العملية.', 'error');
    }
  };

  const handleDelete = (id: string) => {
    deleteDailyPurchaseLocal(id);
    setConfirmId(null);
    if (editingId === id) setEditingId(null);
    showToast('تم حذف العملية بنجاح.', 'success');
  };

  // --- Phone-Native Voice Recording (Local On-Device, No Internet Upload) ---
  const sendVoiceToParser = (payload: { transcript: string }) => {
    const cleaned = payload.transcript.trim();
    if (!cleaned) {
      setSmartError('يرجى نطق أو كتابة التاريخ والمبلغ أولاً.');
      return;
    }
    setSmartError('');
    const local = parseLocalDateAndAmount(cleaned, getTodayDateKey());
    setReviewDraft({
      source: 'voice',
      date: local.date,
      amount: local.amount > 0 ? String(local.amount) : '',
      transcript: cleaned,
    });
    setVoicePanelOpen(false);
    setVoiceTextInput('');
    voiceTranscriptRef.current = '';
    showToast('تم الاستخراج محلياً من الهاتف — راجع التاريخ والمبلغ ثم أكد الحفظ.', 'info');
  };

  const startVoiceRecording = () => {
    if (!voiceEnabled) return;
    setSmartError('');
    setVoicePanelOpen(true);
    voiceTranscriptRef.current = '';

    const RecCtor = getSpeechRecognitionCtor();
    if (!RecCtor) {
      setSmartError(
        'هذا المتصفح لا يدعم التسجيل المباشر. اضغط على الخانة أدناه ثم استخدم أيقونة الميكروفون في لوحة مفاتيح هاتفك.'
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
          setVoiceTextInput(trimmed);
          if (hasFinal) {
            setVoiceActive(false);
            try {
              rec.stop();
            } catch {
              // ignore
            }
            sendVoiceToParser({ transcript: trimmed });
          }
        }
      };

      rec.onerror = (e) => {
        setVoiceActive(false);
        const msg = getSpeechErrorArabic(e?.error || '');
        if (msg) setSmartError(msg);
      };

      rec.onend = () => {
        setVoiceActive(false);
        const captured = voiceTranscriptRef.current.trim();
        if (captured) {
          voiceTranscriptRef.current = '';
          sendVoiceToParser({ transcript: captured });
        }
      };

      speechRecRef.current = rec;
      setVoiceActive(true);
      rec.start();
    } catch {
      setVoiceActive(false);
      setSmartError(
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
      sendVoiceToParser({ transcript: captured });
    }
  };

  // --- Receipt OCR Scan (Date + Amount ONLY, Enhanced + Archived Offline, Review Before Save) ---
  const handleReceiptSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !scanEnabled) return;

    setSmartError('');
    setSmartBusy(true);
    setSmartMode('scan');

    let enhancedUrl = '';
    try {
      const rawDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('تعذّر قراءة ملف الصورة.'));
        reader.readAsDataURL(file);
      });

      // Local offline enhancement (resize + gentle contrast)
      enhancedUrl = await enhanceReceiptImage(rawDataUrl, { highContrast: false, rotateDeg: 0 });
      const base64 = enhancedUrl.includes(',') ? enhancedUrl.split(',')[1] : '';
      if (!base64) {
        throw new Error('صورة الفاتورة فارغة أو غير صالحة.');
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setReviewDraft({
          source: 'scan',
          date: getTodayDateKey(),
          amount: '',
          originalUrl: rawDataUrl,
          previewUrl: enhancedUrl,
          highContrast: false,
          rotateDeg: 0,
          offlineFallback: true,
        });
        showToast('وضع دون إنترنت: تم تحسين وحفظ الصورة مؤقتاً — أدخل التاريخ والمبلغ للحفظ.', 'info');
        return;
      }

      const res = await fetch('/api/daily-purchases/parse-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: 'image/jpeg',
          today: getTodayDateKey(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.data) {
        throw new Error(json.error || 'تعذّر استخراج التاريخ والمبلغ من الفاتورة.');
      }

      const d = json.data as { date?: string; amount?: number; confidence?: number };
      setReviewDraft({
        source: 'scan',
        date:
          typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date)
            ? d.date
            : getTodayDateKey(),
        amount: d.amount && d.amount > 0 ? String(Math.round(d.amount)) : '',
        originalUrl: rawDataUrl,
        previewUrl: enhancedUrl,
        highContrast: false,
        rotateDeg: 0,
        confidence: d.confidence,
      });
      showToast('تم مسح الفاتورة — راجع التاريخ والمبلغ قبل تأكيد الحفظ.', 'info');
    } catch (err) {
      if (enhancedUrl) {
        setReviewDraft({
          source: 'scan',
          date: getTodayDateKey(),
          amount: '',
          originalUrl: enhancedUrl,
          previewUrl: enhancedUrl,
          highContrast: false,
          rotateDeg: 0,
          offlineFallback: true,
        });
        showToast('يمكنك إدخال التاريخ والمبلغ يدوياً وحفظ صورة الفاتورة في الأرشيف.', 'info');
      } else {
        const msg =
          err instanceof Error ? err.message : 'تعذّر مسح الفاتورة حالياً. يمكنك الإدخال يدوياً.';
        setSmartError(msg);
        showToast(msg, 'error');
      }
    } finally {
      setSmartBusy(false);
      setSmartMode(null);
    }
  };

  const handleAdjustDraftImage = async (opts: { rotate?: boolean; toggleContrast?: boolean }) => {
    if (!reviewDraft?.originalUrl) return;
    const nextRotate = opts.rotate ? ((reviewDraft.rotateDeg ?? 0) + 90) % 360 : reviewDraft.rotateDeg ?? 0;
    const nextContrast = opts.toggleContrast ? !reviewDraft.highContrast : Boolean(reviewDraft.highContrast);
    const updated = await enhanceReceiptImage(reviewDraft.originalUrl, {
      highContrast: nextContrast,
      rotateDeg: nextRotate,
    });
    setReviewDraft((prev) =>
      prev
        ? { ...prev, previewUrl: updated, rotateDeg: nextRotate, highContrast: nextContrast }
        : null
    );
  };

  const handleConfirmReviewDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewDraft) return;
    const amountNum = Number(reviewDraft.amount);
    if (!reviewDraft.amount.trim() || !Number.isFinite(amountNum) || amountNum <= 0) {
      showToast('المبلغ إلزامي ويجب أن يكون أكبر من صفر.', 'warning');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(reviewDraft.date)) {
      showToast('يرجى اختيار تاريخ صحيح.', 'warning');
      return;
    }
    try {
      let receiptId: string | undefined;
      if (reviewDraft.source === 'scan' && reviewDraft.previewUrl) {
        receiptId = `rc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        await saveReceiptImageIdb(receiptId, reviewDraft.previewUrl);
      }

      const created = createDailyPurchaseLocal({
        date: reviewDraft.date,
        amount: amountNum,
        entryMethod: reviewDraft.source,
        receiptId,
      });

      if (receiptId) {
        addArchivedReceiptMetaLocal({
          id: receiptId,
          linkedId: created.id,
          date: reviewDraft.date,
          amount: amountNum,
          source: 'daily_purchase',
          label: `فاتورة مشتريات · ${formatSlashDate(reviewDraft.date)}`,
          createdAt: new Date().toISOString(),
        });
      }

      ensureDateVisible(reviewDraft.date);
      setReviewDraft(null);
      showToast(`تم تأكيد وحفظ عملية الشراء (${formatPlainDZD(amountNum)}) بنجاح.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر حفظ العملية.', 'error');
    }
  };

  const filteredArchive = useMemo(() => {
    const q = archiveQuery.trim().toLowerCase();
    return receipts.filter((rc) => {
      if (!q) return true;
      return rc.date.includes(q) || rc.date.replace(/-/g, '/').includes(q) || String(rc.amount).includes(q);
    });
  }, [receipts, archiveQuery]);

  const handleOpenArchiveReceipt = async (id: string) => {
    setArchivePreviewId(id);
    const img = await getReceiptImageIdb(id);
    setArchivePreviewUrl(img);
  };

  const handleDeleteArchivedReceipt = async (id: string) => {
    await deleteReceiptImageIdb(id);
    deleteArchivedReceiptMetaLocal(id);
    if (archivePreviewId === id) {
      setArchivePreviewId(null);
      setArchivePreviewUrl(null);
    }
    showToast('تم حذف الفاتورة من الأرشيف.', 'info');
  };

  // --- Exports & Print ---
  const handleExportExcel = async () => {
    if (filteredPurchases.length === 0) {
      showToast('لا توجد مشتريات لتصديرها في النطاق الحالي.', 'warning');
      return;
    }
    const rows: Array<Array<string | number>> = [
      ['#', 'التاريخ', 'المبلغ (دج)'],
      ...filteredPurchases.map((p, i) => [i + 1, p.date, p.amount]),
      ['', 'المجموع الكلي', totals.filteredTotal],
    ];
    try {
      const saved = await downloadExcel(
        [{ name: 'المشتريات اليومية', rows, widths: [6, 16, 18], rightToLeft: true }],
        `daily-purchases-${getTodayDateKey()}.xlsx`
      );
      if (saved) showToast('تم تصدير ملف Excel (.xlsx) بنجاح.', 'success');
    } catch (err) {
      console.error(err);
      showToast('تعذّر تصدير ملف Excel.', 'error');
    }
  };

  const handleExportCsv = async () => {
    if (filteredPurchases.length === 0) {
      showToast('لا توجد مشتريات لتصديرها في النطاق الحالي.', 'warning');
      return;
    }
    const lines = [
      '#,التاريخ,المبلغ (دج)',
      ...filteredPurchases.map((p, i) => `${i + 1},${p.date},${p.amount}`),
      `,المجموع الكلي,${totals.filteredTotal}`,
    ];
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    try {
      if (await saveFile(blob, `daily-purchases-${getTodayDateKey()}.csv`)) {
        showToast('تم تصدير ملف CSV بنجاح.', 'success');
      }
    } catch (err) {
      console.error(err);
      showToast('تعذّر حفظ الملف، يرجى المحاولة مرة أخرى.', 'error');
    }
  };

  const handlePrintPdf = () => {
    setIsPrinting(true);
    document.body.classList.add('printing-pdf-report');
    const cleanup = () => {
      document.body.classList.remove('printing-pdf-report');
      setIsPrinting(false);
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    window.setTimeout(async () => {
      try {
        await printPage();
      } catch (err) {
        console.error(err);
        showToast('تعذّر فتح نافذة الطباعة.', 'error');
      }
      window.setTimeout(cleanup, 1200);
    }, 120);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-2">
      {/* Hidden Receipt Image Picker (supports camera on mobile & upload on desktop) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => void handleReceiptSelected(e)}
        className="hidden"
      />

      {/* Independent Daily / Monthly / Filtered Totals Cards */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg bg-[#E3F9F6] dark:bg-[#0B2D31] border border-[#A5E8DF] dark:border-[#1D5A5C] p-2 text-center">
          <div className="text-[11px] font-display font-medium text-[#0B594F] dark:text-[#A7F3D0] truncate">
            اليوم
          </div>
          <div className="font-display text-[12px] font-medium text-[#047857] dark:text-[#6EE7B7] num-tabular mt-0.5 whitespace-nowrap">
            {formatDZD(totals.todayTotal)}
          </div>
          <div className="text-[10px] text-[#357A70] dark:text-[#7ACFD6] truncate">
            {totals.todayCount} عملية
          </div>
        </div>

        <div className="rounded-lg bg-[#E6F4FE] dark:bg-[#0B2638] border border-[#B0D8F5] dark:border-[#1D4E6E] p-2 text-center">
          <div className="text-[11px] font-display font-medium text-[#0B4D59] dark:text-[#BAE6FD] truncate">
            {formatMonthArabic(activeMonthKey)}
          </div>
          <div className="font-display text-[12px] font-medium text-[#0369A1] dark:text-[#7DD3FC] num-tabular mt-0.5 whitespace-nowrap">
            {formatDZD(totals.monthTotal)}
          </div>
          <div className="text-[10px] text-[#36708A] dark:text-[#8FBCC4] truncate">
            {totals.monthCount} عملية
          </div>
        </div>

        <div className="rounded-lg bg-[#FFF3E6] dark:bg-[#2F1E10] border border-[#FCD3AE] dark:border-[#6B3E1C] p-2 text-center">
          <div className="text-[11px] font-display font-medium text-[#9A3412] dark:text-[#FED7AA] truncate">
            العرض الحالي
          </div>
          <div className="font-display text-[12px] font-medium text-[#C2410C] dark:text-[#FDBA74] num-tabular mt-0.5 whitespace-nowrap">
            {formatDZD(totals.filteredTotal)}
          </div>
          <div className="text-[10px] text-[#A24B1F] dark:text-[#FDBA74]/80 truncate">
            {totals.filteredCount} · {periodLabel}
          </div>
        </div>
      </div>

      {/* Date Filter & Search Toolbar */}
      <div className="mockup-card rounded-lg p-2 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'today', label: 'اليوم' },
              { id: 'this_month', label: 'هذا الشهر' },
              { id: 'prev_month', label: 'الشهر السابق' },
              { id: 'exact_date', label: 'تاريخ محدد' },
              { id: 'range', label: 'من / إلى' },
              { id: 'all', label: 'الكل' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setPeriod(tab.id);
                setConfirmId(null);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-display font-bold whitespace-nowrap transition cursor-pointer ${
                period === tab.id
                  ? 'bg-teal-active text-white shadow-sm'
                  : 'bg-[#EEF8FA] dark:bg-[#11303C] text-[#0B4D59] dark:text-[#CBEBF0] hover:bg-[#DCF3F7] dark:hover:bg-[#174150]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {(period === 'exact_date' || period === 'range') && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#DCEFF3] dark:border-[#1B4250]">
            <Search className="w-4 h-4 text-[#0E8490] shrink-0" />
            {period === 'exact_date' ? (
              <>
                <label className="text-xs font-bold text-[#0B4D59] dark:text-[#CBEBF0]">
                  اختر التاريخ:
                </label>
                <input
                  type="date"
                  value={exactDate}
                  onChange={(e) => setExactDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#081F28] border border-[#BBE4EC] dark:border-[#1E4A59] text-xs font-bold text-[#0B3B46] dark:text-white"
                />
              </>
            ) : (
              <>
                <label className="text-xs font-bold text-[#0B4D59] dark:text-[#CBEBF0]">من:</label>
                <input
                  type="date"
                  value={rangeFrom}
                  onChange={(e) => setRangeFrom(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#081F28] border border-[#BBE4EC] dark:border-[#1E4A59] text-xs font-bold text-[#0B3B46] dark:text-white"
                />
                <label className="text-xs font-bold text-[#0B4D59] dark:text-[#CBEBF0]">إلى:</label>
                <input
                  type="date"
                  value={rangeTo}
                  onChange={(e) => setRangeTo(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#081F28] border border-[#BBE4EC] dark:border-[#1E4A59] text-xs font-bold text-[#0B3B46] dark:text-white"
                />
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setExactDate(todayKey);
                setRangeFrom(`${activeMonthKey}-01`);
                setRangeTo(todayKey);
                setPeriod('this_month');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/10 text-xs font-bold text-slate-600 dark:text-slate-200 hover:bg-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              إعادة ضبط
            </button>
          </div>
        )}
      </div>

      {/* Quick Smart Input Bar: Voice + Receipt Scan (OCR) + Reports/Export */}
      <div className="flex flex-wrap items-center gap-2">
        {voiceEnabled && (
          <button
            type="button"
            onClick={() => {
              if (voiceActive) {
                stopVoiceRecording();
              } else {
                void startVoiceRecording();
              }
            }}
            disabled={smartBusy && smartMode === 'scan'}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-display font-bold transition cursor-pointer disabled:opacity-60 border ${
              voiceActive
                ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600'
                : 'bg-[#F3ECFF] hover:bg-[#E7DCFC] dark:bg-[#21153A] dark:hover:bg-[#2D1D4F] text-[#5B21B6] dark:text-[#DDD6FE] border-[#D4C2FC] dark:border-[#492E7E]'
            }`}
          >
            {smartBusy && smartMode === 'voice' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : voiceActive ? (
              <Square className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
            <span>
              {smartBusy && smartMode === 'voice'
                ? 'جاري استخراج التاريخ والمبلغ...'
                : voiceActive
                ? 'إيقاف وتحليل الصوت'
                : 'تسجيل صوتي'}
            </span>
          </button>
        )}

        {scanEnabled && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={smartBusy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-display font-bold bg-[#E6F4FE] hover:bg-[#D4ECFC] dark:bg-[#0B2638] dark:hover:bg-[#10344A] text-[#0369A1] dark:text-[#7DD3FC] border border-[#B0D8F5] dark:border-[#1D4E6E] transition cursor-pointer disabled:opacity-60"
          >
            {smartBusy && smartMode === 'scan' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ScanLine className="w-4 h-4" />
            )}
            <span>
              {smartBusy && smartMode === 'scan' ? 'جاري مسح الفاتورة...' : 'مسح فاتورة (OCR)'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setArchivePreviewId(null);
            setArchivePreviewUrl(null);
            setArchiveOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white dark:bg-[#112228] text-[#28658A] dark:text-[#8FD1D6] border border-[#DCE6E9] dark:border-[#1E3B42] hover:bg-[#DDF6F5] transition cursor-pointer"
        >
          <FileImage className="w-4 h-4" strokeWidth={1.6} />
          <span>الأرشيف ({receipts.length})</span>
        </button>

        <div className="flex-1" />

        <button
          type="button"
          onClick={() => setShowReports((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-display font-bold border transition cursor-pointer ${
            showReports
              ? 'bg-teal-active text-white border-transparent'
              : 'bg-white dark:bg-[#0C232C] text-[#0B4D59] dark:text-[#CBEBF0] border-[#BBE4EC] dark:border-[#1E4A59] hover:bg-[#E7F8FA]'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>التقارير</span>
        </button>

        <button
          type="button"
          onClick={handleExportExcel}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-display font-bold bg-[#107C41] hover:bg-[#0E6A37] text-white transition cursor-pointer"
          title="تصدير ملف Excel"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span className="hidden sm:inline">Excel</span>
        </button>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-display font-bold bg-white dark:bg-[#0C232C] text-[#0B4D59] dark:text-[#CBEBF0] border border-[#BBE4EC] dark:border-[#1E4A59] hover:bg-[#E7F8FA] transition cursor-pointer"
          title="تصدير CSV"
        >
          <Download className="w-4 h-4" />
          <span className="hidden sm:inline">CSV</span>
        </button>

        <button
          type="button"
          onClick={handlePrintPdf}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-display font-bold bg-white dark:bg-[#0C232C] text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 transition cursor-pointer"
          title="طباعة / PDF"
        >
          <Printer className="w-4 h-4" />
          <span className="hidden sm:inline">طباعة / PDF</span>
        </button>
      </div>

      {/* Expandable Phone-Native Voice Quick Phrase Panel */}
      {voiceEnabled && voicePanelOpen && (
        <div className="rounded-lg bg-[#F6F1FF] dark:bg-[#1E1436] border border-[#D4C2FC] dark:border-[#492E7E] p-2 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[12px] font-display font-medium text-[#5B21B6] dark:text-[#DDD6FE]">
              {voiceActive ? (
                <MicOff className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              ) : (
                <Mic className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {voiceActive
                  ? 'جاري الاستماع من الهاتف... قل التاريخ والمبلغ (مثال: "اليوم 1500 دج")'
                  : 'يعمل من الهاتف مباشرة بدون إنترنت — اضغط ميكروفون لوحة المفاتيح أو اكتب الجملة'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (voiceActive) stopVoiceRecording();
                setVoicePanelOpen(false);
                setSmartError('');
              }}
              className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[#5B21B6] dark:text-[#DDD6FE] cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={voiceTextInput}
              onChange={(e) => setVoiceTextInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && voiceTextInput.trim()) {
                  sendVoiceToParser({ transcript: voiceTextInput.trim() });
                }
              }}
              placeholder="مثال: البارح ميتين ألف — أو اليوم 2500 دج"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0D1A2B] border border-[#D4C2FC] dark:border-[#5D3C9B] text-[12px] text-slate-900 dark:text-white"
            />
            <button
              type="button"
              disabled={!voiceTextInput.trim()}
              onClick={() => sendVoiceToParser({ transcript: voiceTextInput.trim() })}
              className="px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-[12px] font-display font-medium whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              استخراج
            </button>
          </div>
        </div>
      )}

      {/* Error banner for Voice / OCR */}
      {smartError && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs text-rose-700 dark:text-rose-200">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{smartError}</span>
          </div>
          <button
            type="button"
            onClick={() => setSmartError('')}
            className="p-0.5 hover:bg-rose-100 rounded cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Simple Daily Purchases Table */}
      <div className="mockup-card rounded-lg overflow-hidden">
        {/* Clean Card Header */}
        <div className="px-2.5 py-2 flex items-center justify-between gap-2 border-b border-[#DCEFF3] dark:border-[#1B4250]">
          <h2 className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white flex items-center gap-1.5 truncate">
            <CalendarDays className="w-3.5 h-3.5 text-[#0E8490] dark:text-[#5CD6DB] shrink-0" />
            <span className="truncate">المشتريات اليومية — {periodLabel}</span>
          </h2>
          <span className="text-[11px] font-medium text-[#4C7E8A] dark:text-[#98CAD2] shrink-0 whitespace-nowrap num-tabular">
            {filteredPurchases.length} عملية
          </span>
        </div>

        {/* Clean Table */}
        <div className="m-table-wrap overflow-x-auto">
          <table className="m-table w-full sm:min-w-[340px] border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#EBF6FA] dark:bg-[#10323F] text-[#0B4D59] dark:text-[#CBEBF0]">
                <th className="py-2.5 px-2.5 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-extrabold text-center w-[8%] sm:w-10">
                  #
                </th>
                <th className="py-2.5 px-3 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-extrabold text-center sm:whitespace-nowrap w-[37%] sm:w-[38%]">
                  التاريخ
                </th>
                <th className="py-2.5 px-3 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-extrabold text-center sm:whitespace-nowrap w-[31%] sm:w-[36%]">
                  المبلغ (دج)
                </th>
                <th className="py-2.5 px-3 border-b border-[#C5E4EC] dark:border-[#1F4A59] font-display font-extrabold text-center sm:whitespace-nowrap w-[24%] sm:w-[26%]">
                  تعديل / حذف
                </th>
              </tr>
            </thead>

            <tbody>
              {filteredPurchases.length > 0 ? (
                filteredPurchases.map((item, idx) => {
                  const isEditing = editingId === item.id;
                  const isConfirming = confirmId === item.id;

                  if (isEditing) {
                    return (
                      <tr key={item.id} className="bg-sky-50/80 dark:bg-sky-950/35">
                        <td className="py-2 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center text-sky-700 dark:text-sky-300 font-bold num-tabular">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-1 sm:px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center align-middle">
                          <input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="w-full min-w-0 sm:max-w-[165px] px-1 sm:px-2 py-1.5 rounded-lg bg-white dark:bg-[#0A1626] border border-sky-500 text-[11px] sm:text-sm font-bold text-slate-900 dark:text-white text-center"
                          />
                        </td>
                        <td className="py-2 px-1 sm:px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center align-middle">
                          <input
                            ref={editAmountRef}
                            type="number"
                            min="1"
                            step="any"
                            required
                            inputMode="decimal"
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveEdit();
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            placeholder="المبلغ (دج)"
                            className="w-full min-w-0 sm:max-w-[155px] px-1.5 sm:px-2 py-1.5 rounded-lg bg-white dark:bg-[#0A1626] border border-sky-500 text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white text-center num-tabular"
                          />
                        </td>
                        <td className="py-2 px-1 sm:px-2 border-b border-[#D4EBF0] dark:border-[#1C414F] text-center align-middle">
                          <div className="flex items-center justify-center gap-1 max-sm:gap-0.5">
                            <button
                              type="button"
                              onClick={handleSaveEdit}
                              className="m-table-btn w-8 h-8 rounded-lg bg-[#0E8490] hover:bg-[#0B6B7C] text-white flex items-center justify-center shrink-0 cursor-pointer"
                              aria-label="حفظ التعديل"
                              title="حفظ"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="m-table-btn w-8 h-8 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                              aria-label="إلغاء التعديل"
                              title="إلغاء"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={item.id}
                      className="bg-white/80 dark:bg-[#0B232C] even:bg-[#F5FBFD] dark:even:bg-[#0E2B35] hover:bg-[#E5F6F9] dark:hover:bg-[#133846] transition-colors"
                    >
                      <td className="py-2.5 px-2.5 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center font-bold num-tabular text-[#0B5A68] dark:text-[#98CAD2]">
                        {idx + 1}
                      </td>

                      <td className="py-2 sm:py-2.5 px-1.5 sm:px-3 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center">
                        <span className="text-slate-900 dark:text-slate-100 font-display text-xs sm:text-sm font-bold num-tabular whitespace-nowrap">
                          <span dir="ltr">{formatSlashDate(item.date)}</span>
                        </span>
                      </td>

                      <td className="py-2 sm:py-2.5 px-1.5 sm:px-3 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center">
                        <span className="font-display text-xs sm:text-base font-extrabold num-tabular whitespace-nowrap text-slate-900 dark:text-white">
                          {formatPlainDZD(item.amount)}
                        </span>
                      </td>

                      <td className="py-1.5 sm:py-2 px-1 sm:px-2 border-b border-[#D4EBF0] dark:border-[#1C414F] text-center">
                        {isConfirming ? (
                          <div className="inline-flex max-sm:flex-col items-center justify-center gap-1 max-sm:gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              className="m-table-confirm-btn px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] sm:text-xs font-display font-bold cursor-pointer"
                            >
                              تأكيد
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmId(null)}
                              className="m-table-confirm-btn px-2 py-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] sm:text-xs font-display font-bold cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-center gap-1 max-sm:gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(item)}
                              className="m-table-btn inline-flex items-center justify-center w-8 h-7 sm:w-9 sm:h-8 rounded bg-sky-50 hover:bg-sky-600 text-sky-700 hover:text-white dark:bg-sky-950/50 dark:hover:bg-sky-600 dark:text-sky-300 transition cursor-pointer"
                              aria-label="تعديل العملية"
                              title="تعديل التاريخ والمبلغ"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmId(item.id)}
                              className="m-table-btn inline-flex items-center justify-center w-8 h-7 sm:w-9 sm:h-8 rounded bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white dark:bg-rose-950/50 dark:hover:bg-rose-600 dark:text-rose-300 transition cursor-pointer"
                              aria-label="حذف العملية"
                              title="حذف"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                !addingRow && (
                  <tr className="bg-white/80 dark:bg-[#0B232C]">
                    <td
                      colSpan={4}
                      className="py-8 px-4 border-b border-[#D4EBF0] dark:border-[#1C414F] text-center text-xs sm:text-sm font-display font-semibold text-[#4C7E8A] dark:text-[#8FBCC4]"
                    >
                      لا توجد مشتريات مسجلة في هذه الفترة. اضغط على «إضافة عملية شراء» للبدء.
                    </td>
                  </tr>
                )
              )}

              {/* Inline Add Row (ONLY Date + Amount) */}
              {addingRow && (
                <tr className="bg-[#E8F9F0]/70 dark:bg-emerald-950/35">
                  <td className="py-2 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center text-[#0E8490] dark:text-emerald-400 font-bold num-tabular">
                    {filteredPurchases.length + 1}
                  </td>
                  <td className="py-2 px-1 sm:px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center align-middle">
                    <input
                      type="date"
                      value={newDate}
                      onChange={(e) => setNewDate(e.target.value)}
                      className="w-full min-w-0 sm:max-w-[165px] px-1 sm:px-2 py-1.5 rounded-lg bg-white dark:bg-[#0A1626] border border-[#0E8490]/70 text-[11px] sm:text-sm font-bold text-slate-900 dark:text-white text-center"
                    />
                  </td>
                  <td className="py-2 px-1 sm:px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center align-middle">
                    <input
                      ref={newAmountRef}
                      type="number"
                      min="1"
                      step="any"
                      required
                      inputMode="decimal"
                      value={newAmount}
                      onChange={(e) => setNewAmount(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveNew();
                        if (e.key === 'Escape') setAddingRow(false);
                      }}
                      placeholder="المبلغ (دج)"
                      className="w-full min-w-0 sm:max-w-[155px] px-1.5 sm:px-2 py-1.5 rounded-lg bg-white dark:bg-[#0A1626] border border-[#0E8490] text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white text-center num-tabular"
                    />
                  </td>
                  <td className="py-2 px-1 sm:px-2 border-b border-[#D4EBF0] dark:border-[#1C414F] text-center align-middle">
                    <div className="flex items-center justify-center gap-1 max-sm:gap-0.5">
                      <button
                        type="button"
                        onClick={handleSaveNew}
                        className="m-table-btn w-8 h-8 rounded-lg bg-[#0E8490] hover:bg-[#0B6B7C] text-white flex items-center justify-center shrink-0 cursor-pointer"
                        aria-label="حفظ عملية الشراء"
                        title="حفظ"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingRow(false)}
                        className="m-table-btn w-8 h-8 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                        aria-label="إلغاء"
                        title="إلغاء"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Simple Total Bar + Add Button */}
        <div className="p-2 bg-white/70 dark:bg-[#0B232C] space-y-2">
          <div className="rounded-lg bg-[#E3F6EA] dark:bg-[#0F3328] border border-[#A6DEC0] dark:border-[#215C44] py-1.5 px-3 flex items-center justify-center gap-2 text-[12px] font-display font-medium text-[#0B3B46] dark:text-[#D1FAE5]">
            <span>المجموع الكلي ({filteredPurchases.length}) :</span>
            <span className="num-tabular text-[#065F46] dark:text-[#6EE7B7]">
              {formatPlainDZD(totals.filteredTotal)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleStartAdd}
            className="w-full py-2 rounded-lg bg-teal-active hover:opacity-95 active:scale-[0.99] text-white font-display text-[12px] font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            إضافة عملية شراء
          </button>
        </div>
      </div>

      {/* Expandable Daily & Monthly Reports Section */}
      {showReports && (
        <div className="space-y-2">
          {/* Daily Totals Chart */}
          <div className="mockup-card rounded-lg p-2 sm:p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-[#0E8490]" />
                تقرير المشتريات اليومية ({periodLabel})
              </h3>
              <span className="text-[11px] font-medium text-[#0B5A68] dark:text-[#98CAD2] num-tabular">
                {dailySummary.length} يوم
              </span>
            </div>

            {dailySummary.length > 0 ? (
              <div className="h-56 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dailySummary.map((d) => ({
                      day: d.date.slice(5),
                      المجموع: Math.round(d.total),
                    }))}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.3} />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={52} />
                    <Tooltip
                      formatter={(val) => formatDZD(Number(val))}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #BCE4EC',
                        direction: 'rtl',
                        textAlign: 'right',
                        fontFamily: 'IBM Plex Sans Arabic, Inter, sans-serif',
                      }}
                    />
                    <Bar dataKey="المجموع" fill="#0E8490" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-center text-xs text-slate-500 py-6">
                لا توجد بيانات لعرض الرسم البياني في هذه الفترة.
              </p>
            )}
          </div>

          {/* Monthly Totals Table */}
          <div className="mockup-card rounded-lg overflow-hidden">
            <div className="px-2.5 py-2 border-b border-[#DCEFF3] dark:border-[#1B4250] flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#0E8490]" />
              <h3 className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white">
                ملخص المجاميع الشهرية للمشتريات اليومية
              </h3>
            </div>
            <div className="m-table-wrap overflow-x-auto">
              <table className="m-table w-full text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-[#EBF6FA] dark:bg-[#10323F] text-[#0B4D59] dark:text-[#CBEBF0]">
                    <th className="py-2 px-3 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] text-center font-extrabold w-[38%] sm:w-auto">
                      الشهر
                    </th>
                    <th className="py-2 px-3 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] text-center font-extrabold w-[22%] sm:w-auto">
                      عدد العمليات
                    </th>
                    <th className="py-2 px-3 border-b border-[#C5E4EC] dark:border-[#1F4A59] text-center font-extrabold w-[40%] sm:w-auto">
                      المجموع الشهري
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {monthlySummary.length > 0 ? (
                    monthlySummary.map((m) => (
                      <tr
                        key={m.monthKey}
                        className="bg-white/80 dark:bg-[#0B232C] even:bg-[#F5FBFD] dark:even:bg-[#0E2B35]"
                      >
                        <td className="py-2 px-3 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center font-bold">
                          {formatMonthArabic(m.monthKey)}
                        </td>
                        <td className="py-2 px-3 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center num-tabular">
                          {m.count}
                        </td>
                        <td className="py-2 px-3 border-b border-[#D4EBF0] dark:border-[#1C414F] text-center font-extrabold num-tabular text-[#047857] dark:text-[#6EE7B7]">
                          {formatDZD(m.total)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-slate-400">
                        لا توجد سجلات شهرية بعد.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Review & Confirm Modal for Voice & Receipt OCR (STRICTLY Date + Amount ONLY) */}
      {reviewDraft && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleConfirmReviewDraft(e)}
            className="w-full sm:max-w-md bg-white dark:bg-[#0C232C] rounded-t-3xl sm:rounded-3xl border border-[#BBE4EC] dark:border-[#1E4A59] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 bg-brand-hero text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {reviewDraft.source === 'voice' ? (
                  <Mic className="w-5 h-5" />
                ) : (
                  <ScanLine className="w-5 h-5" />
                )}
                <h3 className="font-display text-base font-extrabold">
                  مراجعة قبل الحفظ ({reviewDraft.source === 'voice' ? 'تسجيل صوتي' : 'مسح فاتورة'})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewDraft(null)}
                className="p-1.5 rounded-xl hover:bg-white/15 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {reviewDraft.transcript && (
                <div className="p-3 rounded-xl bg-[#F3ECFF] dark:bg-[#21153A] text-xs text-[#5B21B6] dark:text-[#DDD6FE]">
                  <span className="font-bold">النص المسموع: </span>
                  {reviewDraft.transcript}
                </div>
              )}

              {reviewDraft.offlineFallback && (
                <div className="p-2.5 rounded-xl bg-[#FEF3C7] dark:bg-[#35260C] text-[11px] text-[#92400E] dark:text-[#FDE68A]">
                  تم العمل دون إنترنت — يرجى التحقق من التاريخ والمبلغ يدوياً قبل الحفظ.
                </div>
              )}

              {reviewDraft.previewUrl && (
                <div className="space-y-2">
                  <div className="rounded-xl overflow-hidden border border-[#CBEBF0] dark:border-[#1E4A59] bg-slate-50 dark:bg-[#081F28] max-h-44 flex items-center justify-center">
                    <img
                      src={reviewDraft.previewUrl}
                      alt="صورة الفاتورة للمراجعة"
                      referrerPolicy="no-referrer"
                      className="max-h-44 w-auto object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleAdjustDraftImage({ rotate: true })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F5F9FA] dark:bg-[#0B171B] border border-[#DCE6E9] dark:border-[#1E3B42] text-[11px] text-[#243B53] dark:text-white cursor-pointer"
                    >
                      <RotateCw className="w-3 h-3 text-[#159B9B]" />
                      تدوير 90°
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAdjustDraftImage({ toggleContrast: true })}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer ${
                        reviewDraft.highContrast
                          ? 'bg-[#159B9B] text-white border-[#159B9B]'
                          : 'bg-[#F5F9FA] dark:bg-[#0B171B] border-[#DCE6E9] dark:border-[#1E3B42] text-[#243B53] dark:text-white'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      تحسين التباين
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#047857] dark:text-[#6EE7B7]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>يرجى مراجعة التاريخ والمبلغ وتعديلهما عند الحاجة قبل تأكيد الحفظ:</span>
              </div>

              <div>
                <label className="block text-xs font-display font-bold text-[#0B4D59] dark:text-[#CBEBF0] mb-1.5">
                  التاريخ *
                </label>
                <input
                  type="date"
                  required
                  value={reviewDraft.date}
                  onChange={(e) =>
                    setReviewDraft((prev) => (prev ? { ...prev, date: e.target.value } : null))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4FCFD] dark:bg-[#081F28] border border-[#BBE4EC] dark:border-[#1E4A59] text-sm font-bold text-[#0B3B46] dark:text-white text-center"
                />
              </div>

              <div>
                <label className="block text-xs font-display font-bold text-[#0B4D59] dark:text-[#CBEBF0] mb-1.5">
                  المبلغ (دج) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  inputMode="decimal"
                  value={reviewDraft.amount}
                  onChange={(e) =>
                    setReviewDraft((prev) => (prev ? { ...prev, amount: e.target.value } : null))
                  }
                  placeholder="أدخل المبلغ بالدينار الجزائري"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4FCFD] dark:bg-[#081F28] border border-[#0E8490] text-base font-extrabold text-[#0B3B46] dark:text-white text-center num-tabular"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-xl bg-[#107C41] hover:bg-[#0E6A37] text-white font-display font-extrabold text-sm cursor-pointer"
                >
                  تأكيد وحفظ الشراء
                </button>
                <button
                  type="button"
                  onClick={() => setReviewDraft(null)}
                  className="px-5 py-3 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 font-display font-bold text-sm cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Searchable Offline Receipt Archive Modal */}
      {archiveOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3"
          onClick={() => setArchiveOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#112228] rounded-2xl border border-[#DCE6E9] dark:border-[#1E3B42] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#159B9B] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium">
                <FileImage className="w-4 h-4" strokeWidth={1.6} />
                أرشيف الفواتير المحفوظة ({receipts.length})
              </div>
              <button
                type="button"
                onClick={() => setArchiveOpen(false)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F5F9FA] dark:bg-[#0B171B] border border-[#DCE6E9] dark:border-[#1E3B42]">
                <Search className="w-4 h-4 text-[#159B9B] shrink-0" />
                <input
                  type="text"
                  value={archiveQuery}
                  onChange={(e) => setArchiveQuery(e.target.value)}
                  placeholder="ابحث بالتاريخ أو المبلغ..."
                  className="flex-1 bg-transparent text-xs text-[#243B53] dark:text-white focus:outline-none"
                />
              </div>

              {archivePreviewId ? (
                <div className="space-y-3">
                  <div className="rounded-xl overflow-hidden border border-[#DCE6E9] dark:border-[#1E3B42] bg-[#F5F9FA] dark:bg-[#0B171B] flex items-center justify-center max-h-72">
                    {archivePreviewUrl ? (
                      <img
                        src={archivePreviewUrl}
                        alt="فاتورة مؤرشفة"
                        className="max-h-72 w-auto object-contain"
                      />
                    ) : (
                      <span className="py-10 text-xs text-[#627D98]">
                        لا تتوفر صورة محفوظة لهذا السجل.
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setArchivePreviewId(null);
                        setArchivePreviewUrl(null);
                      }}
                      className="flex-1 py-2 rounded-xl bg-[#F5F9FA] dark:bg-[#0B171B] border border-[#DCE6E9] dark:border-[#1E3B42] text-xs cursor-pointer"
                    >
                      رجوع للقائمة
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteArchivedReceipt(archivePreviewId)}
                      className="px-4 py-2 rounded-xl bg-[#FEE2E2] text-[#E5484D] text-xs font-medium cursor-pointer"
                    >
                      حذف من الأرشيف
                    </button>
                  </div>
                </div>
              ) : filteredArchive.length === 0 ? (
                <div className="py-10 text-center text-xs font-light text-[#627D98]">
                  لا توجد فواتير مؤرشفة مطابقة.
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto space-y-1.5">
                  {filteredArchive.map((rc) => (
                    <button
                      key={rc.id}
                      type="button"
                      onClick={() => void handleOpenArchiveReceipt(rc.id)}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#F5F9FA] dark:bg-[#0B171B] hover:bg-[#DDF6F5] dark:hover:bg-[#143B40] transition text-start cursor-pointer"
                    >
                      <span className="flex items-center gap-2 text-xs text-[#243B53] dark:text-white">
                        <FileImage className="w-4 h-4 text-[#159B9B]" />
                        <span className="num-tabular">{formatSlashDate(rc.date)}</span>
                      </span>
                      <span className="text-xs font-medium num-tabular text-[#159B9B]">
                        {formatPlainDZD(rc.amount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Dedicated A4 RTL Printable Report Portal */}
      {isPrinting &&
        createPortal(
          <div className="pdf-print-portal p-6 text-slate-900 bg-white" dir="rtl">
            <div className="border-b-2 border-[#0E8490] pb-3 mb-5 flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-extrabold text-[#0B6B7C]">
                  ميزانيتي — تقرير المشتريات اليومية
                </h1>
                <p className="text-xs text-slate-600 mt-1">
                  الفترة: {periodLabel} · تاريخ الإصدار: {formatSlashDate(todayKey)}
                  {profile?.fullName ? ` · ${profile.fullName}` : ''}
                </p>
              </div>
              <div className="text-left text-xs text-slate-600">
                <div>مجموع اليوم: {formatPlainDZD(totals.todayTotal)}</div>
                <div>
                  مجموع {formatMonthArabic(activeMonthKey)}: {formatPlainDZD(totals.monthTotal)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 mb-5 text-center">
              <div className="border border-slate-300 rounded-lg p-3">
                <div className="text-xs text-slate-600">مجموع اليوم</div>
                <div className="text-lg font-extrabold num-tabular">
                  {formatPlainDZD(totals.todayTotal)}
                </div>
              </div>
              <div className="border border-slate-300 rounded-lg p-3">
                <div className="text-xs text-slate-600">
                  مجموع {formatMonthArabic(activeMonthKey)}
                </div>
                <div className="text-lg font-extrabold num-tabular">
                  {formatPlainDZD(totals.monthTotal)}
                </div>
              </div>
              <div className="border border-slate-300 rounded-lg p-3 bg-slate-50">
                <div className="text-xs text-slate-600">إجمالي الفترة ({totals.filteredCount})</div>
                <div className="text-lg font-extrabold num-tabular text-[#0B6B7C]">
                  {formatPlainDZD(totals.filteredTotal)}
                </div>
              </div>
            </div>

            <div className="pdf-section mb-6">
              <h2 className="text-sm font-extrabold mb-2 text-[#0B6B7C]">
                سجل المشتريات التفصيلي
              </h2>
              <table className="pdf-table w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 py-2 px-2 text-center w-12">#</th>
                    <th className="border border-slate-300 py-2 px-3 text-center">التاريخ</th>
                    <th className="border border-slate-300 py-2 px-3 text-center">المبلغ (دج)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPurchases.map((p, idx) => (
                    <tr key={p.id}>
                      <td className="border border-slate-300 py-1.5 px-2 text-center num-tabular">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-3 text-center num-tabular">
                        <span dir="ltr">{formatSlashDate(p.date)}</span>
                      </td>
                      <td className="border border-slate-300 py-1.5 px-3 text-center font-bold num-tabular">
                        {formatPlainDZD(p.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-emerald-50 font-extrabold">
                    <td colSpan={2} className="border border-slate-300 py-2 px-3 text-center">
                      المجموع الكلي ({filteredPurchases.length} عملية)
                    </td>
                    <td className="border border-slate-300 py-2 px-3 text-center num-tabular">
                      {formatPlainDZD(totals.filteredTotal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {dailySummary.length > 0 && (
              <div className="pdf-section">
                <h2 className="text-sm font-extrabold mb-2 text-[#0B6B7C]">
                  المجاميع حسب اليوم
                </h2>
                <table className="pdf-table w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-300 py-1.5 px-3 text-center">التاريخ</th>
                      <th className="border border-slate-300 py-1.5 px-3 text-center">
                        عدد العمليات
                      </th>
                      <th className="border border-slate-300 py-1.5 px-3 text-center">
                        المجموع اليومي
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {dailySummary.map((d) => (
                      <tr key={d.date}>
                        <td className="border border-slate-300 py-1.5 px-3 text-center num-tabular">
                          <span dir="ltr">{formatSlashDate(d.date)}</span>
                        </td>
                        <td className="border border-slate-300 py-1.5 px-3 text-center num-tabular">
                          {d.count}
                        </td>
                        <td className="border border-slate-300 py-1.5 px-3 text-center font-bold num-tabular">
                          {formatPlainDZD(d.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
