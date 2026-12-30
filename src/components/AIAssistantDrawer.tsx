import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Mic,
  Square,
  Send,
  CheckCircle2,
  Volume2,
  VolumeX,
  Trash2,
  RotateCcw,
  ShieldCheck,
  FileText,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../store/useAppStore';
import { AICard, AIMessage, AIProposedAction, LanguageCode } from '../types';
import { formatMoney, uid } from '../utils/calculations';
import { askOmniAssistant } from '../utils/omniAssistant';
import { detectLanguageDetails, getBcp47LocaleForLang } from '../utils/assistantI18n';
import { splitIntoSpans, TextSpanChunk } from '../utils/speechChunks';
import { convertTextForDarijaSpeech } from '../utils/darijaNumbers';
import { convertTextForFrenchSpeech } from '../utils/frenchNumbers';
import {
  isArabicVoice,
  resolveTextVoiceTarget,
  selectVoiceForLocale,
  waitForSpeechVoices,
} from '../utils/voiceMatcher';
import { fetchElevenLabsAudio, isElevenLabsReadySync, prefetchFreeTtsStatus } from '../utils/freeTts';

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0?: { transcript?: string };
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<SpeechRecognitionResultLike> }) => void) | null;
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

function getBcp47Locale(code: LanguageCode, sampleText?: string): string {
  return getBcp47LocaleForLang(code, sampleText);
}

function findBestSpeechVoice(locale: string): SpeechSynthesisVoice | undefined {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
  const voices = window.speechSynthesis.getVoices() || [];
  if (voices.length === 0) return undefined;
  const picked = selectVoiceForLocale(voices, locale);
  if (locale.toLowerCase().startsWith('ar') && picked.missingArabicVoice) return undefined;
  return picked.voice;
}

function unlockSpeechSynthesis(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.getVoices();
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
    // Prime the audio engine during a real user gesture so later auto-speak after silence is allowed
    const primer = new SpeechSynthesisUtterance(' ');
    const arVoice = findBestSpeechVoice('ar-MA');
    primer.lang = arVoice ? arVoice.lang : 'ar-MA';
    if (arVoice) primer.voice = arVoice;
    primer.volume = 0;
    primer.rate = 1.0;
    primer.pitch = 1;
    window.speechSynthesis.speak(primer);
  } catch {
    // ignore
  }
}

const VOICE_MODE_KEY = 'modir_awrach_omni_voice_v3';

const OWNER_QUICK_QUESTIONS = [
  'شنو واقع فـ المشروع عندي؟',
  'شحال ربحت؟',
  'شحال كيتسالو الخدامة؟',
  'شحال كيتسالوني الكليان؟',
  'شحال بقات سلعة؟',
  'شنو وقع في الشانطي دابا؟',
];

const WORKER_QUICK_QUESTIONS = [
  'شنو وقع في الشانطي دابا؟',
  'شحال بقات سلعة؟',
  'شكون خدام دابا؟',
  'شنو الأوراش النشيطة؟',
];

function createWelcomeMessage(isOwner: boolean): AIMessage {
  return {
    id: 'omni-welcome',
    role: 'assistant',
    replyLang: 'dar',
    timestamp: new Date().toISOString(),
    text: isOwner
      ? 'وعليكم السلام سيدي الحاج. أنا المساعد الشامل، كنجاوبك غير من الضاطا ديال السيت بلا تخمين وبلا مفتاح خارجي. سولني بالصوت ولا كتب سؤالك.'
      : 'مرحبا! أنا المساعد، تقدر تسولني غير على الأوراش، المهام، الملاحظات، والكميات ديال السلعة.',
  };
}

function cardToneClasses(tone?: AICard['tone']): string {
  switch (tone) {
    case 'good':
      return 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300';
    case 'warn':
      return 'border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300';
    case 'bad':
      return 'border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-300';
    default:
      return 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white';
  }
}

export const AIAssistantDrawer: React.FC = () => {
  const { aiOpen, setAiOpen, data, centralSnapshot, lang, currency, userRole, executeAIAction, nowMs } = useApp();
  const isOwner = userRole === 'owner';

  const [messages, setMessages] = useState<AIMessage[]>([createWelcomeMessage(isOwner)]);
  const [input, setInput] = useState('');
  const [recording, setRecording] = useState(false);
  const [voicePhase, setVoicePhase] = useState<'idle' | 'listening' | 'answering'>('idle');
  const [interimText, setInterimText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(VOICE_MODE_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [activeChunk, setActiveChunk] = useState<{ msgId: string; index: number; total: number } | null>(null);
  const [speechBlockedMsg, setSpeechBlockedMsg] = useState<AIMessage | null>(null);

  // Diagnostic Mode state (kept visible until issue is resolved)
  const [diagHeard, setDiagHeard] = useState('');
  const [diagHeardSource, setDiagHeardSource] = useState<'none' | 'mic' | 'text'>('none');
  const [diagMicStatus, setDiagMicStatus] = useState<'idle' | 'listening' | 'unsupported' | 'denied' | 'error'>(() =>
    getSpeechRecognitionCtor() ? 'idle' : 'unsupported'
  );
  const [diagMicDetail, setDiagMicDetail] = useState<string>('');
  const [diagTtsStatus, setDiagTtsStatus] = useState<'ready' | 'speaking' | 'unsupported' | 'blocked' | 'error'>(() =>
    typeof window !== 'undefined' && 'speechSynthesis' in window ? 'ready' : 'unsupported'
  );
  const [diagTtsDetail, setDiagTtsDetail] = useState<string>('');
  const [diagVoicesInfo, setDiagVoicesInfo] = useState<{ total: number; ar: number }>({ total: 0, ar: 0 });
  const [diagAnswerMissed, setDiagAnswerMissed] = useState(false);
  const [diagDetectedLangLabel, setDiagDetectedLangLabel] = useState<string>('الدارجة');
  const [diagTextLangLabel, setDiagTextLangLabel] = useState<string>('الدارجة');
  const [diagTtsLocaleUsed, setDiagTtsLocaleUsed] = useState<string>('ar-MA');
  const [diagVoiceName, setDiagVoiceName] = useState<string>('الصوت الافتراضي');

  const endRef = useRef<HTMLDivElement>(null);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const stickyLangRef = useRef<LanguageCode>(lang || 'dar');
  const hasExplicitLangRef = useRef(false);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resumeListenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startDelayRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioDisposeRef = useRef<(() => void) | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const capturedTranscriptRef = useRef('');
  const sentFromSessionRef = useRef(false);
  const handsFreeRef = useRef(false);
  const aiOpenRef = useRef(aiOpen);
  aiOpenRef.current = aiOpen;
  const runIdRef = useRef(0);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const voiceEnabledRef = useRef(voiceEnabled);
  voiceEnabledRef.current = voiceEnabled;
  const startListeningRef = useRef<() => void>(() => {});
  const sendQuestionRef = useRef<(raw?: string, fromVoice?: boolean) => void>(() => {});

  useEffect(() => {
    try {
      localStorage.setItem(VOICE_MODE_KEY, voiceEnabled ? 'on' : 'off');
    } catch {
      // ignore
    }
  }, [voiceEnabled]);

  useEffect(() => {
    prefetchFreeTtsStatus();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setDiagTtsStatus('unsupported');
      setDiagTtsDetail('المتصفح ما كيدعمش speechSynthesis');
      return;
    }
    const warm = () => {
      const list = window.speechSynthesis.getVoices() || [];
      const arCount = list.filter((v) => v.lang.toLowerCase().startsWith('ar')).length;
      setDiagVoicesInfo({ total: list.length, ar: arCount });
    };
    warm();
    window.speechSynthesis.addEventListener?.('voiceschanged', warm);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', warm);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, recording, speechBlockedMsg]);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const clearResumeListenTimer = useCallback(() => {
    if (resumeListenTimerRef.current) {
      clearTimeout(resumeListenTimerRef.current);
      resumeListenTimerRef.current = null;
    }
  }, []);

  const stopSpeech = useCallback(
    (disableHandsFree = false) => {
      if (disableHandsFree) handsFreeRef.current = false;
      clearResumeListenTimer();
      runIdRef.current += 1;
      if (startDelayRef.current) {
        clearTimeout(startDelayRef.current);
        startDelayRef.current = null;
      }
      if (startWatchdogRef.current) {
        clearTimeout(startWatchdogRef.current);
        startWatchdogRef.current = null;
      }
      if (watchdogRef.current) {
        clearTimeout(watchdogRef.current);
        watchdogRef.current = null;
      }
      activeUtteranceRef.current = null;
      if (ttsAbortRef.current) {
        ttsAbortRef.current.abort();
        ttsAbortRef.current = null;
      }
      if (activeAudioRef.current) {
        try {
          activeAudioRef.current.pause();
          activeAudioRef.current.onended = null;
          activeAudioRef.current.onerror = null;
          activeAudioRef.current.src = '';
        } catch {
          // ignore
        }
        activeAudioRef.current = null;
      }
      if (activeAudioDisposeRef.current) {
        activeAudioDisposeRef.current();
        activeAudioDisposeRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      setPlayingMsgId(null);
      setActiveChunk(null);
      setVoicePhase((prev) => (prev === 'answering' ? 'idle' : prev));
    },
    [clearResumeListenTimer]
  );

  const stopRecording = useCallback(
    (disableHandsFree = false) => {
      if (disableHandsFree) handsFreeRef.current = false;
      clearSilenceTimer();
      clearResumeListenTimer();
      if (recRef.current) {
        try {
          recRef.current.onresult = null;
          recRef.current.onerror = null;
          recRef.current.onend = null;
          recRef.current.abort();
        } catch {
          // ignore
        }
        recRef.current = null;
      }
      capturedTranscriptRef.current = '';
      setInterimText('');
      setRecording(false);
      setVoicePhase((prev) => (prev === 'listening' ? 'idle' : prev));
    },
    [clearResumeListenTimer, clearSilenceTimer]
  );

  useEffect(() => {
    if (!aiOpen) {
      stopRecording(true);
      stopSpeech(true);
    }
    return () => {
      stopRecording(true);
      stopSpeech(true);
    };
  }, [aiOpen, stopRecording, stopSpeech]);

  const speakMessage = useCallback(
    (msg: AIMessage, resumeHandsFreeAfter = false, immediate = false) => {
      if (!msg.text.trim()) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setDiagTtsStatus('unsupported');
        setDiagTtsDetail('المتصفح ما كيدعمش الصوت');
        setSpeechBlockedMsg(msg);
        setVoicePhase('idle');
        return;
      }

      const wasBusy =
        window.speechSynthesis.speaking || window.speechSynthesis.pending;

      // Always cancel any previous speech first before starting the new answer
      stopSpeech(false);
      setSpeechBlockedMsg(null);
      setErrorMsg(null);
      setDiagTtsDetail('');
      const currentRun = runIdRef.current;

      const effectiveLang: LanguageCode = msg.replyLang || stickyLangRef.current || 'dar';
      const voiceTarget = resolveTextVoiceTarget(msg.text, effectiveLang);
      const locale = voiceTarget.desiredLocale;

      // Convert numbers into written words in the spoken language BEFORE splitting & speaking
      // Darija: "3" -> "تلاتة", "19,500 درهم" -> "تسعتاشر ألف وخمسمية درهم"
      // French: "3" -> "trois", "19,500 DH" -> "dix-neuf mille cinq cents dirhams"
      const ttsSourceText = voiceTarget.isDarija
        ? convertTextForDarijaSpeech(msg.text)
        : voiceTarget.isFrench
          ? convertTextForFrenchSpeech(msg.text)
          : msg.text;

      // Split long answers into short, clear sentences so Chrome/Android never cut off
      const chunks: TextSpanChunk[] = splitIntoSpans(ttsSourceText, 120);
      if (chunks.length === 0) {
        setVoicePhase('idle');
        return;
      }

      setDiagTextLangLabel(voiceTarget.textLangLabel);
      setDiagTtsLocaleUsed(locale);
      setVoicePhase('answering');

      const handleBlocked = (detail = 'المتصفح منع الصوت') => {
        if (runIdRef.current !== currentRun) return;
        if (startWatchdogRef.current) {
          clearTimeout(startWatchdogRef.current);
          startWatchdogRef.current = null;
        }
        if (watchdogRef.current) {
          clearTimeout(watchdogRef.current);
          watchdogRef.current = null;
        }
        activeUtteranceRef.current = null;
        setPlayingMsgId(null);
        setActiveChunk(null);
        setVoicePhase('idle');
        setDiagTtsStatus('blocked');
        setDiagTtsDetail(detail);
        setSpeechBlockedMsg(msg);
      };

      const finishAll = () => {
        if (runIdRef.current !== currentRun) return;
        activeUtteranceRef.current = null;
        setPlayingMsgId(null);
        setActiveChunk(null);
        setVoicePhase('idle');
        setDiagTtsStatus('ready');
        setDiagTtsDetail('سالا القراءة مزيان');
        if (resumeHandsFreeAfter && handsFreeRef.current && aiOpenRef.current) {
          clearResumeListenTimer();
          resumeListenTimerRef.current = setTimeout(() => {
            resumeListenTimerRef.current = null;
            if (handsFreeRef.current && aiOpenRef.current) {
              startListeningRef.current();
            }
          }, 350);
        }
      };

      const playIndex = (idx: number, loadedVoices: SpeechSynthesisVoice[]) => {
        if (runIdRef.current !== currentRun) return;
        if (idx >= chunks.length) {
          finishAll();
          return;
        }
        const ch = chunks[idx];
        const utter = new SpeechSynthesisUtterance(ch.spokenText);

        // Always speak: prefer ar-MA / ar-SA / matching voice, otherwise use any available device voice with the exact Darija words
        const currentVoices =
          loadedVoices.length > 0 ? loadedVoices : window.speechSynthesis.getVoices() || [];
        const picked = selectVoiceForLocale(currentVoices, locale, {
          langCode: voiceTarget.langCode,
        });

        const diagLocaleText = picked.usedLang || locale;
        const diagPickedName = picked.usedVoiceName || 'الصوت الافتراضي';
        setDiagTextLangLabel(voiceTarget.textLangLabel);
        setDiagTtsLocaleUsed(diagLocaleText);
        setDiagVoiceName(diagPickedName);

        if (picked.voice && !picked.forceUnsetVoice) {
          utter.voice = picked.voice;
          utter.lang = picked.voice.lang;
        } else {
          utter.lang = locale;
        }

        utter.rate = 1.0;
        utter.pitch = 1;
        utter.volume = 1;

        // Keep strong ref to avoid Chromium garbage-collecting the utterance mid-sentence
        activeUtteranceRef.current = utter;

        let done = false;
        let started = false;

        const clearChunkTimers = () => {
          if (startWatchdogRef.current) {
            clearTimeout(startWatchdogRef.current);
            startWatchdogRef.current = null;
          }
          if (watchdogRef.current) {
            clearTimeout(watchdogRef.current);
            watchdogRef.current = null;
          }
        };

        const next = () => {
          if (done || runIdRef.current !== currentRun) return;
          done = true;
          clearChunkTimers();
          playIndex(idx + 1, currentVoices);
        };

        utter.onstart = () => {
          if (runIdRef.current !== currentRun) return;
          started = true;
          setSpeechBlockedMsg(null);
          setDiagTtsStatus('speaking');
          setDiagTtsDetail(`خدام (${diagLocaleText} · ${diagPickedName})`);
          if (startWatchdogRef.current) {
            clearTimeout(startWatchdogRef.current);
            startWatchdogRef.current = null;
          }
        };

        utter.onend = next;
        utter.onerror = (ev) => {
          if (done || runIdRef.current !== currentRun) return;
          done = true;
          clearChunkTimers();
          const errCode = (ev as SpeechSynthesisErrorEvent | undefined)?.error;
          if (errCode === 'canceled' || errCode === 'interrupted') {
            return;
          }
          if (errCode === 'not-allowed' || errCode === 'audio-busy' || !started) {
            handleBlocked(errCode === 'not-allowed' ? 'المتصفح منع الصوت (not-allowed)' : `المتصفح منع الصوت (${errCode || 'لم يبدأ'})`);
            return;
          }
          setDiagTtsStatus('error');
          setDiagTtsDetail(`خطأ في الصوت: ${errCode || 'غير معروف'}`);
          // Skip transient chunk issue and continue reading the rest
          playIndex(idx + 1, currentVoices);
        };

        setPlayingMsgId(msg.id);
        setVoicePhase('answering');
        setActiveChunk({ msgId: msg.id, index: idx, total: chunks.length });

        // Detect silent autoplay blocks where the browser neither starts nor errors
        startWatchdogRef.current = setTimeout(() => {
          if (done || started || runIdRef.current !== currentRun) return;
          if (!window.speechSynthesis.speaking) {
            done = true;
            handleBlocked('المتصفح منع الصوت (ما بداش بعد 1.8 ثانية)');
          }
        }, 1800);

        const checkStall = () => {
          if (done || runIdRef.current !== currentRun) return;
          if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
            watchdogRef.current = setTimeout(checkStall, 3500);
            return;
          }
          next();
        };
        watchdogRef.current = setTimeout(checkStall, Math.max(10000, ch.spokenText.length * 165));

        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
          window.speechSynthesis.speak(utter);
        } catch {
          done = true;
          handleBlocked('المتصفح منع الصوت (خطأ فالتشغيل)');
        }
      };

      // Ensure a voice matching the ACTUAL target language is loaded via getVoices() + voiceschanged BEFORE speaking.
      const cachedVoices = window.speechSynthesis.getVoices() || [];
      const cachedPick = selectVoiceForLocale(cachedVoices, locale, {
        langCode: voiceTarget.langCode,
      });
      const cachedHasTarget = cachedVoices.length > 0 && !cachedPick.missingVoice;

      const startAfterLoad = () => {
        if (runIdRef.current !== currentRun) return;
        const fresh = window.speechSynthesis.getVoices() || [];
        const freshPick = selectVoiceForLocale(fresh, locale, {
          langCode: voiceTarget.langCode,
        });
        const freshHasTarget = fresh.length > 0 && !freshPick.missingVoice;

        if (freshHasTarget) {
          const arCount = fresh.filter(isArabicVoice).length;
          setDiagVoicesInfo({ total: fresh.length, ar: arCount });
          playIndex(0, fresh);
          return;
        }

        setDiagVoiceName(
          voiceTarget.isArabicText ? 'كنستنى تحميل الصوت العربي...' : 'كنستنى تحميل الصوت...'
        );
        void waitForSpeechVoices(locale, 2000).then((loaded) => {
          if (runIdRef.current !== currentRun) return;
          const arCount = loaded.filter(isArabicVoice).length;
          setDiagVoicesInfo({ total: loaded.length, ar: arCount });
          playIndex(0, loaded);
        });
      };

      const startBrowserSpeech = () => {
        if (runIdRef.current !== currentRun) return;
        if (immediate && !wasBusy && cachedHasTarget) {
          playIndex(0, cachedVoices);
        } else {
          startDelayRef.current = setTimeout(() => {
            startDelayRef.current = null;
            startAfterLoad();
          }, 60);
        }
      };

      // Fast path: when ElevenLabs is not configured or its free quota is exhausted,
      // call the 100% free browser speechSynthesis synchronously inside the user gesture.
      if (!isElevenLabsReadySync()) {
        startBrowserSpeech();
        return;
      }

      // Try optional ElevenLabs free tier first; if quota is spent or playback fails,
      // automatically and seamlessly fall back to 100% free browser speechSynthesis.
      const abortCtrl = new AbortController();
      ttsAbortRef.current = abortCtrl;
      void fetchElevenLabsAudio(ttsSourceText, effectiveLang, abortCtrl.signal).then((audioRes) => {
        if (runIdRef.current !== currentRun) {
          audioRes?.dispose();
          return;
        }
        if (ttsAbortRef.current === abortCtrl) {
          ttsAbortRef.current = null;
        }
        if (!audioRes) {
          startBrowserSpeech();
          return;
        }

        const audio = new Audio(audioRes.blobUrl);
        activeAudioRef.current = audio;
        activeAudioDisposeRef.current = audioRes.dispose;

        const cleanupAudio = () => {
          if (activeAudioRef.current === audio) {
            activeAudioRef.current = null;
          }
          if (activeAudioDisposeRef.current === audioRes.dispose) {
            activeAudioDisposeRef.current = null;
          }
          audioRes.dispose();
        };

        audio.onplay = () => {
          if (runIdRef.current !== currentRun) {
            cleanupAudio();
            return;
          }
          setPlayingMsgId(msg.id);
          setVoicePhase('answering');
          setSpeechBlockedMsg(null);
          setDiagTtsStatus('speaking');
          setDiagVoiceName('ElevenLabs (مجاني)');
          setDiagTtsDetail('خدام (ElevenLabs مجاني)');
        };

        audio.onended = () => {
          cleanupAudio();
          finishAll();
        };

        audio.onerror = () => {
          cleanupAudio();
          startBrowserSpeech();
        };

        void audio.play().catch(() => {
          cleanupAudio();
          startBrowserSpeech();
        });
      });
    },
    [clearResumeListenTimer, stopSpeech]
  );

  const sendQuestion = useCallback(
    (raw?: string, fromVoice = false) => {
      const content = (raw ?? input).trim();
      if (!content) return;

      stopSpeech(false);
      clearSilenceTimer();
      clearResumeListenTimer();
      setInterimText('');
      setErrorMsg(null);

      if (!fromVoice) {
        handsFreeRef.current = false;
      }

      const langInfo = detectLanguageDetails(content, stickyLangRef.current);
      stickyLangRef.current = langInfo.primary;
      hasExplicitLangRef.current = true;
      setDiagDetectedLangLabel(langInfo.label);

      const userMsg: AIMessage = {
        id: uid('msg'),
        role: 'user',
        text: content,
        timestamp: new Date().toISOString(),
        replyLang: langInfo.primary,
      };

      setDiagHeard(content);
      setDiagHeardSource(fromVoice ? 'mic' : 'text');

      setVoicePhase('answering');
      const res = askOmniAssistant(content, data, userRole, stickyLangRef.current, currency, nowMs);
      if (res.detectedLangLabel) {
        setDiagDetectedLangLabel(res.detectedLangLabel);
      }
      const nextTarget = resolveTextVoiceTarget(res.reply, res.replyLang);
      setDiagTextLangLabel(nextTarget.textLangLabel);
      setDiagTtsLocaleUsed(nextTarget.desiredLocale);
      const isMissing =
        res.reply.includes('هادي ما لقيتهاش') ||
        res.reply.includes('هادي المعلومة ما لقيتهاش') ||
        res.reply.includes('ما لقيتش') ||
        res.reply.includes("Je n'ai pas trouvé") ||
        res.reply.includes("I didn't find") ||
        res.reply.includes('لم أجد هذه المعلومة');
      setDiagAnswerMissed(isMissing);

      const aiMsg: AIMessage = {
        id: uid('msg'),
        role: 'assistant',
        text: res.reply,
        timestamp: new Date().toISOString(),
        replyLang: res.replyLang,
        cards: res.cards,
        sourceLabel: res.sourceLabel,
        isGeneralAdvice: res.isGeneralAdvice,
        proposedAction: res.proposedAction,
      };

      setMessages((prev) => [...prev, userMsg, aiMsg]);
      setInput('');

      // Always speak the assistant reply automatically unless the user explicitly turned voice off
      if (voiceEnabledRef.current || fromVoice) {
        speakMessage(aiMsg, fromVoice, !fromVoice);
      } else {
        setDiagTtsStatus('blocked');
        setDiagTtsDetail('الوضع الحالي: نص فقط');
        setVoicePhase('idle');
      }
    },
    [clearResumeListenTimer, clearSilenceTimer, currency, data, input, nowMs, speakMessage, stopSpeech, userRole]
  );
  sendQuestionRef.current = sendQuestion;

  const startListening = useCallback(() => {
    setErrorMsg(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      handsFreeRef.current = false;
      setDiagMicStatus('unsupported');
      setDiagMicDetail('المتصفح ما كيدعمش speechRecognition');
      setErrorMsg('المتصفح ما كيدعمش الميكرو. تقدر تكتب السؤال بيدك لتحت.');
      setVoicePhase('idle');
      return;
    }

    stopSpeech(false);
    clearSilenceTimer();
    clearResumeListenTimer();
    capturedTranscriptRef.current = '';
    sentFromSessionRef.current = false;
    setInterimText('');

    try {
      const rec = new Ctor();
      // Do NOT lock SpeechRecognition to ar-MA only — leave open for browser multi-language input
      // or follow the user's most recently spoken/selected language dynamically
      if (hasExplicitLangRef.current) {
        rec.lang = getBcp47Locale(stickyLangRef.current);
      } else {
        rec.lang = '';
      }
      rec.continuous = true;
      rec.interimResults = true;

      const commitTranscriptAndSend = () => {
        if (sentFromSessionRef.current) return;
        const text = capturedTranscriptRef.current.trim();
        sentFromSessionRef.current = true;
        clearSilenceTimer();
        try {
          rec.onresult = null;
          rec.onend = null;
          rec.stop();
        } catch {
          // ignore
        }
        recRef.current = null;
        setRecording(false);
        setInterimText('');
        setDiagMicStatus('idle');
        if (text) {
          sendQuestionRef.current(text, true);
        } else {
          setDiagMicDetail('ما سمع والو');
          setVoicePhase('idle');
        }
      };

      rec.onresult = (ev) => {
        let combined = '';
        for (let i = 0; i < ev.results.length; i += 1) {
          const piece = ev.results[i]?.[0]?.transcript || '';
          if (piece) combined += `${piece} `;
        }
        const cleaned = combined.replace(/\s+/g, ' ').trim();
        if (!cleaned) return;
        capturedTranscriptRef.current = cleaned;
        const liveLang = detectLanguageDetails(cleaned, stickyLangRef.current);
        setDiagDetectedLangLabel(liveLang.label);
        setInterimText(cleaned);
        setDiagHeard(cleaned);
        setDiagHeardSource('mic');
        setDiagMicStatus('listening');
        setDiagMicDetail('كيسمع وكيفرّغ النص');

        // Auto-stop and send automatically after 1.5 seconds of silence
        clearSilenceTimer();
        silenceTimerRef.current = setTimeout(() => {
          commitTranscriptAndSend();
        }, 1500);
      };

      rec.onerror = (ev) => {
        clearSilenceTimer();
        recRef.current = null;
        setRecording(false);
        setInterimText('');
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          handsFreeRef.current = false;
          setDiagMicStatus('denied');
          setDiagMicDetail('الميكرو ما معطيش الإذن');
          setErrorMsg('خاصك تسمح بالميكرو فـ إعدادات المتصفح باش تهضر معايا.');
          setVoicePhase('idle');
        } else if (ev.error === 'no-speech') {
          // Keep hands-free calm without jarring error if user just paused silently
          handsFreeRef.current = false;
          setDiagMicStatus('error');
          setDiagMicDetail('الميكرو ما سمع حتى صوت (no-speech)');
          setVoicePhase('idle');
        } else if (ev.error !== 'aborted') {
          handsFreeRef.current = false;
          setDiagMicStatus('error');
          setDiagMicDetail(`خطأ في الميكرو (${ev.error || 'غير معروف'})`);
          setErrorMsg('وقع مشكل فـ الميكرو، تقدر تكتب السؤال بيدك.');
          setVoicePhase('idle');
        } else {
          setDiagMicStatus('idle');
        }
      };

      rec.onend = () => {
        clearSilenceTimer();
        recRef.current = null;
        setRecording(false);
        setDiagMicStatus((prev) => (prev === 'listening' ? 'idle' : prev));
        const pending = capturedTranscriptRef.current.trim();
        if (!sentFromSessionRef.current && pending) {
          sentFromSessionRef.current = true;
          setInterimText('');
          sendQuestionRef.current(pending, true);
          return;
        }
        setInterimText('');
        setVoicePhase((prev) => (prev === 'listening' ? 'idle' : prev));
      };

      recRef.current = rec;
      handsFreeRef.current = true;
      setRecording(true);
      setVoicePhase('listening');
      setDiagMicStatus('listening');
      setDiagMicDetail('مفتوح وكيسمعك');
      rec.start();
    } catch {
      handsFreeRef.current = false;
      stopRecording(true);
      setDiagMicStatus('error');
      setDiagMicDetail('تعذر تشغيل الميكرو');
      setErrorMsg('ما قدرتش نشغل الميكرو، كتب السؤال بيدك.');
    }
  }, [clearResumeListenTimer, clearSilenceTimer, stopRecording, stopSpeech]);
  startListeningRef.current = startListening;

  const toggleMic = () => {
    unlockSpeechSynthesis();
    if (recording) {
      // Manual stop: if user already said something, send immediately; otherwise stop hands-free
      const pending = capturedTranscriptRef.current.trim();
      if (pending && !sentFromSessionRef.current) {
        sentFromSessionRef.current = true;
        clearSilenceTimer();
        if (recRef.current) {
          try {
            recRef.current.onresult = null;
            recRef.current.onerror = null;
            recRef.current.onend = null;
            recRef.current.stop();
          } catch {
            // ignore
          }
          recRef.current = null;
        }
        setRecording(false);
        setInterimText('');
        sendQuestion(pending, true);
      } else {
        stopRecording(true);
      }
      return;
    }
    if (playingMsgId) {
      stopSpeech(true);
    }
    startListening();
  };

  const handleEnableAndReplay = () => {
    const target = speechBlockedMsg || [...messages].reverse().find((m) => m.role === 'assistant');
    setVoiceEnabled(true);
    voiceEnabledRef.current = true;
    setSpeechBlockedMsg(null);
    if (target) {
      speakMessage(target, handsFreeRef.current, true);
    }
  };

  const handleClearChat = () => {
    stopSpeech(true);
    stopRecording(true);
    setSpeechBlockedMsg(null);
    setErrorMsg(null);
    setDiagHeard('');
    setDiagHeardSource('none');
    setDiagAnswerMissed(false);
    setDiagMicDetail('');
    setDiagTtsDetail('');
    setMessages([createWelcomeMessage(isOwner)]);
  };

  const handleConfirmAction = (msgId: string, action: AIProposedAction) => {
    const resultText = executeAIAction(action);
    const doneMsg: AIMessage = {
      id: uid('msg'),
      role: 'assistant',
      text: resultText,
      timestamp: new Date().toISOString(),
      replyLang: 'dar',
    };
    setMessages((prev) => [
      ...prev.map((m) => (m.id === msgId ? { ...m, executed: true } : m)),
      doneMsg,
    ]);
    if (voiceEnabledRef.current) {
      speakMessage(doneMsg);
    }
  };

  const quickQuestions = isOwner ? OWNER_QUICK_QUESTIONS : WORKER_QUICK_QUESTIONS;

  // Live Diagnostic calculations read directly from Central Data Store
  const workshopsCount = centralSnapshot.counts.workshopsCount;
  const stockCount = centralSnapshot.counts.stockCount;
  const workersCount = centralSnapshot.counts.workersCount;
  const storeTotalIncome = centralSnapshot.cashbox.totalIncome;
  const storeTotalExpenses = centralSnapshot.cashbox.totalExpenses;
  const storeNetProfit = centralSnapshot.cashbox.netProfit;
  const isDataEmpty = workshopsCount === 0 && stockCount === 0 && workersCount === 0;
  const srWorking = diagMicStatus !== 'unsupported' && diagMicStatus !== 'denied' && diagMicStatus !== 'error';
  const ttsWorking = diagTtsStatus !== 'unsupported' && diagTtsStatus !== 'blocked' && diagTtsStatus !== 'error';
  const diagReason = (() => {
    if (isDataEmpty) return 'الضاطا خاوية';
    if (diagMicStatus === 'denied') return 'الميكرو ما معطيش الإذن';
    if (diagMicStatus === 'unsupported') return 'خطأ في الميكرو: speechRecognition ما مدعومش';
    if (diagMicStatus === 'error') return diagMicDetail || 'خطأ في الميكرو';
    if (diagAnswerMissed) return 'الضاطا كاينة، ولكن ما لقا مطابقة للسؤال';
    return 'خدام مزيان';
  })();
  const diagReasonHasProblem =
    isDataEmpty || !srWorking || diagAnswerMissed;

  return (
    <>
      {/* Floating Mic Button — bottom-right, visible ONLY for Owner / Admin */}
      {isOwner && !aiOpen && (
        <button
          type="button"
          onClick={() => {
            unlockSpeechSynthesis();
            setAiOpen(true);
          }}
          aria-label="المساعد الشامل"
          title="المساعد الشامل"
          className="no-print fixed bottom-20 end-4 lg:bottom-6 lg:end-6 z-40 h-14 w-14 rounded-full bg-[#0F4C5C] hover:bg-[#0c3d4a] dark:bg-cyan-600 dark:hover:bg-cyan-500 text-white shadow-xl border-2 border-white/80 dark:border-slate-900 flex items-center justify-center transition-transform hover:scale-105 active:scale-95"
        >
          <Mic className="w-6 h-6" />
        </button>
      )}

      {/* Drawer */}
      {aiOpen && (
        <div className="no-print fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/45 backdrop-blur-xs" onClick={() => setAiOpen(false)} />
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl border-s border-slate-200 dark:border-slate-800 flex flex-col">
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#0F4C5C] dark:bg-cyan-600 text-white flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">
                      المساعد الشامل
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{data.settings.companyName} · {isOwner ? 'المالك (كامل الصلاحيات)' : 'وضع الخدام (محدود)'}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAiOpen(false)}
                  aria-label="إغلاق"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceEnabled((v) => {
                        const next = !v;
                        if (!next) stopSpeech(true);
                        return next;
                      });
                    }}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
                      voiceEnabled
                        ? 'bg-[#0F4C5C]/10 border-[#0F4C5C]/30 text-[#0F4C5C] dark:bg-cyan-900/30 dark:border-cyan-700 dark:text-cyan-300'
                        : 'bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    <span>{voiceEnabled ? 'صوت + نص' : 'نص فقط'}</span>
                  </button>

                  {playingMsgId && (
                    <button
                      type="button"
                      onClick={() => stopSpeech(true)}
                      className="min-h-[34px] px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>وقف الصوت</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleClearChat}
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-red-50 hover:text-red-600 hover:border-red-200 dark:hover:bg-red-950/30 dark:hover:text-red-400 inline-flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>مسح المحادثة</span>
                </button>
              </div>
            </div>

            {/* Always-Visible Diagnostic Box ("تشخيص") */}
            <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-bold text-slate-900 dark:text-white">تشخيص</span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`px-1.5 py-0.5 rounded font-medium ${
                      srWorking
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                    }`}
                  >
                    speechRecognition: {srWorking ? (diagMicStatus === 'listening' ? 'خدام (كيسمع)' : 'خدام') : 'ما خدامش'}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded font-medium ${
                      ttsWorking
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                    }`}
                  >
                    speechSynthesis: {ttsWorking ? (diagTtsStatus === 'speaking' ? 'خدام (كيهضر)' : 'خدام') : 'ما خدامش'}
                  </span>
                </div>
              </div>

              <div className="space-y-0.5 text-[11px] leading-snug text-slate-700 dark:text-slate-300">
                <p className="break-words">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">شنو سمع الميكرو بالضبط: </span>
                  <span className="font-medium">
                    {interimText
                      ? interimText
                      : diagHeard
                        ? `${diagHeard}${diagHeardSource === 'text' ? ' (مكتوب)' : ''}`
                        : 'ما سمع والو بعد'}
                  </span>
                </p>
                <p className="break-words">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">اللغة اللي سمع: </span>
                  <span className="font-medium text-[#0F4C5C] dark:text-cyan-300">[{diagDetectedLangLabel}]</span>
                </p>
                <p className="break-words">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">لغة النص: </span>
                  <span className="font-medium text-[#0F4C5C] dark:text-cyan-300">[{diagTextLangLabel}]</span>
                </p>
                <p className="break-words">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">لغة الصوت المستعمل: </span>
                  <span className="font-medium text-[#0F4C5C] dark:text-cyan-300" dir="ltr">[{diagTtsLocaleUsed}]</span>
                  <span className="text-slate-400 mx-1">+</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">اسم الصوت: </span>
                  <span className="font-medium text-slate-800 dark:text-slate-200" dir="ltr">[{diagVoiceName}]</span>
                </p>
                <p>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">شنو لقى في الضاطا: </span>
                  <span className="tabular-nums">
                    عدد الأوراش: {workshopsCount} · مجموع المدخول: {formatMoney(storeTotalIncome, currency, false)} · مجموع المصاريف: {formatMoney(storeTotalExpenses, currency, false)}
                  </span>
                </p>
                <p className="text-slate-600 dark:text-slate-400 tabular-nums">
                  الربح: {formatMoney(storeNetProfit, currency, false)} · الستوك: {stockCount} · العمال: {workersCount} ({diagVoicesInfo.total} صوت، {diagVoicesInfo.ar} عربي)
                </p>
                <p className={diagReasonHasProblem ? 'text-red-700 dark:text-red-300 font-semibold' : 'text-emerald-700 dark:text-emerald-300 font-medium'}>
                  <span className="text-slate-900 dark:text-slate-100 font-semibold">علاش ما جاوبش: </span>
                  <span>{diagReason}</span>
                  {diagTtsDetail && !diagReason.includes(diagTtsDetail) && (
                    <span className="font-normal text-slate-500 dark:text-slate-400"> · {diagTtsDetail}</span>
                  )}
                </p>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((m) => {
                const isPlaying = playingMsgId === m.id;
                const progress = activeChunk?.msgId === m.id ? activeChunk : null;

                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'bg-[#0F4C5C] text-white'
                          : m.isGeneralAdvice
                            ? 'bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-slate-900 dark:text-slate-100'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {m.text}
                    </div>

                    {/* Visual KPI Number Cards */}
                    {m.role === 'assistant' && m.cards && m.cards.length > 0 && (
                      <div className="mt-2 w-full max-w-[92%] grid grid-cols-2 gap-2">
                        {m.cards.map((c, idx) => (
                          <div
                            key={`${m.id}-card-${idx}`}
                            className={`rounded-xl border px-3 py-2 ${cardToneClasses(c.tone)}`}
                          >
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                              {c.label}
                            </p>
                            <p className="text-sm font-bold tabular-nums mt-0.5 truncate">
                              {c.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Source Citation + Large Replay Speaker Button */}
                    {m.role === 'assistant' && (
                      <div className="mt-2 w-full max-w-[92%] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (isPlaying) {
                                stopSpeech(true);
                              } else {
                                speakMessage(m, false, true);
                              }
                            }}
                            className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-sm font-semibold shadow-sm transition-colors ${
                              isPlaying
                                ? 'bg-red-600 hover:bg-red-700 text-white'
                                : 'bg-[#0F4C5C] hover:bg-[#0c3d4a] dark:bg-cyan-600 dark:hover:bg-cyan-500 text-white'
                            }`}
                          >
                            {isPlaying ? (
                              <>
                                <Square className="w-4 h-4 fill-current shrink-0" />
                                <span>
                                  إيقاف {progress && progress.total > 1 ? `(${progress.index + 1}/${progress.total})` : ''}
                                </span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-5 h-5 shrink-0" />
                                <span>سمع الجواب</span>
                                {m.id !== 'omni-welcome' && <RotateCcw className="w-3.5 h-3.5 opacity-85" />}
                              </>
                            )}
                          </button>
                        </div>

                        {m.sourceLabel && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <FileText className="w-3 h-3 shrink-0" />
                            <span>{m.sourceLabel}</span>
                          </span>
                        )}
                      </div>
                    )}

                    {/* Action Confirmation */}
                    {m.proposedAction && (
                      <div className="mt-2 max-w-[92%] w-full rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3">
                        <p className="text-[13px] font-medium text-amber-800 dark:text-amber-200 mb-2">
                          {m.proposedAction.label}
                        </p>
                        {m.executed ? (
                          <div className="flex items-center gap-1.5 text-[13px] font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>تسجلات بنجاح</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleConfirmAction(m.id, m.proposedAction!)}
                            className="min-h-[38px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[13px] font-semibold"
                          >
                            أكد التنفيذ
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {speechBlockedMsg && (
                <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-amber-900 dark:text-amber-200">
                    <Volume2 className="w-5 h-5 shrink-0 text-amber-700 dark:text-amber-300" />
                    <span>عافاك ضغط هنا باش نسمعك</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleEnableAndReplay}
                    className="min-h-[38px] px-4 rounded-xl bg-[#0F4C5C] hover:bg-[#0c3d4a] dark:bg-cyan-600 dark:hover:bg-cyan-500 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>فعّل الصوت</span>
                  </button>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 text-[13px] text-red-700 dark:text-red-300">
                  {errorMsg}
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Quick Question Buttons */}
            <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 overflow-x-auto flex gap-2">
              {quickQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={recording}
                  onClick={() => sendQuestion(q, false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>

            {voicePhase === 'listening' && (
              <div className="px-4 py-2.5 bg-red-50 dark:bg-red-950/40 border-t border-red-200 dark:border-red-900 space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-red-700 dark:text-red-300">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
                    <span>كنسمعك...</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => stopRecording(true)}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-red-100 dark:hover:bg-red-900/40"
                  >
                    إيقاف
                  </button>
                </div>
                {interimText && (
                  <p className="text-xs text-slate-700 dark:text-slate-200 truncate">
                    {interimText}
                  </p>
                )}
              </div>
            )}

            {voicePhase === 'answering' && (
              <div className="px-4 py-2 bg-cyan-50 dark:bg-cyan-950/40 border-t border-cyan-200 dark:border-cyan-900 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0F4C5C] dark:text-cyan-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0F4C5C] dark:bg-cyan-400 animate-pulse" />
                  <span>كنجاوبك...</span>
                </div>
                <button
                  type="button"
                  onClick={() => stopSpeech(true)}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-cyan-100 dark:hover:bg-cyan-900/40"
                >
                  إيقاف
                </button>
              </div>
            )}

            {/* Input Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendQuestion(undefined, false);
              }}
              className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
            >
              <button
                type="button"
                onClick={toggleMic}
                aria-label={recording ? 'إيقاف التسجيل' : 'التحدث بالميكرو'}
                className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                  recording
                    ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse'
                    : 'bg-[#0F4C5C]/10 dark:bg-cyan-900/40 text-[#0F4C5C] dark:text-cyan-300 hover:bg-[#0F4C5C]/20'
                }`}
              >
                {recording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-5 h-5" />}
              </button>
              <input
                type="text"
                value={input}
                disabled={recording}
                onChange={(e) => setInput(e.target.value)}
                placeholder={recording ? 'كنسمعك...' : 'كتب سؤالك هنا ولا هضر بالميكرو...'}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F4C5C]/40 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={!input.trim() || recording}
                aria-label="إرسال"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0F4C5C] hover:bg-[#0c3d4a] disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
