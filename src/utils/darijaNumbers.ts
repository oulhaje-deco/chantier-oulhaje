const ONES_DAR = [
  '',
  'واحد',
  'جوج',
  'تلاتة',
  'ربعة',
  'خمسة',
  'ستة',
  'سبعة',
  'تمنية',
  'تسعود',
];

const TEENS_DAR = [
  'عشرة',
  'حداش',
  'طناش',
  'تلطاش',
  'ربعطاش',
  'خمسطاش',
  'سطاش',
  'سبعطاش',
  'تمنطاش',
  'تسعتاشر',
];

const TENS_DAR = [
  '',
  'عشرة',
  'عشرين',
  'تلاتين',
  'ربعين',
  'خمسين',
  'ستين',
  'سبعين',
  'تمانين',
  'تسعين',
];

const HUNDREDS_DAR = [
  '',
  'مية',
  'ميتين',
  'تلتمية',
  'ربعمية',
  'خمسمية',
  'ستمية',
  'سبعمية',
  'تمنمية',
  'تسعمية',
];

function underThousandToDarija(n: number): string {
  if (n === 0) return '';
  if (n < 10) return ONES_DAR[n];
  if (n < 20) return TEENS_DAR[n - 10];
  if (n < 100) {
    const t = Math.floor(n / 10);
    const o = n % 10;
    if (o === 0) return TENS_DAR[t];
    return `${ONES_DAR[o]} و${TENS_DAR[t]}`;
  }
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (rest === 0) return HUNDREDS_DAR[h];
  return `${HUNDREDS_DAR[h]} و${underThousandToDarija(rest)}`;
}

function thousandsToDarija(k: number): string {
  if (k <= 0) return '';
  if (k === 1) return 'ألف';
  if (k === 2) return 'ألفين';
  if (k === 3) return 'تلتالاف';
  if (k === 4) return 'ربعالاف';
  if (k === 5) return 'خمسالاف';
  if (k === 6) return 'ستالاف';
  if (k === 7) return 'سبعالاف';
  if (k === 8) return 'تمنالاف';
  if (k === 9) return 'تسعالاف';
  if (k === 10) return 'عشرة آلاف';
  if (k < 20) return `${TEENS_DAR[k - 10]} ألف`;
  if (k < 100) return `${underThousandToDarija(k)} ألف`;
  return `${underThousandToDarija(k)} ألف`;
}

export function intToDarijaWords(num: number): string {
  if (!Number.isFinite(num)) return '';
  if (num < 0) return `ناقص ${intToDarijaWords(Math.abs(num))}`;
  const n = Math.round(num);
  if (n === 0) return 'صفر';
  if (n < 1000) return underThousandToDarija(n);

  if (n < 1_000_000) {
    const k = Math.floor(n / 1000);
    const rest = n % 1000;
    const kWords = thousandsToDarija(k);
    if (rest === 0) return kWords;
    return `${kWords} و${underThousandToDarija(rest)}`;
  }

  const m = Math.floor(n / 1_000_000);
  const rest = n % 1_000_000;
  const mWords = m === 1 ? 'مليون' : m === 2 ? 'مليونين' : `${intToDarijaWords(m)} مليون`;
  if (rest === 0) return mWords;
  return `${mWords} و${intToDarijaWords(rest)}`;
}

/**
 * Normalizes a numeric token (handling thousands separators like 19,500 or 19.500)
 * and converts it into natural Moroccan Darija words for TTS.
 */
function numericTokenToDarija(raw: string): string {
  // Handle negative sign separately
  const isNeg = raw.startsWith('-');
  const unsigned = isNeg ? raw.slice(1) : raw;

  // Treat 1,234 or 1.234 (exactly 3 trailing digits) as thousands separator, NOT decimal!
  let cleaned = unsigned;
  if (/^\d{1,3}(?:[,.]\d{3})+$/.test(unsigned)) {
    cleaned = unsigned.replace(/[,.]/g, '');
    const val = parseInt(cleaned, 10);
    if (Number.isNaN(val)) return raw;
    return isNeg ? `ناقص ${intToDarijaWords(val)}` : intToDarijaWords(val);
  }

  // Genuine decimal (e.g., 12.5 or 12,5)
  const decMatch = unsigned.match(/^(\d+)[.,](\d{1,2})$/);
  if (decMatch) {
    const whole = parseInt(decMatch[1], 10);
    const frac = parseInt(decMatch[2], 10);
    const wholeWords = intToDarijaWords(whole);
    const fracWords = frac === 5 ? 'ونص' : frac === 0 ? '' : `فاصلة ${intToDarijaWords(frac)}`;
    const combined = fracWords ? `${wholeWords} ${fracWords}` : wholeWords;
    return isNeg ? `ناقص ${combined}` : combined;
  }

  const val = parseInt(unsigned.replace(/[,.]/g, ''), 10);
  if (Number.isNaN(val)) return raw;
  return isNeg ? `ناقص ${intToDarijaWords(val)}` : intToDarijaWords(val);
}

/**
 * Converts all numbers (amounts, percentages, counts, dates) and stray French labels
 * in a Moroccan Darija message into pure spoken Darija words BEFORE calling speechSynthesis.
 * Never alters the visual text shown in chat bubbles.
 */
export function convertTextForDarijaSpeech(input: string): string {
  let text = input;

  // Replace bilingual slash labels & icons so a Darija reply reads purely in Arabic/Darija
  text = text
    .replace(/\s*\/\s*Caisse/gi, '')
    .replace(/\bCaisse\b/gi, 'الكيس')
    .replace(/\bDH\b/gi, 'درهم')
    .replace(/[⚠️✅•·📍]/g, ' ');

  // Dates YYYY-MM-DD -> spoken Darija without reading dashes/French
  text = text.replace(/\b(20\d{2})-(\d{2})-(\d{2})\b/g, (_m, y, mo, d) => {
    const day = parseInt(d, 10);
    const month = parseInt(mo, 10);
    const year = parseInt(y, 10);
    return `${intToDarijaWords(day)} شهر ${intToDarijaWords(month)} ${intToDarijaWords(year)}`;
  });

  // Year-Month YYYY-MM -> شهر X عام Y
  text = text.replace(/\b(20\d{2})-(\d{2})\b/g, (_m, y, mo) => {
    const month = parseInt(mo, 10);
    const year = parseInt(y, 10);
    return `شهر ${intToDarijaWords(month)} ${intToDarijaWords(year)}`;
  });

  // Percentages: 28% -> تمنية وعشرين فالمية
  text = text.replace(/(\d+(?:[,.]\d+)?)\s*%/g, (_m, num) => {
    return `${numericTokenToDarija(num)} فالمية`;
  });

  // Currency/regular numbers (including negative, thousands with , or ., and decimals)
  text = text.replace(/(^|[\s(:+،])(-?\d{1,3}(?:[,.]\d{3})+|-?\d+(?:[.,]\d{1,2})?)(?=$|[\s).,،:;!?])/g, (_m, prefix, num) => {
    return `${prefix}${numericTokenToDarija(num)}`;
  });

  // Catch any leftover standalone digits
  text = text.replace(/\d+/g, (digits) => intToDarijaWords(parseInt(digits, 10)));

  return text.replace(/[ \t]+/g, ' ').replace(/ *\n+ */g, '\n').trim();
}
