# ميزانيتي — Mizaniyati

> تطبيق مالي شخصي متكامل لإدارة الراتب الشهري والمصاريف والديون اليومية والسداد وترحيل الأرصدة بين الأشهر بالدينار الجزائري (DZD).

[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![PWA](https://img.shields.io/badge/PWA-Offline%20First-5A0FC8?logo=pwa&logoColor=white)](https://web.dev/progressive-web-apps/)
[![Firebase](https://img.shields.io/badge/Firebase-13-FFCA28?logo=firebase&logoColor=black)](https://firebase.google.com)

**العربية** · [English](#english)

---

## نظرة عامة

«ميزانيتي» تطبيق ويب تقدّمي (PWA) يعمل **دون اتصال بالكامل**، مصمّم للعائلات والأفراد في الجزائر لتتبّع:

- الراتب الشهري وتاريخ القبض وهدف الادّخار.
- الديون اليومية لدى المحلات (خضار، فواكه، صيدلية، مواد غذائية، ألبان، لحوم، ملابس، وقود، مكتبة…).
- السدادات الجزئية والكلية، والمصاريف النقدية.
- ترحيل الأرصدة المتبقية بين الأشهر مع الحفاظ على التاريخ الأصلي للدين.
- المشتريات اليومية/الشهرية المستقلة عن المحلات والميزانية.
- التقارير والرسوم البيانية وتصدير Excel وطباعة التقارير.

الواجهة عربية **RTL** أولاً، مع دعم كامل للفرنسية والإنجليزية (LTR) وتبديل فوري للغة والاتجاه.

## المميزات

| المميزة | الوصف |
|---|---|
| 📊 لوحة تحكم | ملخص الراتب والمصاريف والديون، منتقي الشهر (آخر 12 شهراً)، آخر العمليات، شارة حالة الاتصال |
| 🏪 المحلات | إدارة المحلات وسقف الدين لكل محل، تفاصيل المحل وسجل عملياته |
| 💳 الديون | بطاقات ديون، ديون شهرية، ديون خارجية — مع حالة (غير مسدد / جزئي / مسدد) |
| 💵 السداد | جدول مدفوعات كامل يظهر على الجوال وسطح المكتب |
| 🛒 المشتريات | قسم مستقل تماماً: تاريخ + مبلغ + ملاحظة فقط، مجموع يومي وشهري |
| 🔁 الترحيل | ترحيل الأرصدة بين الأشهر دون فقدان التاريخ الأصلي |
| 📈 الميزانية والتقارير | ميزانية شهرية، تقارير ورسوم (Recharts)، تصدير Excel، طباعة PDF |
| 🔔 الإشعارات | تنبيهات سقف الدين (70% / 85% / 100%)، الديون المتأخرة، يوم القبض، الترحيل |
| 🗑️ سلة المحذوفات | حذف ناعم قابل للاسترجاع — الاستعادة تعيد حساب الأرصدة والإجماليات |
| 🔒 قفل PIN | PIN مملّح (PBKDF2) مع تأكيد، وقفل تلقائي بعد 5 دقائق خمول |
| 🎙️ إدخال صوتي محلي | Whisper ONNX داخل المتصفح (دون إنترنت) + محلل دارجة/عربية/فرنسية/إنجليزية |
| 📷 قراءة الإيصالات OCR | Tesseract.js محلي (عربي/فرنسي/إنجليزي) — استخراج المبلغ والتاريخ والمتجر |
| 🌐 ثلاث لغات | العربية (RTL) / الفرنسية / الإنجليزية — 773 مدخل ترجمة |
| 🌙 الوضع الليلي | وضع ليلي كامل + اختيار حجم الخط |
| 📱 PWA دون إنترنت | تثبيت على الجوال، App Shell مُقدَّم، Service Worker، عمل كامل دون اتصال |
| 💾 نسخ احتياطي | تصدير/استيراد JSON مع تحقق وتأكيد قبل الاستعادة |

> **الخصوصية:** كل البيانات محلية أولاً في `localStorage` (`mizaniyati_local_db_v1`). الصوت والصور لا تُرسل لأي خادم — المعالجة تتم على الجهاز. المزامنة السحابية (Firebase) اختيارية ومعطّلة افتراضياً.

## التقنيات

| الطبقة | التقنية |
|---|---|
| الواجهة | React 19 + TypeScript + Vite 8 |
| التنسيق | Tailwind CSS 4 + Lucide icons |
| الرسوم | Recharts |
| التصدير | write-excel-file (Excel) |
| الخطوط | IBM Plex Sans Arabic + Inter (محلية عبر `@fontsource`) |
| الصوت المحلي | `@huggingface/transformers` + `sts-whisper-base` (Whisper base ONNX) |
| OCR المحلي | `tesseract.js` v7 + بيانات `ara` / `fra` / `eng` |
| PWA | `vite-plugin-pwa` (Workbox) |
| الخادم | Express 4 + `tsx` (نقطة دخول `server.ts`) |
| السحابة (اختياري) | Firebase 13 (Auth + Firestore) + Gemini API للتحليل الصوتي السحابي |
| الذكاء الاصطناعي | `@google/genai` (اختياري — Fallback سحابي بموافقة صريحة فقط) |

## المتطلبات

- [Node.js](https://nodejs.org) 20+ (أو 22 LTS)
- `npm` أو `bun`

## البدء السريع

```bash
# 1) تثبيت التبعيات
npm install

# 2) نسخ أصول العمل دون اتصال (Whisper + OCR) إلى public/
npm run assets:offline

# 3) تشغيل وضع التطوير (الخادم + Vite على المنفذ 3000)
npm run dev
```

ثم افتح: http://localhost:3000

> الأصول الثقيلة (`public/models/` ~78MB + `public/ort/` ~83MB + `public/tesseract/` ~25MB) غير مُرقّمة في Git — تُعاد إنتاجها بالأمر `npm run assets:offline`. بدونها يعمل التطبيق بالكامل عدا الصوت المحلي وOCR.

### أوامر أخرى

| الأمر | الوصف |
|---|---|
| `npm run dev` | تشغيل الخادم + Vite في وضع التطوير |
| `npm run build` | بناء النسخة الإنتاجية إلى `dist/` |
| `npm run start` | تشغيل نسخة الإنتاج عبر `server.ts` |
| `npm run preview` | معاينة البناء الإنتاجي |
| `npm run android:sync` | بناء الواجهة ونسخها إلى مشروع أندرويد في `android/` |
| `npm run lint` | فحص TypeScript (`tsc --noEmit`) |
| `npm run clean` | حذف `dist/` و `server.js` |
| `npm run assets:offline` | نسخ ملفات Whisper/ORT/Tesseract من `node_modules` إلى `public/` |

## تطبيق أندرويد (APK)

رابط التحميل المباشر: [mizaniyati.apk](https://github.com/snv14/-/releases/latest/download/mizaniyati.apk)

يُبنى تلقائياً عبر GitHub Actions (`.github/workflows/android-apk.yml`) عند كل دفع إلى `main`.
ينشر كل بناء كوسم `v<versionCode>` (مثلاً `v42`)، ويُستخدم هذا الوسم لمقارنة `versionCode`
المثبت وتحقق التطبيق التلقائي من التحديثات. يمكن أيضاً استخدام وسم دلالي مثل `v3.1.1` لمقارنة `versionName`.
لتثبيت التحديثات فوق النسخة السابقة دون حذفها، أضف مفتاح توقيع دائماً في أسرار المستودع:
`ANDROID_KEYSTORE_BASE64` و`ANDROID_KEYSTORE_PASSWORD` و`ANDROID_KEY_ALIAS`.

## متغيرات البيئة

انسخ `.env.example` إلى `.env` وعدّل حسب الحاجة:

```env
PORT=3000
NODE_ENV=development
GEMINI_API_KEY=          # اختياري — للتحليل الصوتي السحابي فقط
DISABLE_HMR=false        # true لتعطيل Vite HMR في بيئات الاستضافة
```

| المتغير | الافتراضي | الوصف |
|---|---|---|
| `PORT` | `3000` | منفذ الخادم |
| `GEMINI_API_KEY` | — | مفتاح Gemini (جانب الخادم فقط). بدونه يعمل المسار المحلي بالكامل |
| `DISABLE_HMR` | `false` | تعطيل التحديث الساخن ومراقبة الملفات |

## بنية المشروع

```
.
├── index.html                  # نقطة دخول HTML (عربي RTL + PWA meta)
├── server.ts                   # خادم Express + API + تقديم الملفات الثابتة
├── vite.config.ts              # إعداد Vite + Tailwind + PWA (Workbox)
├── firebase-applet-config.json # إعداد Firebase (اختياري)
├── firebase-blueprint.json     # مخطط كيانات Firestore
├── firestore.rules             # قواعد أمان Firestore
├── scripts/
│   └── fetch-offline-assets.mjs # نسخ أصول Whisper/OCR إلى public/
├── public/                     # ملفات ثابتة (أيقونات PWA، أصول دون اتصال)
├── docs/
│   ├── PLAN.md                 # خطة التطوير (11 مرحلة)
│   └── DELIVERY.md             # تقرير التسليم ونتائج الاختبار
└── src/
    ├── App.tsx                 # موجّه الصفحات + قفل PIN + الإعداد
    ├── main.tsx                # نقطة دخول React
    ├── index.css               # Tailwind + ألوان الهوية + الخطوط
    ├── types/finance.ts        # أنواع البيانات (محل، دين، عملية، مشتريات…)
    ├── contexts/AppContext.tsx # حالة التطبيق العامة
    ├── i18n/                   # نظام الترجمة (773 مدخلاً ع/FR/EN)
    ├── lib/
    │   ├── localDb.ts          # قاعدة البيانات المحلية (localStorage)
    │   ├── db.ts               # طبقة Firebase (اختيارية)
    │   ├── firebase.ts         # تهيئة Firebase
    │   ├── calculations.ts     # حسابات الميزانية والديون وPIN
    │   ├── voice/              # Whisper محلي + محلل الدارجة
    │   └── ocr/                # Tesseract OCR + استخراج الحقول
    ├── components/             # AppShell، النوافذ، شاشة القفل، البحث…
    ├── pages/                  # 17 صفحة (لوحة، محلات، ديون، تقارير…)
    └── hooks/                  # حالة الاتصال، تثبيت PWA
```

## واجهة برمجة التطبيقات (API)

الخادم (`server.ts`) يقدّم الواجهة الأمامية ويوفّر نقاط نهاية اختيارية للتحليل السحابي:

| المسار | الطريقة | الوصف |
|---|---|---|
| `/api/health` | `GET` | فحص صحة الخادم |
| `/api/voice/parse` | `POST` | تحليل صوتي سحابي (Gemini) — اختياري |
| `/api/daily-purchases/parse-voice` | `POST` | تحليل صوتي للمشتريات — اختياري |
| `/api/daily-purchases/parse-receipt` | `POST` | تحليل إيصال سحابي — اختياري |

> المسارات المحلية (Whisper + Tesseract) لا تحتاج أي خادم — تعمل داخل المتصفح.

## كيف تعمل المزايا الذكية

### 🎙️ الإدخال الصوتي

1. زر «صوت» في نافذة العملية → إذن الميكروفون → تسجيل.
2. **محلي أولاً:** تحويل WAV إلى 16kHz → Whisper base ONNX داخل المتصفح → نص.
3. **محلّل الدارجة** (`parseDarija`): كلمات المبالغ العربية (مية/ميتين/ألف/مليون…) + نوع العملية + المتجر + التاريخ → مسودة تُعبّئ تلقائياً.
4. **Fallback سحابي** (Gemini) فقط بعد موافقة صريحة محفوظة — وبدون إنترنت يُعرض بديل «إدخال نصي».

### 📷 قراءة الإيصالات (OCR)

1. زر الكاميرا (الرئيسية أو داخل النافذة) → اختيار صورة.
2. Tesseract.js v7 مع `ara+fra+eng` من ملفات محلية (بدون CDN).
3. `extractReceiptFields`: المبلغ + التاريخ + اسم المتجر → ملء النموذج.

### 📱 العمل دون اتصال

- PWA: تثبيت على الجوال، App Shell مُقدَّم (43 ملفاً) + Service Worker.
- ملفات الموديلات/الخطوط تُخزَّن `CacheFirst` عند أول استخدام.
- كل البيانات في `localStorage` — لا انتظار شبكة.
- شريط صادق: «وضع دون اتصال — يتم حفظ بياناتك محلياً على هذا الجهاز».

## النشر

```bash
npm run build   # ينتج dist/
npm run start   # يشغّل server.ts (يقدّم dist/ + API)
```

أي استضافة ثابتة تدعم Node.js تصلح. حجم النشر ~220MB بسبب الموديلات المحلية (قابلة للتقليص بحذف `public/models|ort|tesseract` إن لم تكن المزايا الصوتية مطلوبة).

## الوثائق

- [خطة التطوير](docs/PLAN.md) — 11 مرحلة ومبادئ التصميم.
- [تقرير التسليم](docs/DELIVERY.md) — ما تم تسليمه ونتائج الاختبار (Playwright/Chromium).

## ملاحظات

- العملة: الدينار الجزائري (DZD) فقط.
- التاريخ المرجعي للبيانات: `activeMonthKey` بصيغة `YYYY-MM`.
- لا يوجد نظام دخول/مزامنة افتراضي — النسخ الاحتياطي يدوي (تصدير/استيراد JSON من الإعدادات).

---

<a id="english"></a>

## English

**Mizaniyati** is a personal finance PWA for managing monthly salary, daily shop debts, payments, and balance rollovers in Algerian Dinar (DZD). Arabic RTL first, with full French/English (LTR) support.

### Features

- Dashboard with monthly summary, month picker, and recent activity
- Shops & debt tracking (debt cards, monthly debts, external debts)
- Payments, budget, reports (Recharts), Excel export, printable reports
- Independent daily/monthly purchases log
- Balance rollover between months (preserves original debt date)
- Soft-delete trash with restore
- Salted PIN lock (PBKDF2) with auto-lock after 5 minutes
- **On-device voice input:** Whisper ONNX in-browser + Darija/Arabic/French/English parser
- **On-device receipt OCR:** Tesseract.js (ara/fra/eng) — amount, date, store extraction
- Trilingual UI (ar/fr/en), dark mode, offline-first PWA
- Local-first storage (`localStorage`) — audio & images never leave the device

### Quick Start

```bash
npm install
npm run assets:offline   # copies Whisper/OCR assets (~186MB, git-ignored) into public/
npm run dev              # http://localhost:3000
```

### Scripts

| Command | Description |
|---|---|
| `npm run dev` | Dev server (Express + Vite) |
| `npm run build` | Production build to `dist/` |
| `npm run start` | Serve production build |
| `npm run lint` | TypeScript check (`tsc --noEmit`) |
| `npm run assets:offline` | Copy offline ML/OCR assets to `public/` |

### Environment

Copy `.env.example` to `.env`. `GEMINI_API_KEY` is optional (cloud voice fallback only) — the app works fully offline without it.

### Docs

- [Development plan](docs/PLAN.md)
- [Delivery report](docs/DELIVERY.md)
