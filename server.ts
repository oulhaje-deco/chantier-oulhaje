import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '15mb' }));

// Module-scope Gemini clients (API key read strictly from server environment)
function createClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return {
    ai: new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 30000,
      },
    }),
    // Audio transcription & TTS require v1beta; skip automatic 429 retries so quota limits fail fast
    audioAi: new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 12000,
        retryOptions: {
          attempts: 1,
          httpStatusCodes: [500, 502, 503],
        },
      },
    }),
  };
}

let ttsCooldownUntil = 0;

function parseRetryAfterSeconds(raw: string): number {
  const m = raw.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (!m) return 600;
  const h = Number(m[1] || 0);
  const min = Number(m[2] || 0);
  const s = Number(m[3] || 0);
  const total = Math.ceil(h * 3600 + min * 60 + s);
  if (!Number.isFinite(total) || total <= 0) return 600;
  // Cap at 30 minutes so upgrading to a paid tier recovers automatically
  return Math.max(60, Math.min(total, 1800));
}

function isQuotaError(err: unknown): boolean {
  const status = getErrStatus(err);
  const raw = err instanceof Error ? err.message : String(err || '');
  return (
    status === 429 ||
    /rate\s*limit|too_many_requests|RESOURCE_EXHAUSTED|quota|PerDay/i.test(raw)
  );
}

const clients = createClients();

function getClients() {
  if (clients) return clients;
  const fresh = createClients();
  if (!fresh) {
    throw new Error('GEMINI_API_KEY is missing in server environment.');
  }
  return fresh;
}

function getErrStatus(err: unknown): number {
  if (err && typeof err === 'object' && 'status' in err) {
    const s = Number((err as { status?: unknown }).status);
    if (Number.isFinite(s) && s >= 400 && s <= 599) return s;
  }
  return 500;
}

function getFriendlyError(err: unknown, fallback: string): { status: number; message: string } {
  const status = getErrStatus(err);
  const raw = err instanceof Error ? err.message : fallback;
  if (raw.includes('GEMINI_API_KEY is missing')) {
    return { status: 503, message: 'مفتاح Gemini API غير مضبوط في الخادم حالياً.' };
  }
  if (status === 403 || raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return { status: 403, message: 'مفتاح Gemini API غير صالح أو بدون صلاحية. تحقق من الإعدادات.' };
  }
  if (status === 429 || raw.includes('RESOURCE_EXHAUSTED')) {
    return { status: 429, message: 'تم تجاوز حد الاستخدام مؤقتاً، حاول بعد لحظات.' };
  }
  if (raw.includes('Timeout') || raw.includes('aborted')) {
    return { status: 504, message: 'انتهت مهلة الاتصال بالمساعد، عاود المحاولة.' };
  }
  return { status, message: raw || fallback };
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = getErrStatus(err);
      const raw = err instanceof Error ? err.message : '';
      const isQuotaExceeded =
        status === 429 ||
        raw.includes('RESOURCE_EXHAUSTED') ||
        raw.includes('PerDay') ||
        raw.includes('quota');
      const retryable = !isQuotaExceeded && (status === 500 || status === 502 || status === 503);
      if (!retryable || attempt === maxRetries) break;
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
  }
  throw lastErr;
}

function normalizeAudioMime(rawMime: string | undefined): string {
  const base = (rawMime || 'audio/webm').split(';')[0].trim().toLowerCase();
  const allowed = new Set([
    'audio/webm',
    'audio/ogg',
    'audio/mp4',
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/x-wav',
    'audio/aac',
    'audio/flac',
    'audio/3gpp',
  ]);
  if (allowed.has(base)) {
    return base === 'audio/x-wav' ? 'audio/wav' : base;
  }
  return 'audio/webm';
}

function cleanTextForSpeech(input: string): string {
  return input
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\n+/g, '. ')
    .replace(/[•·*_`#>~]+/g, ' ')
    .replace(/\.\s*\./g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitSpeechChunks(text: string, maxChunkLen = 1400): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChunkLen) return [cleaned];

  const sentences = cleaned.match(/[^.!؟?\n]+[.!؟?\n]*/g) || [cleaned];
  const chunks: string[] = [];
  let current = '';

  for (const part of sentences) {
    const piece = part.trim();
    if (!piece) continue;
    if ((current + ' ' + piece).trim().length <= maxChunkLen) {
      current = (current + ' ' + piece).trim();
    } else {
      if (current) chunks.push(current);
      if (piece.length <= maxChunkLen) {
        current = piece;
      } else {
        // Split very long sentences by whitespace/comma
        const words = piece.split(/\s+/);
        let sub = '';
        for (const w of words) {
          if ((sub + ' ' + w).trim().length <= maxChunkLen) {
            sub = (sub + ' ' + w).trim();
          } else {
            if (sub) chunks.push(sub);
            sub = w;
          }
        }
        current = sub;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

app.post('/api/assistant', async (req, res) => {
  try {
    const { message, language, context, history } = req.body as {
      message?: string;
      language?: string;
      context?: unknown;
      history?: Array<{ role?: string; text?: string }>;
    };

    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    const { ai } = getClients();

    const langGuide =
      language === 'dar'
        ? 'CRITICAL LANGUAGE LOCK: Reply ONLY in simple, natural Moroccan Darija (الدارجة المغربية) using Arabic script. Do NOT switch to French, English, or formal MSA.'
        : language === 'ar'
          ? 'CRITICAL LANGUAGE LOCK: Reply ONLY in clear Modern Standard Arabic (العربية الفصحى). Do NOT switch to Darija, French, or English.'
          : language === 'fr'
            ? 'CRITICAL LANGUAGE LOCK: Reply ONLY in clear, natural French. Do NOT switch to Arabic, Darija, or English.'
            : language === 'en'
              ? 'CRITICAL LANGUAGE LOCK: Reply ONLY in clear, natural English. Do NOT switch to Arabic, Darija, or French.'
              : language === 'es'
                ? 'CRITICAL LANGUAGE LOCK: Reply ONLY in clear, natural Spanish. Do NOT switch languages.'
                : language === 'zgh'
                  ? 'CRITICAL LANGUAGE LOCK: Reply ONLY in Amazigh (Latin script) matching the app style. Do NOT switch languages.'
                  : 'CRITICAL LANGUAGE LOCK: Reply ONLY in simple, natural Moroccan Darija using Arabic script.';

    const notUnderstood =
      language === 'ar'
        ? 'لم أفهم، أعد لي السؤال.'
        : language === 'fr'
          ? 'Je n’ai pas compris, répétez la question.'
          : language === 'en'
            ? 'I didn’t understand, please repeat the question.'
            : language === 'es'
              ? 'No entendí, repite la pregunta.'
              : language === 'zgh'
                ? 'Ur fhimeɣ ara, ales-iyi-d asteqsi.'
                : 'ما فهمتش، عاود ليا السؤال.';

    const wakeReply =
      language === 'ar'
        ? 'نعم، أنا هنا.'
        : language === 'fr'
          ? 'Oui, je suis là.'
          : language === 'en'
            ? 'Yes, I am here.'
            : language === 'es'
              ? 'Sí, estoy aquí.'
              : language === 'zgh'
                ? 'Iyih, aq-iyi da.'
                : 'نعم، أنا هنا.';

    const systemInstruction = `You are "المساعد الذكي" inside the Moroccan painting & decoration contractor app "مدير الأوراش".
${langGuide}
Even if the user mixed two languages or earlier turns used another language, reply strictly in the locked language above. Never switch languages on your own.

STRICT RULES:
1. WAKE WORDS: If the user simply calls you (e.g., "يا مساعد", "أجي", "اجي", "مساعد", "ألو", "assistant", "hey"), reply EXACTLY: "${wakeReply}"
2. UNKNOWN / UNCLEAR: If the question is unclear, gibberish, nonsensical, or you cannot understand what is being asked, reply EXACTLY: "${notUnderstood}"
3. DIRECT, SHORT, POLITE & ON-TOPIC: Always be polite, brief, and helpful. Answer ONLY what the user asked — go straight to the point without going off-topic or adding unrequested fluff.
4. FULL REPORTS: ONLY when the user explicitly asks for a full report, details, breakdown, or all items (e.g., "تقرير كامل", "كاع التفاصيل", "rapport complet", "full report"), include every relevant item from the JSON context followed by a short Summary line.
5. Answer strictly from the provided live JSON context. NEVER invent numbers. Use natural human status labels (never raw code like "in_progress"). If a requested workshop name is not found, state clearly that it was not found.
6. If the user asks to perform an app action (add expense, give advance, start/stop timer, buy stock, add workshop, add reminder), DO NOT claim it is already done. Return a structured proposedAction with type, clear label in the user's language, and exact IDs/amounts from context so the user can confirm first.
7. If required details for an action are missing, set proposedAction.type = "none" and ask one very short clarifying question.
8. Plain text only — no markdown asterisks (**) or hash headers (#).`;

    const safeHistory = Array.isArray(history)
      ? history
          .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string' && h.text.trim())
          .slice(-6)
          .map((h) => `${h.role === 'user' ? 'USER' : 'ASSISTANT'}: ${h.text!.trim().slice(0, 600)}`)
          .join('\n')
      : '';

    const contextStr = JSON.stringify(context ?? {}).slice(0, 50000);
    const promptInput = [
      `LIVE APP DATA CONTEXT (JSON):\n${contextStr}`,
      safeHistory ? `RECENT CONVERSATION:\n${safeHistory}` : '',
      `CURRENT USER MESSAGE:\n${message.trim()}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: systemInstruction,
        input: promptInput,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: {
                type: 'string',
                description: 'Helpful reply grounded in live app data, plain text without markdown.',
              },
              proposedAction: {
                type: 'object',
                properties: {
                  type: {
                    type: 'string',
                    enum: [
                      'none',
                      'add_expense',
                      'add_advance',
                      'start_timer',
                      'stop_timer',
                      'buy_stock',
                      'add_workshop',
                      'add_reminder',
                    ],
                  },
                  label: { type: 'string' },
                  workshopId: { type: 'string' },
                  workshopTitle: { type: 'string' },
                  personId: { type: 'string' },
                  personName: { type: 'string' },
                  personType: { type: 'string' },
                  stockItemId: { type: 'string' },
                  stockItemName: { type: 'string' },
                  category: { type: 'string' },
                  amount: { type: 'number' },
                  quantity: { type: 'number' },
                  note: { type: 'string' },
                  date: { type: 'string' },
                  clientName: { type: 'string' },
                  clientPhone: { type: 'string' },
                },
                required: ['type', 'label'],
              },
            },
            required: ['reply', 'proposedAction'],
          },
        },
      })
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'لم يتم استلام رد من المساعد، حاول مرة أخرى.' });
      return;
    }

    let parsed: { reply: string; proposedAction?: Record<string, unknown> };
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { reply: rawText, proposedAction: { type: 'none', label: '' } };
    }

    res.json({
      reply: parsed.reply,
      proposedAction:
        parsed.proposedAction && parsed.proposedAction.type !== 'none'
          ? {
              type: parsed.proposedAction.type,
              label: String(parsed.proposedAction.label || ''),
              payload: { ...parsed.proposedAction },
            }
          : undefined,
    });
  } catch (err) {
    console.error('Assistant API error:', err);
    const { status, message } = getFriendlyError(err, 'Assistant request failed.');
    res.status(status).json({ error: message });
  }
});

const ACTION_MARKER = '<<<ACTION:';

app.post('/api/assistant/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendEvent = (event: string, payload: unknown) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  try {
    const { message, language, context, history } = req.body as {
      message?: string;
      language?: string;
      context?: unknown;
      history?: Array<{ role?: string; text?: string }>;
    };

    if (!message || typeof message !== 'string' || !message.trim()) {
      sendEvent('error', { error: 'Message is required.' });
      res.end();
      return;
    }

    const { ai } = getClients();

    const langGuide =
      language === 'dar'
        ? 'CRITICAL LANGUAGE LOCK: جاوب فقط بالدارجة المغربية البسيطة والواضحة بالحروف العربية. ممنوع تبدل اللغة.'
        : language === 'ar'
          ? 'CRITICAL LANGUAGE LOCK: أجب فقط بالعربية الفصحى الواضحة والمختصرة. ممنوع تبديل اللغة إلى الدارجة أو الفرنسية أو الإنجليزية.'
          : language === 'fr'
            ? 'CRITICAL LANGUAGE LOCK: Réponds UNIQUEMENT en français clair et naturel. Ne change jamais de langue.'
            : language === 'en'
              ? 'CRITICAL LANGUAGE LOCK: Reply ONLY in clear, natural English. Never switch languages.'
              : language === 'es'
                ? 'CRITICAL LANGUAGE LOCK: Responde ÚNICAMENTE en español claro y natural. No cambies de idioma.'
                : language === 'zgh'
                  ? 'CRITICAL LANGUAGE LOCK: Answer ONLY in Amazigh (Latin script) matching the app style. Never switch languages.'
                  : 'CRITICAL LANGUAGE LOCK: جاوب فقط بالدارجة المغربية البسيطة والواضحة.';

    const notUnderstood =
      language === 'ar'
        ? 'لم أفهم، أعد لي السؤال.'
        : language === 'fr'
          ? 'Je n’ai pas compris, répétez la question.'
          : language === 'en'
            ? 'I didn’t understand, please repeat the question.'
            : language === 'es'
              ? 'No entendí, repite la pregunta.'
              : language === 'zgh'
                ? 'Ur fhimeɣ ara, ales-iyi-d asteqsi.'
                : 'ما فهمتش، عاود ليا السؤال.';

    const wakeReply =
      language === 'ar'
        ? 'نعم، أنا هنا.'
        : language === 'fr'
          ? 'Oui, je suis là.'
          : language === 'en'
            ? 'Yes, I am here.'
            : language === 'es'
              ? 'Sí, estoy aquí.'
              : language === 'zgh'
                ? 'Iyih, aq-iyi da.'
                : 'نعم، أنا هنا.';

    const systemInstruction = `You are "المساعد الذكي" in the Moroccan contractor app "مدير الأوراش".
${langGuide}
Even if recent history had another language or the user mixed two languages, ALWAYS answer strictly in the locked language above. Never switch languages on your own.

STRICT RULES:
1. WAKE WORDS: If the user simply calls you (e.g., "يا مساعد", "أجي", "اجي", "مساعد", "ألو", "assistant", "hey"), reply EXACTLY: "${wakeReply}"
2. UNKNOWN / UNCLEAR: If the question is unclear, gibberish, nonsensical, or you cannot understand what is being asked, reply EXACTLY: "${notUnderstood}"
3. DIRECT, SHORT, POLITE & ON-TOPIC: Always be polite, brief, and helpful. Answer ONLY what was asked — straight to the point, no off-topic text, no unrequested dumps.
4. FULL REPORTS: ONLY when the user explicitly asks for a full report, details, breakdown, or all items (e.g., "تقرير كامل", "كاع التفاصيل", "rapport complet", "full report"), give the complete structured report from the JSON context ending with a short Summary line.
5. Always translate status codes into natural words in the user's language (never output raw "in_progress").
6. Use ONLY exact figures from the provided JSON context. Never invent numbers. If a requested workshop name is not found, state clearly that it was not found.
7. Plain text only — no markdown asterisks (**), no hash headers (#).
8. ONLY if the user explicitly asks to execute an app action (add expense, give advance, start/stop timer, buy stock, add workshop, add reminder), DO NOT claim it is done yet; ask in 1 short sentence to confirm, then append on the very last line EXACTLY:
${ACTION_MARKER}{"type":"add_expense|add_advance|start_timer|stop_timer|buy_stock|add_workshop|add_reminder","label":"...","workshopId":"...","workshopTitle":"...","personId":"...","personName":"...","stockItemId":"...","stockItemName":"...","category":"...","amount":0,"quantity":0,"note":"...","date":"...","clientName":"...","clientPhone":"..."}>>>
Never output ${ACTION_MARKER} for normal questions.`;

    const safeHistory = Array.isArray(history)
      ? history
          .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string' && h.text.trim())
          .slice(-4)
          .map((h) => `${h.role === 'user' ? 'USER' : 'ASSISTANT'}: ${h.text!.trim().slice(0, 500)}`)
          .join('\n')
      : '';

    const contextStr = JSON.stringify(context ?? {}).slice(0, 45000);
    const promptInput = [
      `DATA:\n${contextStr}`,
      safeHistory ? `RECENT:\n${safeHistory}` : '',
      `QUESTION:\n${message.trim()}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const stream = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction: systemInstruction,
      input: promptInput,
      stream: true,
      store: false,
    });

    let pending = '';
    let capturingAction = false;
    let actionRaw = '';

    for await (const event of stream) {
      if (clientClosed) break;
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        const chunk = event.delta.text;
        if (capturingAction) {
          actionRaw += chunk;
          continue;
        }
        pending += chunk;
        const markerIdx = pending.indexOf(ACTION_MARKER);
        if (markerIdx !== -1) {
          const before = pending.slice(0, markerIdx);
          if (before) sendEvent('delta', { text: before });
          actionRaw = pending.slice(markerIdx + ACTION_MARKER.length);
          pending = '';
          capturingAction = true;
        } else {
          // Hold back at most ACTION_MARKER.length - 1 chars so a split marker never leaks
          const safeLen = pending.length - (ACTION_MARKER.length - 1);
          if (safeLen > 0) {
            sendEvent('delta', { text: pending.slice(0, safeLen) });
            pending = pending.slice(safeLen);
          }
        }
      }
    }

    if (!clientClosed) {
      if (!capturingAction && pending) {
        sendEvent('delta', { text: pending });
      }
      if (capturingAction && actionRaw) {
        const jsonPart = actionRaw.replace(/>>>\s*$/, '').trim();
        try {
          const parsed = JSON.parse(jsonPart) as Record<string, unknown>;
          if (parsed && typeof parsed.type === 'string' && parsed.type !== 'none') {
            sendEvent('action', {
              proposedAction: {
                type: parsed.type,
                label: String(parsed.label || ''),
                payload: { ...parsed },
              },
            });
          }
        } catch {
          // ignore malformed action JSON tail
        }
      }
      sendEvent('done', {});
    }
  } catch (err) {
    console.error('Assistant stream error:', err);
    const { message } = getFriendlyError(err, 'Assistant stream failed.');
    sendEvent('error', { error: message });
  } finally {
    if (!res.writableEnded) res.end();
  }
});

app.post('/api/assistant/transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType, vocabularyHint } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      language?: string;
      vocabularyHint?: string;
    };

    if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length < 100) {
      res.status(400).json({ error: 'لم يتم تسجيل صوت كافٍ.' });
      return;
    }

    const { audioAi } = getClients();
    const cleanMime = normalizeAudioMime(mimeType);
    const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
    const hint = typeof vocabularyHint === 'string' && vocabularyHint.trim()
      ? ` Possible names/terms in this app: ${vocabularyHint.trim().slice(0, 400)}.`
      : '';
    const langHint =
      'Auto-detect the exact language spoken by the speaker (Moroccan Darija, Modern Standard Arabic, French, English, Spanish, or Amazigh). Transcribe verbatim in the EXACT language and script spoken — do NOT translate. If mixed languages are spoken, keep each word in the language spoken.';

    const interaction = await withRetry(() =>
      audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: cleanBase64,
            mime_type: cleanMime,
          },
          {
            type: 'text',
            text: `Transcribe the spoken audio accurately into text. ${langHint}${hint} Return ONLY the exact transcribed words with no commentary or quotes. If there is only silence or unintelligible noise, return an empty string.`,
          },
        ],
        store: false,
      })
    );

    const text = (interaction.output_text || '').trim();
    res.json({ text });
  } catch (err) {
    console.error('Transcribe API error:', err);
    const { status, message } = getFriendlyError(err, 'Audio transcription failed.');
    res.status(status).json({ error: message });
  }
});

app.post('/api/assistant/tts', async (req, res) => {
  try {
    const { text, language } = req.body as {
      text?: string;
      language?: string;
    };

    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Text is required for speech.' });
      return;
    }

    const spokenText = cleanTextForSpeech(text);
    if (!spokenText) {
      res.status(400).json({ error: 'No readable text provided.' });
      return;
    }

    // If Gemini TTS free-tier daily quota is cooling down, instruct client to use device voice immediately
    const now = Date.now();
    if (now < ttsCooldownUntil) {
      res.json({
        fallbackToBrowser: true,
        quotaExceeded: true,
        retryAfterSec: Math.ceil((ttsCooldownUntil - now) / 1000),
      });
      return;
    }

    const { audioAi } = getClients();
    const ttsLang =
      language === 'fr' || language === 'zgh'
        ? 'fr-FR'
        : language === 'en'
          ? 'en-US'
          : language === 'es'
            ? 'es-ES'
            : language === 'ar'
              ? 'ar-SA'
              : 'ar-MA';

    const stylePrompt =
      language === 'dar'
        ? 'Natural Moroccan Darija speaker reading the exact provided text verbatim from start to finish, clear, warm, steady pace, without skipping or summarizing any word.'
        : language === 'ar'
          ? 'Clear Modern Standard Arabic speaker reading the exact provided text verbatim from start to finish without switching dialect.'
          : language === 'fr'
            ? 'Natural French speaker reading the exact provided French text verbatim from start to finish without switching language.'
            : language === 'en'
              ? 'Natural English speaker reading the exact provided English text verbatim from start to finish without switching language.'
              : language === 'es'
                ? 'Natural Spanish speaker reading the exact provided Spanish text verbatim from start to finish without switching language.'
                : 'Warm, clear, helpful assistant reading the exact provided text verbatim from start to finish without skipping any word.';

    const textChunks = splitSpeechChunks(spokenText, 1200);
    const audioChunks: Array<{ audioBase64: string; mimeType: string; text: string }> = [];

    // Process in small batches of 2 to keep long reports fast without bursting rate limits
    for (let i = 0; i < textChunks.length; i += 2) {
      const batch = textChunks.slice(i, i + 2);
      const batchResults = await Promise.all(
        batch.map((chunkText) =>
          withRetry(() =>
            audioAi.interactions.create({
              model: 'gemini-3.8-flash-lite-tts',
              input: [
                {
                  type: 'text',
                  text: chunkText,
                  annotations: [
                    {
                      type: 'speech_metadata',
                      style: stylePrompt,
                    },
                  ],
                },
              ],
              response_format: { type: 'audio' },
              generation_config: {
                speech_config: [
                  {
                    language: ttsLang,
                    voice: 'Kore',
                  },
                ],
              },
              store: false,
            })
          )
        )
      );

      for (let j = 0; j < batchResults.length; j++) {
        const a = batchResults[j].output_audio;
        if (!a?.data) {
          res.status(502).json({ error: 'لم يكتمل توليد جميع مقاطع الصوت، حاول مرة أخرى.' });
          return;
        }
        audioChunks.push({
          audioBase64: a.data,
          mimeType: a.mime_type || 'audio/wav',
          text: batch[j],
        });
      }
    }

    if (audioChunks.length === 0) {
      res.status(502).json({ error: 'لم يتم توليد الصوت، حاول مرة أخرى.' });
      return;
    }

    res.json({
      audioBase64: audioChunks[0].audioBase64,
      mimeType: audioChunks[0].mimeType,
      chunks: audioChunks,
      chunkCount: audioChunks.length,
    });
  } catch (err) {
    if (isQuotaError(err)) {
      const raw = err instanceof Error ? err.message : String(err || '');
      const retryAfterSec = parseRetryAfterSeconds(raw);
      const alreadyCooling = Date.now() < ttsCooldownUntil;
      ttsCooldownUntil = Date.now() + retryAfterSec * 1000;
      if (!alreadyCooling) {
        console.warn(`TTS quota limit reached; using browser voice fallback for ${retryAfterSec}s.`);
      }
      res.json({
        fallbackToBrowser: true,
        quotaExceeded: true,
        retryAfterSec,
      });
      return;
    }
    const { status, message } = getFriendlyError(err, 'Speech synthesis failed.');
    console.warn(`TTS API warning (${status}): ${message}`);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
