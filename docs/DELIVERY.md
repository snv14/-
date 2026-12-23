# تقرير التسليم — ميزانيتي (Mizaniyati)

تاريخ التسليم: 2026-12-22 — الفرع `arena/d38720f3-hand`

## 1. ما تم تسليمه (ملخص)

تطبيق ويب شخصي لإدارة الراتب والمصاريف والديون بالدينار الجزائري، بواجهة عربية RTL أولاً، يعمل **دون اتصال بالكامل** (PWA + تخزين محلي)، ويشمل:

- **تسجيل صوتي محلي**: نموذج Whisper ONNX يعمل داخل المتصفّح (بدون إنترنت) + محوّل نص دارجة/فرنسية/إنجليزية إلى مسودة عملية منظمة.
- **قراءة إيصالات بالكاميرا (OCR)**: tesseract.js يعمل محلياً مع لغات عربية/فرنسية/إنجليزية، ويستخرج المبلغ والتاريخ والمتجر.
- **ثلاث لغات (ع/FR/EN)** مع تبديل فوري واتجاه RTL/LTR صحيح.
- **صفحتا جديدتان**: المشتريات (يومي/شهري مستقل عن المحلات) والسلة (حذف آمن مع استعادة).
- **قفل تطبيق بـ PIN** مع تجزئة مملّحة (salted hash) وقفل تلقائي بعد 5 دقائق خمول.
- تحسينات واجهة: جدول المدفوعات/الديون الخارجية يظهر على الجوال، منتقي شهر، حالة الاتصال، آخر العمليات، وضع ليلي كامل، تصدير Excel.

## 2. الملفات المعدَّلة (40 ملفاً)

| الملف | ما تم تعديله |
|---|---|
| `.gitignore` | تجاهل `backups/`, `public/{models,ort,tesseract}/`, `dev-dist/` |
| `package.json` / `bun.lock` | 8 تبعيات جديدة + أمر `assets:offline` |
| `.npmrc` (جديد) | تخطّي تنزيل CUDA في تثبيت onnxruntime-node |
| `index.html` | إزالة Google Fonts، سكربت ما قبل الرسم (lang/dir/الوضع)، theme-color محلي |
| `server.ts` | تقديم ملفات ML/OCR عبر Express قبل Vite (إصلاح 404 في وضع التطوير) |
| `vite.config.ts` | تجاهل ملفات ML في precache + تخزين runtime لـ الموديلات + `allowedHosts: ['.e2b.app']` |
| `src/index.css` | خطوط محلية (IBM Plex Sans Arabic / Inter)، ألوان الهوية، `@custom-variant dark`، أوزان 300/400/500 فقط |
| `src/App.tsx` | شجرة صفحات مفتاحية باللغة + `applyDocumentLang()` + صفحتا المشتريات/السلة |
| `src/types/finance.ts` | `AppPage` + `Purchase` + `TrashKind/TrashEntry` + `UserProfile.securityPinSalt` |
| `src/lib/localDb.ts` | CRUD المشتريات، 5 دوال حذف → حذف ناعم للسلة، استعادة/حذف نهائي/تفريغ، ملح PIN |
| `src/lib/calculations.ts` | `computePurchaseTotals`، `makePinSalt/hashPin/verifyPin`، أسماء شهور/تواريخ حسب اللغة |
| `src/lib/constants.ts` | توحيد ألوان الإAccent (أخضر #16A36A / أحمر #E5484D) |
| `src/contexts/AppContext.tsx` | المشتريات/السلة، `openScan`، قفل تلقائي بعد 5 دقائق |
| `src/components/AppShell.tsx` | مبدّل اللغة (ع/FR/EN)، عناوين وقوائم مترجمة، زر الكاميرا، قائمة جانبية |
| `src/components/TransactionModal.tsx` | صوت محلي أولاً (بموافقة صريحة للفallback السحابي) + مسح OCR |
| `src/components/OnboardingSetup.tsx` | حقل تأكيد PIN + تجزئة مملّحة |
| `src/components/PinLockScreen.tsx` | تحقق `verifyPin` + ترحيل التجزئات القديمة غير المملّحة |
| `src/components/ToastContainer.tsx` / `AboutPage.tsx` | نصوص صادقة عن العمل المحلي دون اتصال |
| `src/pages/DashboardPage.tsx` | زر الكاميرا، منتقي آخر 12 شهراً، شارة الاتصال، بطاقة آخر العمليات |
| `src/pages/PaymentsPage.tsx` / `ExternalDebtsPage.tsx` | إزالة بطاقات الجوال المكرّرة — الجدول يظهر بعرض أي شاشة |
| `src/pages/SettingsPage.tsx` | PIN الحالي+التأكيد+الملح، حماية الاستيراد بـ confirm، مبدّل لغة ثلاثي |
| 16 صفحة أخرى | تغليف النصوص بـ `tr()` + تطبيق اتجاه/لغة |
| `index.html` + `vite.config.ts` | PWA: precache 43 عنصر (8.4MB) + runtime CacheFirst للموديلات |

## 3. الملفات الجديدة

| الملف | الوصف |
|---|---|
| `src/i18n/index.ts` | نظام ترجمة: `tr/translate/getLang/setLang/useLang/isRtl` + `applyDocumentLang` |
| `src/i18n/dict.ts` | **773 مدخلاً** عربي→[فرنسي, إنجليزي] مع تحقق تكافؤ `{n}` |
| `src/lib/voice/localAsr.ts` | تشغيل Whisper base ONNX محلياً (transformers.js، مسارات wasm محلية) |
| `src/lib/voice/parseDarija.ts` | محلّل دارجة/فرنسية/إنجليزية → `VoiceParsedDraft` (مبالغ: ميتين/ربعميات/زووج ميات…، تواريخ، متاجر) |
| `src/lib/ocr/receiptOcr.ts` | tesseract.js v7 محلي (ara/fra/eng) + `extractReceiptFields` |
| `src/pages/PurchasesPage.tsx` | مشتريات يومية/شهرية مستقلة (تاريخ + مبلغ + ملاحظة فقط) |
| `src/pages/TrashPage.tsx` | سلة: استعادة (تعيد تطبيق الإجماليات) / حذف نهائي / تفريغ |
| `scripts/fetch-offline-assets.mjs` | نسخ ملفات whisper/ort/tesseract من node_modules → `public/` (`npm run assets:offline`) |
| `docs/PLAN.md` | خطة التنفيذ والاختبارات (11 مرحلة) |
| `docs/DELIVERY.md` | هذا التقرير |

ملفات ثقيلة (غير مُرقّمة، قابلة لإعادة الإنتاج): `public/models/` (78MB) + `public/ort/` (83MB) + `public/tesseract/` (25MB) — إجمالي ~186MB.

## 4. التقنيات والكتلخافات الجديدة

| الاقتباس | الإصدار | الرخصة | الاستخدام |
|---|---|---|---|
| `@huggingface/transformers` | 4.3.2 | Apache-2.0 | تشغيل ONNX في المتصفّح |
| `sts-whisper-base` | 1.0.0 | Apache-2.0 (حسب metadata) | أوزان Whisper base q8 (~77MB) |
| `tesseract.js` | 7.0.0 | Apache-2.0 | OCR محلي |
| `@tesseract.js-data/{ara,fra,eng}` | 1.0.0 | MIT | ملفات التدريب اللغوية |
| `@fontsource/ibm-plex-sans-arabic` | 5.3.1 | OFL-1.1 | خط عربي محلي |
| `@fontsource/inter` | 5.3.2 | OFL-1.1 | خط لاتيني محلي |

الحزم الأساسية (React 19, Vite 8, Tailwind 4, recharts, write-excel-file, lucide-react, Express…) موجودة مسبقاً.

## 5. التكلفة

- **$0** لجميع المكتبات والموديلات (مفتوحة المصدر، رخص مذكورة أعلاه).
- **$0** للخدمات: لا Backend مدفوع، لا OCR/صوت سحابي إلزامي.
- Gemini API (اختياري فقط): مفتاح `GEMINI_API_KEY` في `.env` للفallback السحابي للصوت — بدونه يعمل المسار المحلي بالكامل.
- الاستضافة: أي استضافة ثابتة + `node server.ts` مجانية التشغيل. حجم النشر ~220MB (بسبب الموديلات المحلية).

## 6. كيف تعمل المزايا

### الصوت
1. زر «صوت» في نافذة العملية → طلب إذن الميكروفون → تسجيل.
2. **محلي أولاً**: تحويل WAV→16kHz → Whisper base ONNX داخل المتصفّح (`transcribeLocally`) → نص.
3. **محلّل الدارجة** `parseDarija`: كلمات مبلغ عربية (مية/ميتين/ألف/مليون…) + نوع العملية + المتجر + تاريخ → مسودة تُعبّئ تلقائياً.
4. **Fallback سحابي** (Gemini) فقط بعد موافقة صريحة تُحفظ في `mizaniyati-voice-cloud` وبدون إنترنت لا يعمل — يُعرض بديل «إدخال نصي».
5. إدخال نصي سريع (`سددت 2000 للخضر`) يمرّ بنفس المحلل — يعمل دون أي نموذج.

### OCR
1. زر الكاميرا (الرئيسية) أو داخل النافذة → اختيار صورة.
2. tesseract.js v7 مع `ara+fra+eng` من ملفات محلية (بدون CDN).
3. `extractReceiptFields`: المبلغ (1 500,00 / 1500 DA) + التاريخ (22/12/2026) + اسم المتجر → ملء النموذج.

### العمل دون اتصال
- PWA: تثبيت على الجوال، app shell مُقدَّم (43 ملف، 8.4MB) + Service Worker.
- ملفات الموديلات/الخطوط تُخزَّن runtime CacheFirst (`offline-assets-cache`) عند أول استخدام.
- كل البيانات في `localStorage` (`mizaniyati_local_db_v1`) — لا انتظار شبكة.
- شريط صادق: «وضع دون اتصال — يتم حفظ بياناتك محلياً على هذا الجهاز».

### المزامنة
- **غير موجودة** (Firebase في المواصفات اختياري ومطفأ). لا يوجد دخول ولا مزامنة بين الأجهزة — النسخ الاحتياطي JSON يدوي (تصدير/استيراد من الإعدادات). هذا مُعلَن في الواجهة ولا يُقدَّم كخدمة موجودة.

## 7. نتائج الاختبار

كلها عبر Playwright (Chromium 158) على `localhost:3100` — هاتف 375×812 وسطح مكتب 1280×800 — **0 خطأ console/صفحة**:

| الاختبار | النتيجة |
|---|---|
| `verify1.mjs` — 16 صفحة × عرضين، حسابات مثبّتة (78,300 / 33,500 / 30,500) | ✅ 26/26 |
| إضافة/حذف مشتريات + إجماليات يومي/شهري (1,500 / 2,200 → حذف → 700) | ✅ |
| حذف عملية دين → السلة → استعادة → عودة الإجماليات (11,000→0→11,000) | ✅ |
| تعيين PIN (ملح+تجزئة) / قفل / رمز خاطئ مرفوض / رمز صحيح يفتح | ✅ |
| جدول المدفوعات ظاهر على الجوال + أعمدة كاملة | ✅ |
| `verify-lang.mjs` — ع/FR/EN × عرضين: `lang/dir`، العنوان، القوائم، نصوص الصفحات | ✅ كلها |
| `verify-voice-ocr.mjs` — OCR (مبلغ 1500 + تاريخ 2026-12-22 + متجر) | ✅ |
| ASR محلي في المتصفّح (Whisper base، عيّنة إنجليزية → نص صحيح، ~14s أول تشغيل) | ✅ |
| تحليل نصي «سددت 2000 للخضر» → مبلغ 2000 + نوع سداد | ✅ |
| `verify2.mjs` — وضع ليلي (عرضان) + تصدير Excel (23.7KB) | ✅ |
| `verify3.mjs` — تصدير JSON (يشمل المشتريات والسلة والملف) → حذف → استيراد → استرجاع 777 + 78,300 | ✅ |
| إنتاجية: `NODE_ENV=production` + sw + أصول ML (200) + تسجيل Service Worker | ✅ |
| `npx tsc --noEmit` / `npx vite build` | ✅ 0 خطأ / بناء أخضر |

## 8. المشاكل غير المحلولة والقيود

1. **لا مزامنة ولا دخول** — بتصميم (Firebase اختياري مطفأ في المواصفات)؛ البيانات على الجهاز فقط، والواجهة تصرّح بذلك.
2. **النصوص المحفوظة لا تُعاد ترجمتها** عند تبديل اللغة (تُترجم وقت الكتابة) — مثل أوصاف العمليات القديمة.
3. **دقة الصوت على كلام بشري حقيقي غير مُختبرة** — الاختبار بعيّنات TTS روبوتية (eSpeak)؛ العربية والفرنسية عبر نموذج base غير ممثلة. الوعد: المسار المحلي يعمل ويُرجع نصاً، والدقة تتحسّن بـ `whisper-small` (253MB) لاحقاً.
4. **مرجع Figma/Drive**: تم رفض الوصول للملفات (scope مرفوض) — اعتمدنا لقطات aistudio المرفقة.
5. **تحذير حجم الحزمة** >500kB (موجود قبل التعديلات)؛ حجم JS ارتفع 1,252→1,341kB مع الميزات.
6. **مبدّل اللغة في شاشة الترحيب** (اختياري) غير منفّذ — التبديل متاح من الهيدر وصفحة الإعدادات.
7. **الطباعة PDF** عبر `window.print()` (متصفح المستخدم) — ميزة موجودة سابقاً، لم تُختبر آلياً في headless.
8. اختصارات `?import` في Vite dev كانت تمنع تقديم ملفات `public/ort` — عولجت بـ Express static في `server.ts`.

## 9. التشغيل

```bash
bun install            # أو npm install
npm run assets:offline # أول مرة: نسخ ملفات whisper/ort/tesseract → public/
npm run dev            # http://localhost:3000
npm run build          # إنتاج → dist/
```
