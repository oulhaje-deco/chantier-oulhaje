const UNITS_FR = [
  'zéro',
  'un',
  'deux',
  'trois',
  'quatre',
  'cinq',
  'six',
  'sept',
  'huit',
  'neuf',
  'dix',
  'onze',
  'douze',
  'treize',
  'quatorze',
  'quinze',
  'seize',
  'dix-sept',
  'dix-huit',
  'dix-neuf',
];

const TENS_FR = [
  '',
  'dix',
  'vingt',
  'trente',
  'quarante',
  'cinquante',
  'soixante',
  'soixante',
  'quatre-vingt',
  'quatre-vingt',
];

function underHundredToFrench(n: number): string {
  if (n < 20) return UNITS_FR[n];
  const t = Math.floor(n / 10);
  const u = n % 10;

  if (t === 7) {
    // 70..79
    if (u === 1) return 'soixante et onze';
    return `soixante-${UNITS_FR[10 + u]}`;
  }
  if (t === 8) {
    // 80..89
    if (u === 0) return 'quatre-vingts';
    return `quatre-vingt-${UNITS_FR[u]}`;
  }
  if (t === 9) {
    // 90..99
    return `quatre-vingt-${UNITS_FR[10 + u]}`;
  }

  // 20..69
  if (u === 0) return TENS_FR[t];
  if (u === 1) return `${TENS_FR[t]} et un`;
  return `${TENS_FR[t]}-${UNITS_FR[u]}`;
}

function underThousandToFrench(n: number, trailingUnit = true): string {
  if (n < 100) return underHundredToFrench(n);
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const hWord = h === 1 ? 'cent' : `${UNITS_FR[h]} cent`;
  if (rest === 0) {
    return h > 1 && trailingUnit ? `${hWord}s` : hWord;
  }
  return `${hWord} ${underHundredToFrench(rest)}`;
}

export function intToFrenchWords(num: number): string {
  if (!Number.isFinite(num)) return '';
  if (num < 0) return `moins ${intToFrenchWords(Math.abs(num))}`;
  const n = Math.round(num);
  if (n === 0) return 'zéro';
  if (n < 1000) return underThousandToFrench(n, true);

  if (n < 1_000_000) {
    const k = Math.floor(n / 1000);
    const rest = n % 1000;
    const kWord = k === 1 ? 'mille' : `${underThousandToFrench(k, false)} mille`;
    if (rest === 0) return kWord;
    return `${kWord} ${underThousandToFrench(rest, true)}`;
  }

  const m = Math.floor(n / 1_000_000);
  const rest = n % 1_000_000;
  const mWord = m === 1 ? 'un million' : `${intToFrenchWords(m)} millions`;
  if (rest === 0) return mWord;
  return `${mWord} ${intToFrenchWords(rest)}`;
}

function numericTokenToFrench(raw: string): string {
  const isNeg = raw.startsWith('-');
  const unsigned = isNeg ? raw.slice(1) : raw;

  // Treat 19,500 or 19.500 (groups of 3 digits) as thousands separator, NEVER as "virgule"!
  if (/^\d{1,3}(?:[,.]\d{3})+$/.test(unsigned)) {
    const val = parseInt(unsigned.replace(/[,.]/g, ''), 10);
    if (Number.isNaN(val)) return raw;
    return isNeg ? `moins ${intToFrenchWords(val)}` : intToFrenchWords(val);
  }

  // Genuine decimal (e.g., 12.5 or 12,5)
  const decMatch = unsigned.match(/^(\d+)[.,](\d{1,2})$/);
  if (decMatch) {
    const whole = parseInt(decMatch[1], 10);
    const frac = parseInt(decMatch[2], 10);
    const wholeWords = intToFrenchWords(whole);
    const combined = frac === 0 ? wholeWords : `${wholeWords} virgule ${intToFrenchWords(frac)}`;
    return isNeg ? `moins ${combined}` : combined;
  }

  const val = parseInt(unsigned.replace(/[,.]/g, ''), 10);
  if (Number.isNaN(val)) return raw;
  return isNeg ? `moins ${intToFrenchWords(val)}` : intToFrenchWords(val);
}

/**
 * Converts all numbers (amounts, thousands, percentages, counts, dates) and abbreviations
 * in a French message into natural spoken French words BEFORE calling speechSynthesis,
 * so "19,500 DH" reads as "dix-neuf mille cinq cents dirhams" and never "virgule".
 * Never alters the visual text shown in chat bubbles.
 */
export function convertTextForFrenchSpeech(input: string): string {
  let text = input;

  text = text
    .replace(/\bDH\b/gi, 'dirhams')
    .replace(/\bMAD\b/gi, 'dirhams')
    .replace(/[⚠️✅•·📍]/g, ' ');

  // Dates YYYY-MM-DD
  text = text.replace(/\b(20\d{2})-(\d{2})-(\d{2})\b/g, (_m, y, mo, d) => {
    const months = [
      '', 'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
      'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
    ];
    const day = parseInt(d, 10);
    const monthIdx = parseInt(mo, 10);
    const year = parseInt(y, 10);
    const monthName = months[monthIdx] || intToFrenchWords(monthIdx);
    return `${intToFrenchWords(day)} ${monthName} ${intToFrenchWords(year)}`;
  });

  // Year-Month YYYY-MM
  text = text.replace(/\b(20\d{2})-(\d{2})\b/g, (_m, y, mo) => {
    const months = [
      '', 'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
      'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
    ];
    const monthIdx = parseInt(mo, 10);
    const year = parseInt(y, 10);
    const monthName = months[monthIdx] || intToFrenchWords(monthIdx);
    return `${monthName} ${intToFrenchWords(year)}`;
  });

  // Percentages
  text = text.replace(/(\d+(?:[,.]\d+)?)\s*%/g, (_m, num) => {
    return `${numericTokenToFrench(num)} pour cent`;
  });

  // Numbers with thousands separators, decimals, or negative signs
  text = text.replace(/(^|[\s(:+])(-?\d{1,3}(?:[,.]\d{3})+|-?\d+(?:[.,]\d{1,2})?)(?=$|[\s).,،:;!?])/g, (_m, prefix, num) => {
    return `${prefix}${numericTokenToFrench(num)}`;
  });

  // Catch any leftover standalone digits
  text = text.replace(/\d+/g, (digits) => intToFrenchWords(parseInt(digits, 10)));

  return text.replace(/[ \t]+/g, ' ').replace(/ *\n+ */g, '\n').trim();
}
