import { LanguageCode } from './types';
import { TranslationDict } from './i18n/types';
import { dar } from './i18n/dar';
import { ar } from './i18n/ar';
import { fr } from './i18n/fr';
import { en } from './i18n/en';
import { es } from './i18n/es';
import { zgh } from './i18n/zgh';

export type { TranslationDict };

export const LANGUAGES: Array<{ code: LanguageCode; label: string; native: string; dir: 'rtl' | 'ltr' }> = [
  { code: 'dar', label: 'الدارجة', native: 'دارجة', dir: 'rtl' },
  { code: 'ar', label: 'العربية', native: 'عربية', dir: 'rtl' },
  { code: 'fr', label: 'Français', native: 'FR', dir: 'ltr' },
  { code: 'en', label: 'English', native: 'EN', dir: 'ltr' },
  { code: 'es', label: 'Español', native: 'ES', dir: 'ltr' },
  { code: 'zgh', label: 'Tamazight', native: 'ⵜⴰⵎⴰⵣⵉⵖⵜ', dir: 'ltr' },
];

export const I18N: Record<LanguageCode, TranslationDict> = { dar, ar, fr, en, es, zgh };

export function getDirection(lang: LanguageCode): 'rtl' | 'ltr' {
  return lang === 'dar' || lang === 'ar' ? 'rtl' : 'ltr';
}

/**
 * Translates built-in system category/service labels while keeping user-created custom names untouched.
 */
export function tLabel(raw: string, t: TranslationDict): string {
  return t.defaultLabels[raw] ?? raw;
}
