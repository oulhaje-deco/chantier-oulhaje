import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

// Free-tier defaults: no paid models, no billing requirements
const FREE_GEMINI_MODEL = 'gemini-helium';
const DEFAULT_ELEVENLABS_VOICE_ID = '21m00Tcm4TlvDq8ikWAM';
const ELEVENLABS_VOICE_ID_RE = /^[A-Za-z0-9]{10,40}$/;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getSafeElevenLabsVoiceId(): string {
  const candidate = process.env.ELEVENLABS_VOICE_ID?.trim() || '';
  return ELEVENLABS_VOICE_ID_RE.test(candidate) ? candidate : DEFAULT_ELEVENLABS_VOICE_ID;
}

// Public boolean-only capability status (never exposes keys or secrets)
app.get('/api/free-status', (_req: Request, res: Response) => {
  res.json({
    freeForever: true,
    hosting: 'vercel-hobby',
    browserSpeechFree: true,
    elevenLabsConfigured: Boolean(process.env.ELEVENLABS_API_KEY?.trim()),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    geminiModel: FREE_GEMINI_MODEL,
  });
});

// Optional ElevenLabs free-tier TTS proxy with automatic browser speechSynthesis fallback
app.post('/api/tts', async (req: Request, res: Response) => {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    res.json({ ok: false, fallback: true, reason: 'not_configured' });
    return;
  }

  const rawText = req.body?.text;
  if (typeof rawText !== 'string') {
    res.status(400).json({ ok: false, fallback: true, reason: 'invalid_text' });
    return;
  }
  const text = rawText.trim().slice(0, 600);
  if (!text) {
    res.status(400).json({ ok: false, fallback: true, reason: 'invalid_text' });
    return;
  }

  const voiceId = getSafeElevenLabsVoiceId();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);

  try {
    const upstream = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
        },
      }),
      signal: controller.signal,
    });

    if (!upstream.ok) {
      const reason =
        upstream.status === 401 || upstream.status === 402 || upstream.status === 403 || upstream.status === 429
          ? 'quota_exhausted'
          : 'unavailable';
      res.json({ ok: false, fallback: true, reason });
      return;
    }

    const audioBuffer = Buffer.from(await upstream.arrayBuffer());
    if (audioBuffer.length === 0) {
      res.json({ ok: false, fallback: true, reason: 'unavailable' });
      return;
    }

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store');
    res.send(audioBuffer);
  } catch {
    res.json({ ok: false, fallback: true, reason: 'unavailable' });
  } finally {
    clearTimeout(timeout);
  }
});

// Optional Gemini free-tier text endpoint (strictly gemini-helium, store: false)
app.post('/api/gemini', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.json({ ok: false, fallback: true, reason: 'not_configured' });
    return;
  }

  const rawPrompt = req.body?.prompt;
  if (typeof rawPrompt !== 'string') {
    res.status(400).json({ ok: false, fallback: true, reason: 'invalid_prompt' });
    return;
  }
  const prompt = rawPrompt.trim().slice(0, 1200);
  if (!prompt) {
    res.status(400).json({ ok: false, fallback: true, reason: 'invalid_prompt' });
    return;
  }

  const rawLang = typeof req.body?.lang === 'string' ? req.body.lang.trim().slice(0, 16) : 'dar';
  const systemInstruction =
    `You are a concise, helpful assistant for a painting and decoration workshops manager app (STE BELHAJ). ` +
    `Reply strictly in the user's language (hint: ${rawLang}). Never ask for money, subscriptions, or API keys.`;

  try {
    const interaction = await ai.interactions.create({
      model: FREE_GEMINI_MODEL,
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
    });
    const text = interaction.output_text?.trim();
    if (!text) {
      res.json({ ok: false, fallback: true, reason: 'unavailable' });
      return;
    }
    res.json({ ok: true, text, model: FREE_GEMINI_MODEL });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    const reason = status === 429 || status === 403 ? 'quota_exhausted' : 'unavailable';
    res.json({ ok: false, fallback: true, reason });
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
