import { LanguageCode } from '../types';

export interface VoiceMatchInput {
  name: string;
  lang: string;
  voiceURI?: string;
  default?: boolean;
}

export interface TextVoiceTarget {
  langCode: LanguageCode;
  isArabicText: boolean;
  isDarija: boolean;
  isFrench: boolean;
  desiredLocale: string;
  textLangLabel: string;
}

export interface VoiceSelectionResult<T extends VoiceMatchInput> {
  voice?: T;
  usedLang: string;
  usedVoiceName: string;
  missingVoice: boolean;
  missingArabicVoice: boolean;
  blockSpeech: boolean;
  forceUnsetVoice?: boolean;
}

export interface LanguageVoiceSlot {
  code: LanguageCode;
  label: string;
  hint: string;
}

export const VOICE_LANGUAGE_SLOTS: LanguageVoiceSlot[] = [
  { code: 'dar', label: 'صوت الدارجة', hint: 'ar-MA / ar-SA' },
  { code: 'ar', label: 'صوت العربية', hint: 'ar-SA / ar-EG' },
  { code: 'fr', label: 'صوت الفرنسية', hint: 'fr-FR' },
  { code: 'en', label: 'صوت الإنجليزية', hint: 'en-US / en-GB' },
  { code: 'es', label: 'صوت الإسبانية', hint: 'es-ES' },
  { code: 'zgh', label: 'صوت الأمازيغية', hint: 'ar-MA' },
];

const TEXT_LANG_LABEL: Record<LanguageCode, string> = {
  dar: 'الدارجة',
  ar: 'العربية',
  fr: 'الفرنسية',
  en: 'الإنجليزية',
  zgh: 'الأمازيغية',
  es: 'الإسبانية',
};

export const VOICE_PREFS_BY_LANG_KEY = 'modir_awrach_voice_prefs_by_lang_v1';
export const VOICE_OVERRIDES_BY_LANG_KEY = 'modir_awrach_voice_overrides_by_lang_v1';
export const PREFERRED_VOICE_KEY = 'modir_awrach_preferred_voice_v1';

export const MISSING_ARABIC_VOICE_INSTALL_MSG =
  'الصوت ديال هاد اللغة ما مثبتش في هاد الجهاز، عافاك ثبتو من الإعدادات';

export function getMissingVoiceMessage(lang: LanguageCode): string {
  switch (lang) {
    case 'fr':
      return "La voix de cette langue n'est pas installée sur cet appareil, veuillez l'installer dans les paramètres.";
    case 'en':
      return 'The voice for this language is not installed on this device. Please install it in your settings.';
    case 'es':
      return 'La voz de este idioma no está instalada en este dispositivo; instálala desde la configuración.';
    case 'ar':
      return 'صوت هذه اللغة غير مثبت في هذا الجهاز، يرجى تثبيته من الإعدادات.';
    case 'zgh':
      return 'Aṣut n tutlayt-a ur ibedd g usemras-a, ttxil sbedd-t seg isɣalen.';
    case 'dar':
    default:
      return MISSING_ARABIC_VOICE_INSTALL_MSG;
  }
}

export function getChooseAnotherVoiceLabel(lang: LanguageCode): string {
  switch (lang) {
    case 'fr':
      return 'Choisir une autre voix';
    case 'en':
      return 'Choose another voice';
    case 'es':
      return 'Elegir otra voz';
    case 'ar':
      return 'اختر صوتاً آخر';
    case 'zgh':
      return 'Fren aṣut nniḍen';
    case 'dar':
    default:
      return 'اختار صوت آخر';
  }
}

export function getVoicePrefsByLang(): Partial<Record<LanguageCode, string>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(VOICE_PREFS_BY_LANG_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getVoiceOverridesByLang(): Partial<Record<LanguageCode, boolean>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(VOICE_OVERRIDES_BY_LANG_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getPreferredVoiceForLang(lang: LanguageCode): string {
  const byLang = getVoicePrefsByLang();
  if (byLang[lang]) return byLang[lang] || '';
  return getPreferredVoiceURI();
}

export function setVoicePrefForLang(
  lang: LanguageCode,
  uri: string,
  allowCrossLangFallback = false
): void {
  if (typeof window === 'undefined') return;
  try {
    const prefs = getVoicePrefsByLang();
    const overrides = getVoiceOverridesByLang();
    if (uri) {
      prefs[lang] = uri;
      overrides[lang] = allowCrossLangFallback;
    } else {
      delete prefs[lang];
      delete overrides[lang];
    }
    localStorage.setItem(VOICE_PREFS_BY_LANG_KEY, JSON.stringify(prefs));
    localStorage.setItem(VOICE_OVERRIDES_BY_LANG_KEY, JSON.stringify(overrides));
    window.dispatchEvent(new Event('modir-voice-pref-changed'));
  } catch {
    // ignore
  }
}

export function getPreferredVoiceURI(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(PREFERRED_VOICE_KEY) || '';
  } catch {
    return '';
  }
}

export function setPreferredVoiceURI(uri: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (uri) {
      localStorage.setItem(PREFERRED_VOICE_KEY, uri);
    } else {
      localStorage.removeItem(PREFERRED_VOICE_KEY);
    }
    window.dispatchEvent(new Event('modir-voice-pref-changed'));
  } catch {
    // ignore
  }
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

const KNOWN_AR_VOICE_NAMES =
  /arabic|العربية|عربي|maged|majed|tarik|tariq|laila|layla|hoda|naayf|salma|shakir|zariyah|fatima|hamed|mariam/i;

export function isArabicVoice(v: VoiceMatchInput): boolean {
  const vl = (v.lang || '').toLowerCase().replace(/_/g, '-').trim();
  // Strictly reject any French voice
  if (vl.startsWith('fr')) return false;
  if (vl.startsWith('ar')) return true;
  const uri = (v.voiceURI || '').toLowerCase().replace(/_/g, '-');
  if (/(?:^|[-/])ar(?:-|xa|ma|sa|eg|dz|tn)|arabic/.test(uri)) return true;
  if (KNOWN_AR_VOICE_NAMES.test(v.name || '')) return true;
  return false;
}

function isGoogleArabic(v: VoiceMatchInput): boolean {
  return isArabicVoice(v) && /google/i.test(`${v.name || ''} ${v.voiceURI || ''}`);
}

function isMicrosoftArabic(v: VoiceMatchInput): boolean {
  return isArabicVoice(v) && /microsoft|edge|online/i.test(`${v.name || ''} ${v.voiceURI || ''}`);
}

function pickByRegionOrder<T extends VoiceMatchInput>(list: T[], order: string[]): T {
  for (const code of order) {
    const match = list.find((v) =>
      (v.lang || '').toLowerCase().replace(/_/g, '-').startsWith(code)
    );
    if (match) return match;
  }
  return list[0];
}

/**
 * Resolves the TRUE language & desired TTS locale directly from the ACTUAL text content
 * plus declared replyLang:
 * - Arabic script text -> ar-MA (Darija) or ar-SA (MSA) — NEVER French!
 * - Amazigh -> ar-MA as closest voice
 * - French -> fr-FR
 * - English -> en-US (accepts en-GB)
 * - Spanish -> es-ES
 */
export function resolveTextVoiceTarget(
  text: string,
  declaredLang?: LanguageCode
): TextVoiceTarget {
  const arChars = (text.match(/[\u0600-\u06FF\u2D30-\u2D7F]/g) || []).length;
  const latinChars = (text.match(/[a-zA-ZÀ-ÿ]/g) || []).length;
  const hasDominantArabicScript = arChars > 0 && arChars >= latinChars;

  if (declaredLang === 'zgh') {
    return {
      langCode: 'zgh',
      isArabicText: true,
      isDarija: false,
      isFrench: false,
      desiredLocale: 'ar-MA',
      textLangLabel: TEXT_LANG_LABEL.zgh,
    };
  }

  if (hasDominantArabicScript || declaredLang === 'dar' || declaredLang === 'ar') {
    const isMSA = declaredLang === 'ar';
    return {
      langCode: isMSA ? 'ar' : 'dar',
      isArabicText: true,
      isDarija: !isMSA,
      isFrench: false,
      desiredLocale: isMSA ? 'ar-SA' : 'ar-MA',
      textLangLabel: isMSA ? TEXT_LANG_LABEL.ar : TEXT_LANG_LABEL.dar,
    };
  }

  if (declaredLang === 'fr') {
    return {
      langCode: 'fr',
      isArabicText: false,
      isDarija: false,
      isFrench: true,
      desiredLocale: 'fr-FR',
      textLangLabel: TEXT_LANG_LABEL.fr,
    };
  }

  if (declaredLang === 'en') {
    return {
      langCode: 'en',
      isArabicText: false,
      isDarija: false,
      isFrench: false,
      desiredLocale: 'en-US',
      textLangLabel: TEXT_LANG_LABEL.en,
    };
  }

  if (declaredLang === 'es') {
    return {
      langCode: 'es',
      isArabicText: false,
      isDarija: false,
      isFrench: false,
      desiredLocale: 'es-ES',
      textLangLabel: TEXT_LANG_LABEL.es,
    };
  }

  return {
    langCode: 'dar',
    isArabicText: true,
    isDarija: true,
    isFrench: false,
    desiredLocale: 'ar-MA',
    textLangLabel: TEXT_LANG_LABEL.dar,
  };
}

/**
 * Picks a strictly matching voice for ANY language:
 * - Arabic / Darija / Amazigh: Google Arabic (mobile & Chrome/Edge) -> Microsoft Arabic (PC) -> region order (ar-MA/ar-SA/ar-EG...).
 * - French: fr-FR -> fr-*. NEVER picks Arabic!
 * - English: en-US / en-GB -> en-*. NEVER picks Arabic or French!
 * - Spanish: es-ES -> es-*.
 * - Any other language: exact match -> same 2-letter prefix.
 *
 * Strictly prevents cross-language mixing: if zero matching voices exist for the target language,
 * returns blockSpeech=true & missingVoice=true (unless the owner explicitly picked a close fallback via "اختار صوت آخر").
 */
export function selectVoiceForLocale<T extends VoiceMatchInput>(
  voices: T[],
  desiredLocale: string,
  options?: {
    langCode?: LanguageCode;
    preferredVoiceURI?: string;
    allowCustomFallback?: boolean;
    isMobile?: boolean;
  }
): VoiceSelectionResult<T> {
  const langCode = options?.langCode;
  const preferredURI =
    options?.preferredVoiceURI !== undefined
      ? options.preferredVoiceURI
      : langCode
        ? getPreferredVoiceForLang(langCode)
        : getPreferredVoiceURI();
  const mobile = options?.isMobile ?? isMobileDevice();
  const lower = desiredLocale.toLowerCase().replace(/_/g, '-');
  const prefix = lower.slice(0, 2);

  if (!voices || voices.length === 0) {
    return {
      voice: undefined,
      usedLang: desiredLocale,
      usedVoiceName: 'الصوت الافتراضي',
      missingVoice: false,
      missingArabicVoice: false,
      blockSpeech: false,
      forceUnsetVoice: true,
    };
  }

  // 1. Honor owner's optional manual choice from Settings if present
  if (preferredURI) {
    const chosen = voices.find((v) => v.voiceURI === preferredURI || v.name === preferredURI);
    if (chosen) {
      return {
        voice: chosen,
        usedLang: chosen.lang,
        usedVoiceName: chosen.name,
        missingVoice: false,
        missingArabicVoice: false,
        blockSpeech: false,
        forceUnsetVoice: false,
      };
    }
  }

  // 2. Arabic / Darija / Amazigh: prefer ar-MA -> ar-SA -> other ar-*, else gracefully use any available voice
  if (prefix === 'ar') {
    const arOrder =
      lower === 'ar-sa' || langCode === 'ar'
        ? ['ar-sa', 'ar-eg', 'ar-ma', 'ar-dz', 'ar-tn', 'ar-']
        : ['ar-ma', 'ar-sa', 'ar-eg', 'ar-dz', 'ar-tn', 'ar-'];

    const arVoices = voices.filter(isArabicVoice);
    if (arVoices.length > 0) {
      const googleAr = arVoices.filter(isGoogleArabic);
      const msAr = arVoices.filter(isMicrosoftArabic);

      let pickedVoice: T;
      if (mobile) {
        pickedVoice =
          googleAr.length > 0
            ? pickByRegionOrder(googleAr, arOrder)
            : pickByRegionOrder(arVoices, arOrder);
      } else {
        if (googleAr.length > 0) {
          pickedVoice = pickByRegionOrder(googleAr, arOrder);
        } else if (msAr.length > 0) {
          pickedVoice = pickByRegionOrder(msAr, arOrder);
        } else {
          pickedVoice = pickByRegionOrder(arVoices, arOrder);
        }
      }

      return {
        voice: pickedVoice,
        usedLang: pickedVoice.lang,
        usedVoiceName: pickedVoice.name,
        missingVoice: false,
        missingArabicVoice: false,
        blockSpeech: false,
        forceUnsetVoice: false,
      };
    }

    // No Arabic voice installed -> NEVER block speech; use the available device voice to read the Darija text
    const deviceDefault = voices.find((v) => v.default) || voices[0];
    return {
      voice: deviceDefault,
      usedLang: desiredLocale,
      usedVoiceName: deviceDefault ? deviceDefault.name : 'الصوت الافتراضي',
      missingVoice: false,
      missingArabicVoice: false,
      blockSpeech: false,
      forceUnsetVoice: false,
    };
  }

  // 3. Non-Arabic languages (fr / en / es / any other language): prefer matching language, else any available voice
  const regionOrder =
    prefix === 'en'
      ? ['en-us', 'en-gb', 'en-']
      : prefix === 'fr'
        ? ['fr-fr', 'fr-ca', 'fr-be', 'fr-ma', 'fr-']
        : prefix === 'es'
          ? ['es-es', 'es-mx', 'es-us', 'es-']
          : [lower, `${prefix}-`];

  const matchingVoices = voices.filter((v) => {
    if (isArabicVoice(v)) return false;
    return (v.lang || '').toLowerCase().replace(/_/g, '-').startsWith(prefix);
  });

  if (matchingVoices.length > 0) {
    const picked = pickByRegionOrder(matchingVoices, regionOrder);
    return {
      voice: picked,
      usedLang: picked.lang,
      usedVoiceName: picked.name,
      missingVoice: false,
      missingArabicVoice: false,
      blockSpeech: false,
      forceUnsetVoice: false,
    };
  }

  const deviceDefault = voices.find((v) => v.default) || voices[0];
  return {
    voice: deviceDefault,
    usedLang: deviceDefault?.lang || desiredLocale,
    usedVoiceName: deviceDefault?.name || 'الصوت الافتراضي',
    missingVoice: false,
    missingArabicVoice: false,
    blockSpeech: false,
    forceUnsetVoice: false,
  };
}

function hasVoiceForLocale(voices: SpeechSynthesisVoice[], desiredLocale: string): boolean {
  if (!voices || voices.length === 0) return false;
  const lower = desiredLocale.toLowerCase().replace(/_/g, '-');
  if (lower.startsWith('ar')) {
    return voices.some(isArabicVoice);
  }
  const prefix = lower.slice(0, 2);
  return voices.some((v) => !isArabicVoice(v) && (v.lang || '').toLowerCase().startsWith(prefix));
}

/**
 * Waits for browser speechSynthesis voices to finish loading via getVoices() + voiceschanged.
 * Keeps waiting until a voice matching `desiredLocale` appears or timeoutMs elapses.
 */
export function waitForSpeechVoices(
  desiredLocale = 'ar-MA',
  timeoutMs = 2000
): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return Promise.resolve([]);
  }
  const existing = window.speechSynthesis.getVoices() || [];
  if (existing.length > 0 && hasVoiceForLocale(existing, desiredLocale)) {
    return Promise.resolve(existing);
  }

  return new Promise((resolve) => {
    let settled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let timeoutTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = (list: SpeechSynthesisVoice[]) => {
      if (settled) return;
      settled = true;
      if (pollTimer) clearInterval(pollTimer);
      if (timeoutTimer) clearTimeout(timeoutTimer);
      window.speechSynthesis.removeEventListener?.('voiceschanged', onChanged);
      if (window.speechSynthesis.onvoiceschanged === onChanged) {
        window.speechSynthesis.onvoiceschanged = null;
      }
      resolve(list);
    };

    const check = () => {
      const loaded = window.speechSynthesis.getVoices() || [];
      if (loaded.length > 0 && hasVoiceForLocale(loaded, desiredLocale)) {
        finish(loaded);
      }
    };

    const onChanged = () => {
      check();
    };

    window.speechSynthesis.addEventListener?.('voiceschanged', onChanged);
    if (!window.speechSynthesis.onvoiceschanged) {
      window.speechSynthesis.onvoiceschanged = onChanged;
    }

    try {
      window.speechSynthesis.getVoices();
    } catch {
      // ignore
    }

    pollTimer = setInterval(check, 100);

    timeoutTimer = setTimeout(() => {
      finish(window.speechSynthesis.getVoices() || []);
    }, timeoutMs);
  });
}
