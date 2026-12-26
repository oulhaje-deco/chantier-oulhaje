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
  Play,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../store/useAppStore';
import { AIMessage, AIProposedAction, LanguageCode } from '../types';
import { uid } from '../utils/calculations';
import { answerLocally, detectMessageLanguage } from '../utils/aiFastPath';
import { splitIntoSpans, TextSpanChunk } from '../utils/speechChunks';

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

function readFullAnswerLabel(code: LanguageCode): string {
  switch (code) {
    case 'fr':
      return 'Lire toute la réponse';
    case 'en':
      return 'Read full answer';
    case 'es':
      return 'Leer respuesta completa';
    case 'ar':
      return 'اقرأ الجواب كاملاً';
    case 'zgh':
      return 'Ɣer tiririt meṛṛa';
    case 'dar':
    default:
      return 'قرا الجواب كامل';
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

const VOICE_MODE_KEY = 'modir_awrach_ai_voice_mode_v1';

function loadInitialVoiceMode(): boolean {
  try {
    return localStorage.getItem(VOICE_MODE_KEY) !== 'text_only';
  } catch {
    return true;
  }
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface ResumeState {
  msgId: string;
  chunks: TextSpanChunk[];
  nextChunkIndex: number;
  targetLang: LanguageCode;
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
  chunks: TextSpanChunk[];
  currentIndex: number;
  playing: boolean;
  watchdogTimer: ReturnType<typeof setTimeout> | null;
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
  const [recording, setRecording] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [voiceMode, setVoiceMode] = useState<boolean>(loadInitialVoiceMode);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [activeSpeech, setActiveSpeech] = useState<ActiveSpeechState | null>(null);
  const [pausedMap, setPausedMap] = useState<Record<string, { nextIndex: number; total: number }>>({});
  const [playedOnceIds, setPlayedOnceIds] = useState<Record<string, boolean>>({});

  const endRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const resumeRef = useRef<Map<string, ResumeState>>(new Map());
  const playbackRunIdRef = useRef(0);
  const sessionRef = useRef<PlaybackSession | null>(null);

  const conversationLangRef = useRef<LanguageCode>(lang);
  const hasUserMessageRef = useRef(false);

  const messagesRef = useRef<AIMessage[]>(messages);
  messagesRef.current = messages;
  const voiceModeRef = useRef(voiceMode);
  voiceModeRef.current = voiceMode;

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.getVoices();
      const handleVoices = () => window.speechSynthesis.getVoices();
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
  }, [messages, recording]);

  const saveResumeSnapshot = useCallback((sess: PlaybackSession) => {
    if (sess.currentIndex >= sess.chunks.length || sess.chunks.length === 0) return;
    const chunks = [...sess.chunks];
    const safeIndex = Math.max(0, Math.min(sess.currentIndex, Math.max(0, chunks.length - 1)));
    resumeRef.current.set(sess.msgId, {
      msgId: sess.msgId,
      chunks,
      nextChunkIndex: safeIndex,
      targetLang: sess.targetLang,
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
      if (sess) {
        if (sess.watchdogTimer) {
          clearTimeout(sess.watchdogTimer);
          sess.watchdogTimer = null;
        }
        if (preserveResume && sess.currentIndex < sess.chunks.length) {
          saveResumeSnapshot(sess);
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
      setPlayingMsgId(null);
      setActiveSpeech(null);
    },
    [clearResumeState, saveResumeSnapshot]
  );

  const stopRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setRecording(false);
  }, []);

  useEffect(() => {
    if (!aiOpen) {
      stopRecognition();
      stopAudioPlayback();
    }
    return () => {
      stopRecognition();
      stopAudioPlayback();
    };
  }, [aiOpen, stopAudioPlayback, stopRecognition]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && sessionRef.current) {
        stopAudioPlayback(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [stopAudioPlayback]);

  const advanceSession = useCallback(
    (sess: PlaybackSession) => {
      if (playbackRunIdRef.current !== sess.runId) return;
      if (sess.watchdogTimer) {
        clearTimeout(sess.watchdogTimer);
        sess.watchdogTimer = null;
      }
      if (sess.playing) return;

      if (sess.currentIndex >= sess.chunks.length) {
        clearResumeState(sess.msgId);
        setPlayedOnceIds((prev) => ({ ...prev, [sess.msgId]: true }));
        setPlayingMsgId(null);
        setActiveSpeech(null);
        if (sessionRef.current === sess) sessionRef.current = null;
        return;
      }

      const chunk = sess.chunks[sess.currentIndex];
      if (!chunk || !chunk.spokenText) {
        sess.currentIndex += 1;
        advanceSession(sess);
        return;
      }

      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        saveResumeSnapshot(sess);
        setPlayingMsgId(null);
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

        sess.playing = true;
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
          sess.currentIndex += 1;
          advanceSession(sess);
        };

        const handleInterrupt = (showErr: boolean) => {
          if (settled || playbackRunIdRef.current !== sess.runId) return;
          settled = true;
          if (sess.watchdogTimer) {
            clearTimeout(sess.watchdogTimer);
            sess.watchdogTimer = null;
          }
          sess.playing = false;
          saveResumeSnapshot(sess);
          setPlayingMsgId(null);
          setActiveSpeech(null);
          if (showErr && !sess.isAuto) setErrorMsg(t.ai.audioError);
          if (sessionRef.current === sess) sessionRef.current = null;
        };

        utter.onstart = () => {
          if (playbackRunIdRef.current !== sess.runId) return;
          setPlayingMsgId(sess.msgId);
          syncUiState();
        };
        utter.onend = () => finishChunk();
        utter.onerror = (ev) => {
          if (ev.error === 'canceled' || ev.error === 'interrupted') {
            handleInterrupt(false);
          } else {
            handleInterrupt(true);
          }
        };

        const expectedMs = Math.max(15000, chunk.spokenText.length * 165);
        const checkStall = () => {
          if (settled || playbackRunIdRef.current !== sess.runId) return;
          if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
            sess.watchdogTimer = setTimeout(checkStall, 4000);
            return;
          }
          handleInterrupt(false);
        };
        sess.watchdogTimer = setTimeout(checkStall, expectedMs);

        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        window.speechSynthesis.speak(utter);
      } catch {
        sess.playing = false;
        saveResumeSnapshot(sess);
        setPlayingMsgId(null);
        setActiveSpeech(null);
        if (!sess.isAuto) setErrorMsg(t.ai.audioError);
        if (sessionRef.current === sess) sessionRef.current = null;
      }
    },
    [clearResumeState, saveResumeSnapshot, t.ai.audioError]
  );

  const playMessageFrom = useCallback(
    (
      msg: AIMessage,
      options: { isAuto?: boolean; startIndex?: number; chunksOverride?: TextSpanChunk[] } = {}
    ) => {
      if (!msg.text.trim()) return;
      const targetLang = msg.replyLang || conversationLangRef.current || lang;
      const chunks = options.chunksOverride?.length
        ? options.chunksOverride
        : splitIntoSpans(msg.text, 155);
      if (chunks.length === 0) return;

      const startIndex = Math.max(0, Math.min(options.startIndex ?? 0, chunks.length - 1));
      stopAudioPlayback(false);
      const runId = playbackRunIdRef.current;

      const sess: PlaybackSession = {
        runId,
        msgId: msg.id,
        targetLang,
        isAuto: options.isAuto ?? false,
        chunks,
        currentIndex: startIndex,
        playing: false,
        watchdogTimer: null,
      };
      sessionRef.current = sess;
      advanceSession(sess);
    },
    [advanceSession, lang, stopAudioPlayback]
  );

  const speakFullMessage = useCallback(
    (msg: AIMessage, isAuto = false) => {
      playMessageFrom(msg, { isAuto, startIndex: 0 });
    },
    [playMessageFrom]
  );

  const resumeMessage = (msg: AIMessage) => {
    setErrorMsg(null);
    const saved = resumeRef.current.get(msg.id);
    if (!saved) {
      speakFullMessage(msg, false);
      return;
    }
    playMessageFrom(msg, {
      isAuto: false,
      startIndex: saved.nextChunkIndex,
      chunksOverride: saved.chunks,
    });
  };

  const replayFullMessage = (msg: AIMessage) => {
    setErrorMsg(null);
    clearResumeState(msg.id);
    playMessageFrom(msg, { isAuto: false, startIndex: 0 });
  };

  const toggleSpeakMessage = (msg: AIMessage) => {
    setErrorMsg(null);
    if (playingMsgId === msg.id) {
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
    setVoiceMode((prev) => {
      const next = !prev;
      if (!next) stopAudioPlayback(true);
      return next;
    });
  };

  const sendMessage = useCallback(
    (textToSend?: string) => {
      const content = (textToSend ?? input).trim();
      if (!content) return;

      stopAudioPlayback(false);
      setErrorMsg(null);

      // Always answer 100% locally from app data in the exact detected language — no API or internet required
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

      const { reply, proposedAction } = answerLocally(content, data, replyLang, currency, nowMs);
      const aiMsg: AIMessage = {
        id: uid('msg'),
        role: 'assistant',
        text: reply,
        timestamp: new Date().toISOString(),
        replyLang,
        proposedAction,
      };

      setMessages((prev) => [...prev, userMsg, aiMsg]);
      setInput('');

      if (voiceModeRef.current) {
        speakFullMessage(aiMsg, true);
      }
    },
    [currency, data, input, nowMs, speakFullMessage, stopAudioPlayback]
  );

  const toggleVoice = () => {
    setErrorMsg(null);

    if (recording) {
      try {
        recognitionRef.current?.stop();
      } catch {
        stopRecognition();
      }
      return;
    }

    const RecognitionCtor = getSpeechRecognitionCtor();
    if (!RecognitionCtor) {
      setErrorMsg(t.ai.voiceUnsupported);
      return;
    }

    stopAudioPlayback();

    try {
      const rec = new RecognitionCtor();
      rec.lang = getBcp47Locale(conversationLangRef.current || lang);
      rec.continuous = false;
      rec.interimResults = false;

      let gotTranscript = false;
      rec.onresult = (ev) => {
        const last = ev.results?.[ev.results.length - 1];
        const transcript = (last?.[0]?.transcript || '').trim();
        if (transcript) {
          gotTranscript = true;
          sendMessage(transcript);
        }
      };

      rec.onerror = (ev) => {
        stopRecognition();
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setErrorMsg(t.ai.micPermissionDenied);
        } else if (ev.error === 'audio-capture') {
          setErrorMsg(t.ai.micNotFound);
        } else if (ev.error === 'no-speech') {
          setErrorMsg(t.ai.noSpeechDetected);
        } else {
          setErrorMsg(t.ai.voiceUnsupported);
        }
      };

      rec.onend = () => {
        recognitionRef.current = null;
        setRecording(false);
        if (!gotTranscript) {
          // Keep quiet on normal manual cancel
        }
      };

      recognitionRef.current = rec;
      setRecording(true);
      rec.start();
    } catch {
      stopRecognition();
      setErrorMsg(t.ai.voiceUnsupported);
    }
  };

  const handleConfirmAction = (msgId: string, action: AIProposedAction) => {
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

  const isAudioActive = Boolean(playingMsgId);

  if (!aiOpen) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end">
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
            const activeSpan = activeSpeech?.msgId === m.id ? activeSpeech : null;
            const pausedInfo = pausedMap[m.id];
            const wasPlayed = Boolean(playedOnceIds[m.id]);

            const renderSyncedText = () => {
              if (!activeSpan || activeSpan.end <= activeSpan.start || activeSpan.end > m.text.length) {
                return m.text;
              }
              return (
                <>
                  {m.text.slice(0, activeSpan.start)}
                  <mark className="bg-[#0F4C5C]/15 dark:bg-cyan-500/25 text-inherit rounded px-0.5 transition-colors">
                    {m.text.slice(activeSpan.start, activeSpan.end)}
                  </mark>
                  {m.text.slice(activeSpan.end)}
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
                </div>

                {m.role === 'assistant' && m.text.trim() && (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {isPlaying ? (
                      <>
                        <button
                          type="button"
                          onClick={() => stopAudioPlayback(true)}
                          aria-label={t.ai.stopAudio}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#0F4C5C] text-white dark:bg-cyan-600 transition-colors"
                        >
                          <Square className="w-3 h-3 fill-current" />
                          <span>{t.ai.stopAudio}</span>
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
                        onClick={() => replayFullMessage(m)}
                        aria-label={readFullAnswerLabel(m.replyLang || lang)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                      >
                        {wasPlayed ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{readFullAnswerLabel(m.replyLang || lang)}</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{readFullAnswerLabel(m.replyLang || lang)}</span>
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
              disabled={recording}
              onClick={() => sendMessage(q)}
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
            </div>
            <button
              type="button"
              onClick={stopRecognition}
              className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-red-100 dark:hover:bg-red-900/40"
            >
              {t.cancel}
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={toggleVoice}
            aria-label={recording ? t.ai.stopAndSend : t.ai.listening}
            title={recording ? t.ai.stopAndSend : undefined}
            className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors shrink-0 ${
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
            disabled={recording}
            onChange={(e) => setInput(e.target.value)}
            placeholder={recording ? t.ai.listening : t.ai.placeholder}
            className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F4C5C]/40 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!input.trim() || recording}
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
