import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Mic,
  Square,
  Send,
  CheckCircle2,
  Sparkles,
  Volume2,
  VolumeX,
  Loader2,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../store/useAppStore';
import { AIMessage, AIProposedAction, LanguageCode } from '../types';
import { uid } from '../utils/calculations';
import {
  buildSelectiveContext,
  detectMessageLanguage,
  tryInstantLocalAnswer,
} from '../utils/aiFastPath';
import {
  cleanForSpeech,
  extractStreamSegments,
  splitIntoSpans,
  TextSpanChunk,
} from '../utils/speechChunks';

function getBcp47Locale(code: LanguageCode): string {
  switch (code) {
    case 'fr':
    case 'zgh':
      return 'fr-FR';
    case 'en':
      return 'en-US';
    case 'es':
      return 'es-ES';
    case 'ar':
      return 'ar-SA';
    case 'dar':
    default:
      return 'ar-MA';
  }
}

function findBestSpeechVoice(locale: string): SpeechSynthesisVoice | undefined {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
  const voices = window.speechSynthesis.getVoices();
  const exact = voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase());
  if (exact) return exact;
  const prefix = locale.slice(0, 2).toLowerCase();
  return voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
}

const MAX_RECORD_SECONDS = 60;
const VOICE_MODE_KEY = 'modir_awrach_ai_voice_mode_v1';
const SILENT_WAV_DATA_URL =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function loadInitialVoiceMode(): boolean {
  try {
    return localStorage.getItem(VOICE_MODE_KEY) !== 'text_only';
  } catch {
    return true;
  }
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(new Error('Failed to read audio recording.'));
    reader.readAsDataURL(blob);
  });
}

async function safeParseJson(resp: Response): Promise<Record<string, unknown>> {
  const contentType = resp.headers.get('content-type') || '';
  const text = await resp.text();
  if (!text) return {};
  const trimmed = text.trim();
  if (!contentType.includes('application/json') && (trimmed.startsWith('<') || contentType.includes('text/html'))) {
    return {};
  }
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function localizedApiError(
  status: number,
  json: Record<string, unknown>,
  replyLang: LanguageCode,
  fallback: string
): string {
  if (typeof json.error === 'string' && json.error.trim() && !json.error.trim().startsWith('<')) {
    return json.error.trim();
  }
  if (status === 404 || status === 503) {
    switch (replyLang) {
      case 'fr':
        return 'Le service IA n’est pas disponible sur ce serveur pour le moment.';
      case 'en':
        return 'The AI service is not available on this server right now.';
      case 'es':
        return 'El servicio de IA no está disponible en este servidor por ahora.';
      case 'ar':
        return 'خدمة المساعد الذكي غير مهيأة على الخادم حالياً.';
      case 'zgh':
        return 'Tanafut n umallal ur telli da tura.';
      case 'dar':
      default:
        return 'المساعد الذكي ما مفعّلش فهاد السيرفر دابا.';
    }
  }
  return fallback;
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface ResumeState {
  msgId: string;
  chunks: TextSpanChunk[];
  nextChunkIndex: number;
  audioOffsetSec: number;
  targetLang: LanguageCode;
  interrupted: boolean;
}

interface ActiveSpeechState {
  msgId: string;
  chunkIndex: number;
  totalChunks: number;
  start: number;
  end: number;
}

interface PlaybackSession {
  runId: number;
  msgId: string;
  targetLang: LanguageCode;
  isAuto: boolean;
  // Streaming mode appends text live; fixed mode already knows all chunks
  streamMode: boolean;
  streamBuffer: string;
  streamCursor: number; // raw character offset already turned into chunks
  streamFinished: boolean;
  chunks: TextSpanChunk[];
  currentIndex: number;
  playing: boolean;
  // Cached Gemini WAV audio URLs indexed by chunk index
  geminiUrls: Map<number, string>;
  geminiPending: Map<number, Promise<string | null>>;
  geminiControllers: Set<AbortController>;
  // Offset to seek into when resuming mid-Gemini-WAV chunk
  pendingSeekSec: number;
  // Track engine for current run
  useBrowserForRest: boolean;
  // Watchdog timer for stalled SpeechSynthesis utterances
  watchdogTimer: ReturnType<typeof setTimeout> | null;
}

function buildLiveSpan(index: number, rawText: string, start: number): TextSpanChunk {
  return {
    index,
    rawText,
    spokenText: cleanForSpeech(rawText),
    start,
    end: start + rawText.length,
  };
}

export const AIAssistantDrawer: React.FC = () => {
  const { aiOpen, setAiOpen, data, lang, currency, t, executeAIAction, nowMs } = useApp();
  const [messages, setMessages] = useState<AIMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: t.ai.welcome,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [voiceMode, setVoiceMode] = useState<boolean>(loadInitialVoiceMode);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [loadingAudioMsgId, setLoadingAudioMsgId] = useState<string | null>(null);
  const [activeSpeech, setActiveSpeech] = useState<ActiveSpeechState | null>(null);
  const [pausedMap, setPausedMap] = useState<Record<string, { nextIndex: number; total: number }>>({});
  const [playedOnceIds, setPlayedOnceIds] = useState<Record<string, boolean>>({});

  const endRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelRecordRef = useRef(false);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUnlockedRef = useRef(false);
  const audioCacheRef = useRef<Map<string, Map<number, string>>>(new Map());
  const resumeRef = useRef<Map<string, ResumeState>>(new Map());
  const playbackRunIdRef = useRef(0);
  const sessionRef = useRef<PlaybackSession | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);

  // Persisted detected language across the conversation thread
  const conversationLangRef = useRef<LanguageCode>(lang);
  const hasUserMessageRef = useRef(false);
  const geminiCooldownUntilRef = useRef<number>(0);

  const messagesRef = useRef<AIMessage[]>(messages);
  messagesRef.current = messages;
  const voiceModeRef = useRef(voiceMode);
  voiceModeRef.current = voiceMode;

  // Warm up browser SpeechSynthesis voices early so exact Arabic/French/English voice is available
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.getVoices();
      const handleVoices = () => {
        window.speechSynthesis.getVoices();
      };
      window.speechSynthesis.addEventListener?.('voiceschanged', handleVoices);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', handleVoices);
      };
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (!hasUserMessageRef.current) {
      conversationLangRef.current = lang;
    }
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(VOICE_MODE_KEY, voiceMode ? 'voice_and_text' : 'text_only');
    } catch {
      // ignore
    }
  }, [voiceMode]);

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.id === 'welcome' ? { ...m, text: t.ai.welcome } : m))
    );
  }, [t.ai.welcome]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, transcribing]);

  // Unlock persistent <audio> element on a user gesture for reliable mobile playback
  const unlockAudio = useCallback(() => {
    if (audioUnlockedRef.current) return;
    const el = audioElRef.current;
    if (!el) return;
    try {
      el.src = SILENT_WAV_DATA_URL;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            el.pause();
            el.currentTime = 0;
            audioUnlockedRef.current = true;
          })
          .catch(() => {
            // browser may require a later direct gesture
          });
      }
    } catch {
      // ignore
    }
  }, []);

  const saveResumeSnapshot = useCallback((sess: PlaybackSession, offsetSec: number, interrupted: boolean) => {
    // Only persist resume if there is still unread content ahead
    if (sess.currentIndex >= sess.chunks.length && sess.streamFinished) return;
    if (sess.chunks.length === 0) return;

    // Keep exact live/fixed chunk array so nextChunkIndex maps to the exact stopped sentence
    const chunks = [...sess.chunks];
    const safeIndex = Math.max(0, Math.min(sess.currentIndex, Math.max(0, chunks.length - 1)));
    resumeRef.current.set(sess.msgId, {
      msgId: sess.msgId,
      chunks,
      nextChunkIndex: safeIndex,
      audioOffsetSec: Math.max(0, offsetSec),
      targetLang: sess.targetLang,
      interrupted,
    });
    setPausedMap((prev) => ({
      ...prev,
      [sess.msgId]: { nextIndex: safeIndex, total: chunks.length },
    }));
  }, []);

  const clearResumeState = useCallback((msgId: string) => {
    resumeRef.current.delete(msgId);
    setPausedMap((prev) => {
      if (!(msgId in prev)) return prev;
      const next = { ...prev };
      delete next[msgId];
      return next;
    });
  }, []);

  const stopAudioPlayback = useCallback(
    (preserveResume = true) => {
      playbackRunIdRef.current += 1;
      const sess = sessionRef.current;
      const el = audioElRef.current;
      const currentAudioTime = el && !el.paused ? el.currentTime || 0 : el?.currentTime || 0;

      if (sess) {
        if (sess.watchdogTimer) {
          clearTimeout(sess.watchdogTimer);
          sess.watchdogTimer = null;
        }
        sess.geminiControllers.forEach((c) => c.abort());
        sess.geminiControllers.clear();

        if (preserveResume && sess.currentIndex < sess.chunks.length) {
          saveResumeSnapshot(sess, sess.useBrowserForRest ? 0 : currentAudioTime, false);
        } else if (!preserveResume) {
          clearResumeState(sess.msgId);
        }
        sessionRef.current = null;
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      if (el) {
        el.onended = null;
        el.onerror = null;
        el.onloadedmetadata = null;
        el.pause();
        if (!preserveResume) {
          try {
            el.currentTime = 0;
          } catch {
            // ignore
          }
        }
      }
      setPlayingMsgId(null);
      setLoadingAudioMsgId(null);
      setActiveSpeech(null);
    },
    [clearResumeState, saveResumeSnapshot]
  );

  const releaseStream = useCallback(() => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setRecordSeconds(0);
  }, []);

  const cancelActiveRecording = useCallback(() => {
    cancelRecordRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    releaseStream();
    setRecording(false);
  }, [releaseStream]);

  useEffect(() => {
    if (!aiOpen) {
      streamAbortRef.current?.abort();
      cancelActiveRecording();
      stopAudioPlayback();
    }
    return () => {
      streamAbortRef.current?.abort();
      cancelActiveRecording();
      stopAudioPlayback();
    };
  }, [aiOpen, cancelActiveRecording, stopAudioPlayback]);

  // Save exact reading position if user switches apps or locks phone mid-reading
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && sessionRef.current) {
        stopAudioPlayback(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [stopAudioPlayback]);

  const fetchSingleChunkTts = useCallback(
    async (
      sess: PlaybackSession,
      chunkIndex: number,
      text: string
    ): Promise<string | null> => {
      const cachedMap = audioCacheRef.current.get(sess.msgId);
      const cached = cachedMap?.get(chunkIndex);
      if (cached) {
        sess.geminiUrls.set(chunkIndex, cached);
        return cached;
      }
      if (sess.geminiUrls.has(chunkIndex)) {
        return sess.geminiUrls.get(chunkIndex) || null;
      }
      if (sess.geminiPending.has(chunkIndex)) {
        return sess.geminiPending.get(chunkIndex)!;
      }
      if (sess.useBrowserForRest || Date.now() < geminiCooldownUntilRef.current) {
        sess.useBrowserForRest = true;
        return null;
      }

      const promise = (async () => {
        const controller = new AbortController();
        sess.geminiControllers.add(controller);
        const timeoutId = setTimeout(() => controller.abort(), 8000);
        try {
          const resp = await fetch('/api/assistant/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({ text, language: sess.targetLang }),
          });
          if (resp.status === 429) {
            geminiCooldownUntilRef.current = Date.now() + 10 * 60_000;
            sess.useBrowserForRest = true;
            return null;
          }
          const json = await safeParseJson(resp);
          if (json.fallbackToBrowser === true || json.quotaExceeded === true) {
            const retrySec =
              typeof json.retryAfterSec === 'number' && Number.isFinite(json.retryAfterSec)
                ? Math.max(60, Math.min(json.retryAfterSec, 1800))
                : 600;
            geminiCooldownUntilRef.current = Date.now() + retrySec * 1000;
            sess.useBrowserForRest = true;
            return null;
          }
          if (!resp.ok) {
            sess.useBrowserForRest = true;
            return null;
          }
          const rawChunks = Array.isArray(json.chunks)
            ? (json.chunks as Array<{ audioBase64?: string; mimeType?: string }>)
            : [];
          const base64 = rawChunks[0]?.audioBase64 ?? (typeof json.audioBase64 === 'string' ? json.audioBase64 : '');
          const mime = rawChunks[0]?.mimeType ?? (typeof json.mimeType === 'string' ? json.mimeType : 'audio/wav');
          if (!base64) {
            sess.useBrowserForRest = true;
            return null;
          }
          const url = `data:${mime};base64,${base64}`;
          sess.geminiUrls.set(chunkIndex, url);
          let msgCache = audioCacheRef.current.get(sess.msgId);
          if (!msgCache) {
            msgCache = new Map();
            audioCacheRef.current.set(sess.msgId, msgCache);
          }
          msgCache.set(chunkIndex, url);
          return url;
        } catch {
          sess.useBrowserForRest = true;
          return null;
        } finally {
          clearTimeout(timeoutId);
          sess.geminiControllers.delete(controller);
          sess.geminiPending.delete(chunkIndex);
        }
      })();

      sess.geminiPending.set(chunkIndex, promise);
      return promise;
    },
    []
  );

  // Unified sequential chunk runner: plays chunk[currentIndex], prefetches chunk[currentIndex+1],
  // highlights the exact active span, never cuts off, and preserves exact resume position on error/stop.
  const advanceSession = useCallback(
    (sess: PlaybackSession) => {
      if (playbackRunIdRef.current !== sess.runId) return;

      if (sess.watchdogTimer) {
        clearTimeout(sess.watchdogTimer);
        sess.watchdogTimer = null;
      }

      if (sess.playing) return;

      if (sess.currentIndex >= sess.chunks.length) {
        if (sess.streamFinished) {
          // Entire answer finished cleanly from start to finish!
          clearResumeState(sess.msgId);
          setPlayedOnceIds((prev) => ({ ...prev, [sess.msgId]: true }));
          setPlayingMsgId(null);
          setLoadingAudioMsgId(null);
          setActiveSpeech(null);
          if (sessionRef.current === sess) sessionRef.current = null;
        }
        return;
      }

      const chunk = sess.chunks[sess.currentIndex];
      if (!chunk || !chunk.spokenText) {
        sess.currentIndex += 1;
        advanceSession(sess);
        return;
      }

      const syncUiState = () => {
        setActiveSpeech({
          msgId: sess.msgId,
          chunkIndex: sess.currentIndex,
          totalChunks: sess.chunks.length,
          start: chunk.start,
          end: chunk.end,
        });
        setPlayedOnceIds((prev) => (prev[sess.msgId] ? prev : { ...prev, [sess.msgId]: true }));
      };

      const playViaBrowserChunk = () => {
        if (playbackRunIdRef.current !== sess.runId) return;
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          saveResumeSnapshot(sess, 0, true);
          setPlayingMsgId(null);
          setLoadingAudioMsgId(null);
          setActiveSpeech(null);
          if (!sess.isAuto) setErrorMsg(t.ai.audioError);
          if (sessionRef.current === sess) sessionRef.current = null;
          return;
        }

        try {
          const utter = new SpeechSynthesisUtterance(chunk.spokenText);
          const locale = getBcp47Locale(sess.targetLang);
          utter.lang = locale;
          const voice = findBestSpeechVoice(locale);
          if (voice) utter.voice = voice;
          utter.rate = 1.0;

          sess.playing = true;
          setLoadingAudioMsgId(null);
          setPlayingMsgId(sess.msgId);
          syncUiState();

          let settled = false;
          const finishChunk = () => {
            if (settled || playbackRunIdRef.current !== sess.runId) return;
            settled = true;
            if (sess.watchdogTimer) {
              clearTimeout(sess.watchdogTimer);
              sess.watchdogTimer = null;
            }
            sess.playing = false;
            sess.pendingSeekSec = 0;
            sess.currentIndex += 1;
            advanceSession(sess);
          };

          const handleChunkInterrupt = (showErr: boolean) => {
            if (settled || playbackRunIdRef.current !== sess.runId) return;
            settled = true;
            if (sess.watchdogTimer) {
              clearTimeout(sess.watchdogTimer);
              sess.watchdogTimer = null;
            }
            sess.playing = false;
            saveResumeSnapshot(sess, 0, true);
            setPlayingMsgId(null);
            setLoadingAudioMsgId(null);
            setActiveSpeech(null);
            if (showErr && !sess.isAuto) setErrorMsg(t.ai.audioError);
            if (sessionRef.current === sess) sessionRef.current = null;
          };

          utter.onstart = () => {
            if (playbackRunIdRef.current !== sess.runId) return;
            setLoadingAudioMsgId(null);
            setPlayingMsgId(sess.msgId);
            syncUiState();
          };
          utter.onend = () => {
            finishChunk();
          };
          utter.onerror = (ev) => {
            // If canceled intentionally, stopAudioPlayback already updated state
            if (ev.error === 'canceled' || ev.error === 'interrupted') {
              handleChunkInterrupt(false);
            } else {
              handleChunkInterrupt(true);
            }
          };

          // Safety watchdog in case mobile/desktop Chrome silently drops onend
          const expectedMs = Math.max(15000, chunk.spokenText.length * 165);
          const checkStall = () => {
            if (settled || playbackRunIdRef.current !== sess.runId) return;
            if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
              sess.watchdogTimer = setTimeout(checkStall, 4000);
              return;
            }
            handleChunkInterrupt(false);
          };
          sess.watchdogTimer = setTimeout(checkStall, expectedMs);

          window.speechSynthesis.speak(utter);
        } catch {
          sess.playing = false;
          saveResumeSnapshot(sess, 0, true);
          setPlayingMsgId(null);
          setLoadingAudioMsgId(null);
          setActiveSpeech(null);
          if (!sess.isAuto) setErrorMsg(t.ai.audioError);
          if (sessionRef.current === sess) sessionRef.current = null;
        }
      };

      // If using browser voice (either directly or after Gemini 429 cooldown), run immediately
      if (sess.useBrowserForRest || Date.now() < geminiCooldownUntilRef.current) {
        sess.useBrowserForRest = true;
        playViaBrowserChunk();
        return;
      }

      // Otherwise fetch/play Gemini TTS WAV chunk and prefetch the next chunk in background
      sess.playing = true;
      setLoadingAudioMsgId(sess.msgId);
      setPlayingMsgId(sess.msgId);
      syncUiState();

      void fetchSingleChunkTts(sess, sess.currentIndex, chunk.spokenText).then((audioUrl) => {
        if (playbackRunIdRef.current !== sess.runId) return;
        if (!audioUrl) {
          sess.playing = false;
          playViaBrowserChunk();
          return;
        }

        const el = audioElRef.current;
        if (!el) {
          sess.playing = false;
          playViaBrowserChunk();
          return;
        }

        // Prefetch the very next chunk immediately so transitions have zero dead air
        const nextIdx = sess.currentIndex + 1;
        if (nextIdx < sess.chunks.length && !sess.useBrowserForRest) {
          void fetchSingleChunkTts(sess, nextIdx, sess.chunks[nextIdx].spokenText);
        }

        setLoadingAudioMsgId(null);
        setPlayingMsgId(sess.msgId);
        syncUiState();

        const seekTarget = sess.pendingSeekSec;
        sess.pendingSeekSec = 0;

        el.src = audioUrl;
        el.onloadedmetadata = () => {
          if (playbackRunIdRef.current !== sess.runId) return;
          if (seekTarget > 0.2 && Number.isFinite(el.duration) && seekTarget < el.duration - 0.3) {
            try {
              el.currentTime = seekTarget;
            } catch {
              // ignore
            }
          }
        };
        el.onended = () => {
          if (playbackRunIdRef.current !== sess.runId) return;
          sess.playing = false;
          sess.currentIndex += 1;
          advanceSession(sess);
        };
        el.onerror = () => {
          if (playbackRunIdRef.current !== sess.runId) return;
          sess.playing = false;
          // Preserve exact chunk on audio failure and try browser fallback from THIS chunk
          sess.useBrowserForRest = true;
          playViaBrowserChunk();
        };

        const playPromise = el.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            if (playbackRunIdRef.current !== sess.runId) return;
            sess.playing = false;
            saveResumeSnapshot(sess, seekTarget, true);
            setPlayingMsgId(null);
            setLoadingAudioMsgId(null);
            setActiveSpeech(null);
            if (!sess.isAuto) setErrorMsg(t.ai.audioError);
            if (sessionRef.current === sess) sessionRef.current = null;
          });
        }
      });
    },
    [clearResumeState, fetchSingleChunkTts, saveResumeSnapshot, t.ai.audioError]
  );

  const createStreamSpeechController = useCallback(
    (msgId: string, targetLang: LanguageCode, isAuto: boolean) => {
      stopAudioPlayback(false);
      const runId = playbackRunIdRef.current;
      const sess: PlaybackSession = {
        runId,
        msgId,
        targetLang,
        isAuto,
        streamMode: true,
        streamBuffer: '',
        streamCursor: 0,
        streamFinished: false,
        chunks: [],
        currentIndex: 0,
        playing: false,
        geminiUrls: new Map(),
        geminiPending: new Map(),
        geminiControllers: new Set(),
        pendingSeekSec: 0,
        useBrowserForRest: Date.now() < geminiCooldownUntilRef.current,
        watchdogTimer: null,
      };
      sessionRef.current = sess;

      return {
        pushText: (delta: string) => {
          if (playbackRunIdRef.current !== runId) return;
          sess.streamBuffer += delta;
          const { ready, rest } = extractStreamSegments(sess.streamBuffer, 190);
          sess.streamBuffer = rest;
          for (const seg of ready) {
            const span = buildLiveSpan(sess.chunks.length, seg, sess.streamCursor);
            sess.streamCursor += seg.length;
            if (span.spokenText) {
              sess.chunks.push(span);
            }
          }
          // Pre-warm next chunk when Gemini TTS is active
          if (
            sess.playing &&
            !sess.useBrowserForRest &&
            sess.currentIndex + 1 < sess.chunks.length
          ) {
            const nIdx = sess.currentIndex + 1;
            void fetchSingleChunkTts(sess, nIdx, sess.chunks[nIdx].spokenText);
          }
          if (!sess.playing && sess.currentIndex < sess.chunks.length) {
            advanceSession(sess);
          }
        },
        finish: () => {
          if (playbackRunIdRef.current !== runId) return;
          const tail = sess.streamBuffer;
          sess.streamBuffer = '';
          if (tail && cleanForSpeech(tail)) {
            const spans = splitIntoSpans(tail, 190);
            for (const sp of spans) {
              sess.chunks.push(buildLiveSpan(sess.chunks.length, sp.rawText, sess.streamCursor + sp.start));
            }
            sess.streamCursor += tail.length;
          }
          sess.streamFinished = true;
          advanceSession(sess);
        },
      };
    },
    [advanceSession, fetchSingleChunkTts, stopAudioPlayback]
  );

  const playMessageFrom = useCallback(
    (
      msg: AIMessage,
      options: { isAuto?: boolean; startIndex?: number; audioOffsetSec?: number; chunksOverride?: TextSpanChunk[] } = {}
    ) => {
      if (!msg.text.trim()) return;
      const isAuto = options.isAuto ?? false;
      const targetLang = msg.replyLang || conversationLangRef.current || lang;
      const chunks = options.chunksOverride?.length
        ? options.chunksOverride
        : splitIntoSpans(msg.text, 190);
      if (chunks.length === 0) return;

      const startIndex = Math.max(0, Math.min(options.startIndex ?? 0, chunks.length - 1));

      stopAudioPlayback(false);
      const runId = playbackRunIdRef.current;

      const sess: PlaybackSession = {
        runId,
        msgId: msg.id,
        targetLang,
        isAuto,
        streamMode: false,
        streamBuffer: '',
        streamCursor: msg.text.length,
        streamFinished: true,
        chunks,
        currentIndex: startIndex,
        playing: false,
        geminiUrls: new Map(),
        geminiPending: new Map(),
        geminiControllers: new Set(),
        pendingSeekSec: options.audioOffsetSec ?? 0,
        useBrowserForRest: Date.now() < geminiCooldownUntilRef.current,
        watchdogTimer: null,
      };
      sessionRef.current = sess;
      advanceSession(sess);
    },
    [advanceSession, lang, stopAudioPlayback]
  );

  const speakFullMessage = useCallback(
    (msg: AIMessage, isAuto = false) => {
      playMessageFrom(msg, { isAuto, startIndex: 0, audioOffsetSec: 0 });
    },
    [playMessageFrom]
  );

  const resumeMessage = (msg: AIMessage) => {
    setErrorMsg(null);
    unlockAudio();
    const saved = resumeRef.current.get(msg.id);
    if (!saved) {
      speakFullMessage(msg, false);
      return;
    }
    playMessageFrom(msg, {
      isAuto: false,
      startIndex: saved.nextChunkIndex,
      audioOffsetSec: saved.audioOffsetSec,
      chunksOverride: saved.chunks,
    });
  };

  const replayFullMessage = (msg: AIMessage) => {
    setErrorMsg(null);
    unlockAudio();
    clearResumeState(msg.id);
    playMessageFrom(msg, { isAuto: false, startIndex: 0, audioOffsetSec: 0 });
  };

  const toggleSpeakMessage = (msg: AIMessage) => {
    setErrorMsg(null);
    unlockAudio();
    if (playingMsgId === msg.id || loadingAudioMsgId === msg.id) {
      stopAudioPlayback(true);
      return;
    }
    const saved = resumeRef.current.get(msg.id);
    if (saved) {
      resumeMessage(msg);
      return;
    }
    speakFullMessage(msg, false);
  };

  const toggleVoiceMode = () => {
    unlockAudio();
    setVoiceMode((prev) => {
      const next = !prev;
      if (!next) stopAudioPlayback(true);
      return next;
    });
  };

  const sendMessage = useCallback(
    async (textToSend?: string) => {
      const content = (textToSend ?? input).trim();
      if (!content || loading) return;

      streamAbortRef.current?.abort();
      stopAudioPlayback(false);
      unlockAudio();
      setErrorMsg(null);

      // Detect the dominant language of the user's message and persist it across the conversation
      const replyLang = detectMessageLanguage(content, conversationLangRef.current);
      conversationLangRef.current = replyLang;
      hasUserMessageRef.current = true;

      const userMsg: AIMessage = {
        id: uid('msg'),
        role: 'user',
        text: content,
        timestamp: new Date().toISOString(),
        replyLang,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');

      // FAST-PATH: Answer direct numeric questions instantly in the EXACT detected language
      const instantReply = tryInstantLocalAnswer(content, data, replyLang, currency, nowMs);
      if (instantReply) {
        const aiMsg: AIMessage = {
          id: uid('msg'),
          role: 'assistant',
          text: instantReply,
          timestamp: new Date().toISOString(),
          replyLang,
        };
        setMessages((prev) => [...prev, aiMsg]);
        if (voiceModeRef.current) {
          speakFullMessage(aiMsg, true);
        }
        return;
      }

      const priorHistory = messagesRef.current
        .filter((m) => m.id !== 'welcome')
        .slice(-4)
        .map((m) => ({ role: m.role, text: m.text }));

      const assistantMsgId = uid('msg');
      const speechPipe = voiceModeRef.current
        ? createStreamSpeechController(assistantMsgId, replyLang, true)
        : null;
      const abortCtrl = new AbortController();
      streamAbortRef.current = abortCtrl;

      setLoading(true);
      setStreamingMsgId(null);

      let accumulated = '';
      let bubbleCreated = false;
      let pendingAction: AIProposedAction | undefined;

      const ensureBubble = () => {
        if (!bubbleCreated) {
          bubbleCreated = true;
          setStreamingMsgId(assistantMsgId);
          setMessages((prev) => [
            ...prev,
            {
              id: assistantMsgId,
              role: 'assistant',
              text: '',
              timestamp: new Date().toISOString(),
              replyLang,
            },
          ]);
        }
      };

      try {
        const resp = await fetch('/api/assistant/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abortCtrl.signal,
          body: JSON.stringify({
            message: content,
            language: replyLang,
            history: priorHistory,
            context: buildSelectiveContext(content, data, currency, nowMs),
          }),
        });

        if (!resp.ok || !resp.body) {
          const json = await safeParseJson(resp);
          throw new Error(localizedApiError(resp.status, json, replyLang, t.ai.connectionError));
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let sseBuffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });

          const blocks = sseBuffer.split('\n\n');
          sseBuffer = blocks.pop() || '';

          for (const block of blocks) {
            if (!block.trim()) continue;
            let eventType = 'message';
            let dataRaw = '';
            for (const line of block.split('\n')) {
              if (line.startsWith('event:')) eventType = line.slice(6).trim();
              else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
            }
            if (!dataRaw) continue;

            let payload: Record<string, unknown> = {};
            try {
              payload = JSON.parse(dataRaw) as Record<string, unknown>;
            } catch {
              continue;
            }

            if (eventType === 'delta' && typeof payload.text === 'string' && payload.text) {
              ensureBubble();
              accumulated += payload.text;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantMsgId ? { ...m, text: accumulated } : m))
              );
              // Feed exact streamed text into the sequential speech controller
              speechPipe?.pushText(payload.text);
            } else if (eventType === 'action' && payload.proposedAction) {
              pendingAction = payload.proposedAction as AIProposedAction;
              ensureBubble();
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, proposedAction: pendingAction } : m
                )
              );
            } else if (eventType === 'error') {
              throw new Error(
                typeof payload.error === 'string' && payload.error
                  ? payload.error
                  : t.ai.connectionError
              );
            }
          }
        }

        if (!bubbleCreated && !accumulated.trim()) {
          throw new Error(t.ai.connectionError);
        }

        // Flush trailing text so 100% of the reply is spoken
        speechPipe?.finish();
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        speechPipe?.finish();
        setErrorMsg(err instanceof Error ? err.message : t.ai.connectionError);
      } finally {
        if (streamAbortRef.current === abortCtrl) streamAbortRef.current = null;
        setLoading(false);
        setStreamingMsgId(null);
      }
    },
    [
      input,
      loading,
      data,
      currency,
      nowMs,
      createStreamSpeechController,
      speakFullMessage,
      stopAudioPlayback,
      t.ai.connectionError,
      unlockAudio,
    ]
  );

  const transcribeAndSend = useCallback(
    async (audioBlob: Blob, rawMime: string) => {
      if (audioBlob.size < 800) {
        setErrorMsg(t.ai.noSpeechDetected);
        return;
      }
      setTranscribing(true);
      setErrorMsg(null);
      try {
        const audioBase64 = await blobToBase64(audioBlob);
        const vocab = [
          ...data.workshops.filter((w) => !w.archived).map((w) => w.title),
          ...data.workers.filter((w) => !w.archived).map((w) => w.name),
          ...data.stockItems.slice(0, 15).map((s) => s.name),
        ]
          .filter(Boolean)
          .join(', ');

        const resp = await fetch('/api/assistant/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            mimeType: rawMime || audioBlob.type || 'audio/webm',
            language: lang,
            vocabularyHint: vocab,
          }),
        });
        const json = await safeParseJson(resp);
        if (!resp.ok) {
          throw new Error(localizedApiError(resp.status, json, conversationLangRef.current || lang, t.ai.connectionError));
        }
        const transcript = typeof json.text === 'string' ? json.text.trim() : '';
        if (!transcript) {
          setErrorMsg(t.ai.noSpeechDetected);
          return;
        }
        await sendMessage(transcript);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : t.ai.connectionError);
      } finally {
        setTranscribing(false);
      }
    },
    [
      data.workshops,
      data.workers,
      data.stockItems,
      lang,
      sendMessage,
      t.ai.connectionError,
      t.ai.noSpeechDetected,
    ]
  );

  const toggleVoice = async () => {
    setErrorMsg(null);

    if (recording) {
      unlockAudio();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    if (transcribing || loading) return;

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg(t.ai.voiceUnsupported);
      return;
    }

    stopAudioPlayback();
    unlockAudio();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      cancelRecordRef.current = false;
      chunksRef.current = [];

      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onerror = () => {
        releaseStream();
        setRecording(false);
        setErrorMsg(t.ai.audioError);
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const recordedChunks = [...chunksRef.current];
        chunksRef.current = [];
        mediaRecorderRef.current = null;
        releaseStream();
        setRecording(false);

        if (cancelRecordRef.current) {
          cancelRecordRef.current = false;
          return;
        }
        const blob = new Blob(recordedChunks, { type: finalMime });
        void transcribeAndSend(blob, finalMime);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      setRecordSeconds(0);

      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORD_SECONDS && mediaRecorderRef.current?.state !== 'inactive') {
            mediaRecorderRef.current?.stop();
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      releaseStream();
      setRecording(false);
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMsg(t.ai.micPermissionDenied);
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setErrorMsg(t.ai.micNotFound);
      } else {
        setErrorMsg(t.ai.voiceUnsupported);
      }
    }
  };

  const handleConfirmAction = (msgId: string, action: AIProposedAction) => {
    unlockAudio();
    const targetMsg = messagesRef.current.find((m) => m.id === msgId);
    const replyLang = targetMsg?.replyLang || conversationLangRef.current || lang;
    const resultText = executeAIAction(action);
    const doneMsg: AIMessage = {
      id: uid('msg'),
      role: 'assistant',
      text: resultText,
      timestamp: new Date().toISOString(),
      replyLang,
    };
    setMessages((prev) => [
      ...prev.map((m) => (m.id === msgId ? { ...m, executed: true } : m)),
      doneMsg,
    ]);
    if (voiceModeRef.current) {
      speakFullMessage(doneMsg, true);
    }
  };

  const isAudioActive = Boolean(playingMsgId || loadingAudioMsgId);

  if (!aiOpen) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end">
      <audio ref={audioElRef} playsInline preload="auto" className="hidden" />

      <div className="fixed inset-0 bg-black/45 backdrop-blur-xs" onClick={() => setAiOpen(false)} />
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl border-s border-slate-200 dark:border-slate-800 flex flex-col">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#0F4C5C] dark:bg-cyan-600 text-white flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">
                  {t.ai.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {data.settings.companyName} · {t.aiAssistant}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAiOpen(false)}
              aria-label={t.close}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleVoiceMode}
              title={voiceMode ? t.ai.modeVoiceAndText : t.ai.modeTextOnly}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
                voiceMode
                  ? 'bg-[#0F4C5C]/10 border-[#0F4C5C]/30 text-[#0F4C5C] dark:bg-cyan-900/30 dark:border-cyan-700 dark:text-cyan-300'
                  : 'bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              {voiceMode ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{voiceMode ? t.ai.modeVoiceAndText : t.ai.modeTextOnly}</span>
            </button>

            {isAudioActive && (
              <button
                type="button"
                onClick={() => stopAudioPlayback(true)}
                aria-label={t.ai.stopVoice}
                className="min-h-[34px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>{t.ai.stopVoice}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((m) => {
            const isPlaying = playingMsgId === m.id;
            const isAudioLoading = loadingAudioMsgId === m.id;
            const isStreamingThis = streamingMsgId === m.id;
            const activeSpan = activeSpeech?.msgId === m.id ? activeSpeech : null;
            const pausedInfo = pausedMap[m.id];
            const wasPlayed = Boolean(playedOnceIds[m.id]);

            const renderSyncedText = () => {
              if (!activeSpan || activeSpan.end <= activeSpan.start || activeSpan.end > m.text.length) {
                return m.text;
              }
              const before = m.text.slice(0, activeSpan.start);
              const current = m.text.slice(activeSpan.start, activeSpan.end);
              const after = m.text.slice(activeSpan.end);
              return (
                <>
                  {before}
                  <mark className="bg-[#0F4C5C]/15 dark:bg-cyan-500/25 text-inherit rounded px-0.5 transition-colors">
                    {current}
                  </mark>
                  {after}
                </>
              );
            };

            return (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[#0F4C5C] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {m.role === 'assistant' ? renderSyncedText() : m.text}
                  {isStreamingThis && (
                    <span className="inline-block w-1.5 h-4 ms-1 align-middle bg-[#0F4C5C] dark:bg-cyan-400 animate-pulse rounded-xs" />
                  )}
                </div>

                {m.role === 'assistant' && m.text.trim() && (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {isPlaying || isAudioLoading ? (
                      <>
                        <button
                          type="button"
                          onClick={() => stopAudioPlayback(true)}
                          aria-label={t.ai.stopAudio}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#0F4C5C] text-white dark:bg-cyan-600 transition-colors"
                        >
                          {isAudioLoading ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>{t.ai.loadingAudio}</span>
                            </>
                          ) : (
                            <>
                              <Square className="w-3 h-3 fill-current" />
                              <span>{t.ai.stopAudio}</span>
                            </>
                          )}
                        </button>
                        {activeSpan && activeSpan.totalChunks > 1 && (
                          <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400 px-1">
                            {activeSpan.chunkIndex + 1}/{activeSpan.totalChunks}
                          </span>
                        )}
                      </>
                    ) : pausedInfo ? (
                      <>
                        <button
                          type="button"
                          onClick={() => resumeMessage(m)}
                          aria-label={t.ai.resumeAudio}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#0F4C5C] text-white dark:bg-cyan-600 hover:bg-[#0c3d4a] transition-colors"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>
                            {t.ai.resumeAudio}
                            {pausedInfo.total > 1 ? ` (${pausedInfo.nextIndex + 1}/${pausedInfo.total})` : ''}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => replayFullMessage(m)}
                          aria-label={t.ai.replayFull}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{t.ai.replayFull}</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => (wasPlayed ? replayFullMessage(m) : toggleSpeakMessage(m))}
                        aria-label={wasPlayed ? t.ai.replayFull : t.ai.listen}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                      >
                        {wasPlayed ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{t.ai.replayFull}</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{t.ai.listen}</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                )}

                {m.proposedAction && (
                  <div className="mt-2 max-w-[92%] w-full rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3">
                    <p className="text-[13px] font-medium text-amber-800 dark:text-amber-200 mb-2">
                      {m.proposedAction.label}
                    </p>
                    {m.executed ? (
                      <div className="flex items-center gap-1.5 text-[13px] font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{t.ai.actionDone}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleConfirmAction(m.id, m.proposedAction!)}
                        className="min-h-[38px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[13px] font-semibold transition-colors"
                      >
                        {t.ai.confirmAction}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {transcribing && (
            <div className="flex items-end flex-col">
              <div className="rounded-2xl px-3.5 py-2.5 bg-[#0F4C5C]/10 dark:bg-cyan-900/30 text-[#0F4C5C] dark:text-cyan-300 text-xs font-medium inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{t.ai.transcribing}</span>
              </div>
            </div>
          )}

          {loading && !streamingMsgId && (
            <div className="flex items-start">
              <div className="rounded-2xl px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0F4C5C] dark:bg-cyan-400 animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0F4C5C] dark:bg-cyan-400 animate-bounce [animation-delay:120ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0F4C5C] dark:bg-cyan-400 animate-bounce [animation-delay:240ms]" />
                </span>
                <span>{t.ai.typing}</span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 text-[13px] text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}
          <div ref={endRef} />
        </div>

        <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 overflow-x-auto flex gap-2">
          {t.ai.quickPrompts.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading || transcribing || recording}
              onClick={() => {
                unlockAudio();
                void sendMessage(q);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 text-[13px] text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors"
            >
              {q}
            </button>
          ))}
        </div>

        {recording && (
          <div className="px-4 py-2 bg-red-50 dark:bg-red-950/40 border-t border-red-200 dark:border-red-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[13px] font-medium text-red-700 dark:text-red-300">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
              <span>{t.ai.listening}</span>
              <span className="tabular-nums text-xs">{formatSeconds(recordSeconds)}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancelActiveRecording}
                className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-red-100 dark:hover:bg-red-900/40"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => void toggleVoice()}
                className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                {t.ai.stopAndSend}
              </button>
            </div>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            unlockAudio();
            void sendMessage();
          }}
          className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
        >
          <button
            type="button"
            disabled={transcribing || loading}
            onClick={() => void toggleVoice()}
            aria-label={recording ? t.ai.stopAndSend : t.ai.listening}
            title={recording ? t.ai.stopAndSend : undefined}
            className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors shrink-0 disabled:opacity-40 ${
              recording
                ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {recording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-5 h-5" />}
          </button>
          <input
            type="text"
            value={input}
            disabled={recording || transcribing}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              recording ? t.ai.listening : transcribing ? t.ai.transcribing : t.ai.placeholder
            }
            className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F4C5C]/40 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading || recording || transcribing}
            aria-label={t.ai.send}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0F4C5C] hover:bg-[#0c3d4a] disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
