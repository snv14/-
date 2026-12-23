import express from 'express';
import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '10mb' }));

// Local ML/OCR assets (whisper model, onnxruntime, tesseract): serve them with
// Express before Vite. In dev, Vite rewrites dynamic imports with `?import`,
// which skips its public-dir middleware and would 404 these files.
for (const dir of ['models', 'ort', 'tesseract']) {
  app.use(`/${dir}`, express.static(path.resolve(process.cwd(), 'public', dir), { maxAge: '7d' }));
  // A missing asset must be a real 404: falling through to index.html would let
  // the service worker cache an HTML page as a model/WASM file.
  app.use(`/${dir}`, (_req, res) => {
    res.sendStatus(404);
  });
}

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Lazy-initialized Gemini client (server-side only)
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Parse Algerian Arabic voice text or audio clip into structured transaction draft
app.post('/api/voice/parse', async (req, res) => {
  try {
    const { transcript, audioBase64, mimeType, storeNames, today } = req.body ?? {};
    const ai = getGeminiClient();

    if (!ai) {
      return res.status(503).json({
        error: 'خدمة التحليل الذكي غير متوفرة حالياً على الخادم.',
        code: 'MISSING_API_KEY',
      });
    }

    if (!transcript && !audioBase64) {
      return res.status(400).json({
        error: 'يرجى تقديم نص أو تسجيل صوتي لتحليله.',
      });
    }

    const storesList = Array.isArray(storeNames) ? storeNames.slice(0, 40).join('، ') : '';
    const refDate = typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today)
      ? today
      : new Date().toISOString().slice(0, 10);

    const systemInstruction = `أنت محلل مالي ذكي لتطبيق "ميزانيتي" بالجزائر. تفهم اللغة العربية الفصحى واللهجة الجزائرية (الدارجة) والأرقام بالفرنسية أو الدارجة مثل: "ديت كريدي"، "سددت"، "خلصت"، "دفعت"، "شريت"، "ربعميات ألف = 4000 دج"، "مية ألف = 1000 دج"، "ميتين ألف = 2000 دج"، "خمسميات ألف = 5000 دج"، "ألفين دج = 2000 دج"، "مليون = 10000 دج"، "مليون ونص = 15000 دج"، "زووج ميات ألف = 2000 دج".
ملاحظة هامة جداً عن العملة الجزائرية:
الناس في الجزائر يقولون أحياناً بالسنتيم ("ألفين = 2000 دج" إذا كان واضحاً بالدينار، أو "مية ألف = 1000 دج"، "ميتين ألف = 2000 دج"، "تلت ميات ألف = 3000 دج"، "خمسمية = 500 دج"، "مليون سنتيم = 10000 دج"). انتبه للسياق وحوّل دائماً إلى الدينار الجزائري (DZD).
تاريخ اليوم المرجعي هو: ${refDate}.
قائمة المحلات المسجلة للمستخدم: ${storesList || 'لا توجد محلات بعد'}.
استخرج البيانات المطلوبة بدقة على شكل JSON فقط، دون أي نص إضافي.`;

    const responseSchema = {
      type: 'object',
      properties: {
        rawTranscript: {
          type: 'string',
          description: 'النص المسموع أو المفرغ بالكامل كما قاله المستخدم.',
        },
        type: {
          type: 'string',
          enum: ['debt', 'payment', 'cash_expense'],
          description: 'debt للدين الجديد، payment للسداد/الدفع، cash_expense لمصروف نقدي فوري بدون محل دين.',
        },
        storeName: {
          type: 'string',
          description: 'أقرب اسم محل من قائمة المحلات المسجلة إن وجد، أو الاسم الذي ذكره المستخدم.',
        },
        amount: {
          type: 'number',
          description: 'المبلغ الصحيح بالدينار الجزائري DZD.',
        },
        date: {
          type: 'string',
          description: 'التاريخ بصيغة YYYY-MM-DD (إن قال اليوم استخدم التاريخ المرجعي، إن قال البارح/أمس اطرح يوماً).',
        },
        description: {
          type: 'string',
          description: 'وصف قصير وواضح للعملية بالعربية.',
        },
        notes: {
          type: 'string',
          description: 'ملاحظات إضافية إن ذُكرت، وإلا سلسلة فارغة.',
        },
        confidence: {
          type: 'number',
          description: 'درجة الثقة من 0 إلى 1.',
        },
      },
      required: ['rawTranscript', 'type', 'storeName', 'amount', 'date', 'description', 'notes', 'confidence'],
    };

    const input = audioBase64
      ? [
          {
            type: 'audio' as const,
            mime_type: typeof mimeType === 'string' && mimeType ? mimeType : 'audio/webm',
            data: String(audioBase64),
          },
          {
            type: 'text' as const,
            text: 'استمع إلى هذا التسجيل الصوتي باللغة العربية أو اللهجة الجزائرية، فرّغ النص، ثم استخرج تفاصيل العملية المالية (دين جديد أو سداد أو مصروف نقدي).',
          },
        ]
      : `حلّل الجملة التالية واستخرج تفاصيل العملية المالية:\n"${String(transcript).slice(0, 600)}"`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input,
      system_instruction: systemInstruction,
      store: false,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: responseSchema,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      return res.status(502).json({
        error: 'لم يتمكن النظام من تحليل التسجيل الصوتي، يرجى المحاولة مرة أخرى أو الإدخال يدوياً.',
      });
    }

    const parsed = JSON.parse(jsonText);
    return res.json({ data: parsed });
  } catch (err: unknown) {
    console.error('Voice parse error:', err);
    const message = err instanceof Error ? err.message : 'خطأ غير متوقع أثناء تحليل الصوت';
    if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
      return res.status(429).json({
        error: 'تم تجاوز حد الطلبات مؤقتاً، يرجى المحاولة بعد قليل أو استخدام الإدخال اليدوي.',
      });
    }
    return res.status(500).json({
      error: 'تعذّر تحليل الصوت حالياً، يمكنك تعديل أو إدخال العملية يدوياً.',
    });
  }
});

// Independent Daily Purchases: Voice parsing (Date + Amount ONLY)
app.post('/api/daily-purchases/parse-voice', async (req, res) => {
  try {
    const { transcript, audioBase64, mimeType, today } = req.body ?? {};
    const ai = getGeminiClient();

    if (!ai) {
      return res.status(503).json({
        error: 'خدمة التحليل الصوتي غير متوفرة حالياً على الخادم.',
        code: 'MISSING_API_KEY',
      });
    }

    if (!transcript && !audioBase64) {
      return res.status(400).json({
        error: 'يرجى تقديم تسجيل صوتي أو نص لتحليله.',
      });
    }

    const refDate =
      typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today)
        ? today
        : new Date().toISOString().slice(0, 10);

    const systemInstruction = `أنت مستخرج بيانات صارم لقسم "المشتريات اليومية" في تطبيق ميزانيتي بالجزائر.
المطلوب استخراج حقلين فقط لا غير:
1) التاريخ بصيغة YYYY-MM-DD (تاريخ اليوم المرجعي هو ${refDate}؛ إذا قال اليوم استخدم ${refDate}، إذا قال البارح/أمس اطرح يوماً واحداً، وإذا لم يذكر تاريخاً استخدم ${refDate}).
2) المبلغ الصحيح بالدينار الجزائري (DZD). انتبه للهجة الجزائرية: "مية ألف = 1000 دج"، "ميتين ألف = 2000 دج"، "تلت ميات ألف = 3000 دج"، "ربعميات ألف = 4000 دج"، "خمسمية = 500 دج"، "ألفين = 2000 دج"، "مليون = 10000 دج"، "مليون ونص = 15000 دج".
لا تستخرج اسم محل أو منتج أو كمية أو ملاحظات إطلاقاً. أرجع JSON فقط.`;

    const responseSchema = {
      type: 'object',
      properties: {
        rawTranscript: {
          type: 'string',
          description: 'النص المسموع كما قيل.',
        },
        date: {
          type: 'string',
          description: 'التاريخ بصيغة YYYY-MM-DD.',
        },
        amount: {
          type: 'number',
          description: 'المبلغ الصحيح بالدينار الجزائري DZD.',
        },
        confidence: {
          type: 'number',
          description: 'درجة الثقة من 0 إلى 1.',
        },
      },
      required: ['rawTranscript', 'date', 'amount', 'confidence'],
    };

    const input = audioBase64
      ? [
          {
            type: 'audio' as const,
            mime_type: typeof mimeType === 'string' && mimeType ? mimeType : 'audio/webm',
            data: String(audioBase64),
          },
          {
            type: 'text' as const,
            text: 'استمع للتسجيل الصوتي واستخرج فقط التاريخ (YYYY-MM-DD) والمبلغ بالدينار الجزائري (DZD).',
          },
        ]
      : `استخرج التاريخ والمبلغ فقط من الجملة التالية:\n"${String(transcript).slice(0, 400)}"`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input,
      system_instruction: systemInstruction,
      store: false,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: responseSchema,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      return res.status(502).json({
        error: 'تعذّر قراءة التاريخ والمبلغ من التسجيل الصوتي.',
      });
    }

    const parsed = JSON.parse(jsonText);
    return res.json({
      data: {
        rawTranscript: String(parsed.rawTranscript ?? transcript ?? ''),
        date:
          typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
            ? parsed.date
            : refDate,
        amount: Number.isFinite(Number(parsed.amount)) ? Math.max(0, Number(parsed.amount)) : 0,
        confidence: Number.isFinite(Number(parsed.confidence)) ? Number(parsed.confidence) : 0.7,
      },
    });
  } catch (err: unknown) {
    console.error('Daily purchase voice parse error:', err);
    const message = err instanceof Error ? err.message : '';
    if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
      return res.status(429).json({
        error: 'تم تجاوز حد الطلبات مؤقتاً، يرجى المحاولة بعد قليل.',
      });
    }
    return res.status(500).json({
      error: 'تعذّر تحليل التسجيل الصوتي حالياً، يمكنك إدخال التاريخ والمبلغ يدوياً.',
    });
  }
});

// Independent Daily Purchases: Receipt OCR Scan (Date + Amount ONLY)
app.post('/api/daily-purchases/parse-receipt', async (req, res) => {
  try {
    const { imageBase64, mimeType, today } = req.body ?? {};
    const ai = getGeminiClient();

    if (!ai) {
      return res.status(503).json({
        error: 'خدمة المسح الضوئي غير متوفرة حالياً على الخادم.',
        code: 'MISSING_API_KEY',
      });
    }

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({
        error: 'يرجى إرفاق صورة الفاتورة أو الإيصال.',
      });
    }

    const refDate =
      typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today)
        ? today
        : new Date().toISOString().slice(0, 10);

    const safeMime =
      typeof mimeType === 'string' && /^image\/(jpeg|jpg|png|webp|gif|heic)$/i.test(mimeType)
        ? mimeType === 'image/jpg'
          ? 'image/jpeg'
          : mimeType
        : 'image/jpeg';

    const systemInstruction = `أنت قارئ فواتير ضوئي (OCR) لقسم "المشتريات اليومية" في الجزائر.
اقرأ صورة الفاتورة أو الإيصال أو التذكرة واستخرج حقلين فقط لا غير:
1) التاريخ المطبوع على الفاتورة بصيغة YYYY-MM-DD (تاريخ اليوم المرجعي هو ${refDate} إن لم يوجد تاريخ واضح).
2) المبلغ الإجمالي النهائي (Total / المجموع / Net à payer / الصافي للدفع) بالدينار الجزائري (DZD).
لا تستخرج اسم المحل أو أسماء المنتجات أو الكميات أو التصنيف أو الملاحظات إطلاقاً. أرجع JSON فقط.`;

    const responseSchema = {
      type: 'object',
      properties: {
        date: {
          type: 'string',
          description: 'تاريخ الفاتورة بصيغة YYYY-MM-DD.',
        },
        amount: {
          type: 'number',
          description: 'المبلغ الإجمالي النهائي بالدينار الجزائري DZD.',
        },
        confidence: {
          type: 'number',
          description: 'درجة الثقة من 0 إلى 1.',
        },
      },
      required: ['date', 'amount', 'confidence'],
    };

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'image' as const,
          mime_type: safeMime,
          data: imageBase64,
        },
        {
          type: 'text' as const,
          text: 'اقرأ هذه الفاتورة واستخرج فقط: التاريخ (YYYY-MM-DD) والمبلغ الإجمالي النهائي (DZD).',
        },
      ],
      system_instruction: systemInstruction,
      store: false,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: responseSchema,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      return res.status(502).json({
        error: 'تعذّر قراءة البيانات من صورة الفاتورة، يرجى التأكد من وضوح الصورة.',
      });
    }

    const parsed = JSON.parse(jsonText);
    return res.json({
      data: {
        date:
          typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
            ? parsed.date
            : refDate,
        amount: Number.isFinite(Number(parsed.amount)) ? Math.max(0, Number(parsed.amount)) : 0,
        confidence: Number.isFinite(Number(parsed.confidence)) ? Number(parsed.confidence) : 0.7,
      },
    });
  } catch (err: unknown) {
    console.error('Daily purchase receipt OCR error:', err);
    const message = err instanceof Error ? err.message : '';
    if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
      return res.status(429).json({
        error: 'تم تجاوز حد الطلبات مؤقتاً، يرجى المحاولة بعد قليل.',
      });
    }
    return res.status(500).json({
      error: 'تعذّر قراءة الفاتورة حالياً، يمكنك إدخال التاريخ والمبلغ يدوياً.',
    });
  }
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        // Attach the Express HTTP server so Vite doesn't emit a bogus :24678
        // WebSocket URL in middleware mode while keeping HMR/watch disabled.
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          return res.status(404).json({ error: 'Not found' });
        }
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Mizaniyati server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
