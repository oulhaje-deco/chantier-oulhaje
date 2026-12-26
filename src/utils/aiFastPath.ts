import { AppData, CurrencyCode, LanguageCode } from '../types';
import {
  getDroguerieBalance,
  getWorkerStats,
  getWorkshopProfit,
  todayISO,
} from './calculations';

function unitWord(currency: CurrencyCode, lang: LanguageCode): string {
  if (currency === 'EUR') return '€';
  if (currency === 'USD') return '$';
  if (lang === 'dar' || lang === 'ar') return 'درهم';
  return 'DH';
}

function fmtNum(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[؟?!.,،:;()\[\]"'`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripWorkshopPrefix(title: string): string {
  return normalize(title)
    .replace(/^(ورشة|فيلا|شقة|محل|دار|chantier|villa|app\.?|site)\s+/i, '')
    .trim();
}

const DARIJA_WORDS = new Set([
  'شحال', 'أشحال', 'واش', 'بغيت', 'بغيتي', 'باغي', 'ديال', 'ديالي', 'ديالك', 'ديالو', 'ديالها', 'ديالنا',
  'هاد', 'هادا', 'هادي', 'هادو', 'دابا', 'شنو', 'أشنو', 'كيفاش', 'علاش', 'فين', 'شكون', 'فاش', 'منين',
  'كاين', 'كاينة', 'كاينين', 'ماكاينش', 'ماكينش', 'بزاف', 'شوية', 'غير', 'باش', 'ملي', 'إلا', 'ولا',
  'ماشي', 'مزيان', 'مزيانة', 'صافي', 'واخا', 'آه', 'والو', 'عندي', 'عندك', 'عندو', 'عندنا', 'عندهم',
  'ربحت', 'صرفت', 'خلصت', 'عطيت', 'زيد', 'نقص', 'سالي', 'تسالي', 'قربات', 'قرب', 'خدام', 'خدامة',
  'الخدامة', 'لخدامة', 'الأوراش', 'الاوراش', 'اوراش', 'السلعة', 'سلعة', 'الكرونو', 'كرونو', 'الدروكري',
  'دروكري', 'ماكلة', 'تلفون', 'اللي', 'قوليا', 'وريني', 'عطيني', 'سمع', 'حبس', 'خاصني', 'خاصك', 'خاصو',
  'نقدر', 'ندير', 'دير', 'تقدر', 'كيجاوب', 'كيبان', 'كيعطي', 'كنهضر', 'هضرت', 'سولت', 'جاوبني',
  'فالمجموع', 'للمجموع', 'فهادي', 'فهاد', 'بصح', 'ديما', 'حتى', 'شي', 'واحد', 'جوج', 'بلا', 'معاك',
  'معاه', 'ليه', 'ليها', 'ليهم', 'عليا', 'عليك', 'عليهم', 'سلف', 'كريدي', 'خاسر', 'رابح', 'عاود',
  'حيد', 'صاوب', 'نوض', 'دغيا', 'الحيط', 'صباغة', 'أجي', 'اجي', 'لهنا', 'كتسمعني', 'سمعتيني', 'ألو',
  'الو', 'فهمتش', 'مافهمتش', 'لاباس', 'سلام',
]);

const MSA_WORDS = new Set([
  'كم', 'ماذا', 'ماهي', 'ماهو', 'لماذا', 'أين', 'متى', 'هل', 'أريد', 'أرجو', 'فضلك', 'يرجى',
  'أخبرني', 'أضف', 'أعطني', 'سجل', 'احذف', 'عدل', 'الذي', 'التي', 'الذين', 'هذا', 'هذه', 'هؤلاء',
  'الآن', 'جداً', 'جدا', 'ليس', 'ليست', 'يوجد', 'توجد', 'لدي', 'لديك', 'لدينا', 'إجمالي', 'المتبقي',
  'الأرباح', 'أرباح', 'أرباحي', 'المصروفات', 'مصاريفي', 'العمال', 'الموظفين', 'المخزون', 'الموردين', 'الفواتير', 'العميل', 'العملاء',
  'أفضل', 'أسوأ', 'مقارنة', 'ملخص', 'شكراً', 'شكرا', 'صباح', 'مساء', 'أرجوك', 'يمكنك',
  'كيف', 'يجب', 'حساب', 'رصيد', 'نسبة', 'العربية', 'بالعربية', 'تفاصيل', 'الرجاء', 'أعطيني',
  'مرحبا', 'مرحباً', 'أهلا', 'أهلاً', 'نعم', 'أفهم', 'فهمت', 'السؤال', 'عدد', 'المساعد', 'مساعدي',
]);

const FRENCH_WORDS = new Set([
  'le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'est', 'sont', 'suis', 'avec', 'pour', 'dans',
  'sur', 'par', 'pas', 'plus', 'que', 'qui', 'quoi', 'quel', 'quelle', 'quels', 'quelles', 'combien',
  'comment', 'pourquoi', 'où', 'bonjour', 'bonsoir', 'salut', 'coucou', 'allo', 'merci', 'oui', 'non', 'je', 'tu',
  'il', 'elle', 'nous', 'vous', 'mon', 'ma', 'mes', 'ton', 'ta', 'votre', 'notre', 'chantier',
  'chantiers', 'bénéfice', 'benefice', 'dépense', 'depense', 'dépenses', 'depenses', 'ouvrier',
  'ouvriers', 'avance', 'faible', 'ajoute', 'ajouter', 'enregistre', 'enregistrer', 'client', 'clients',
  'prix', 'payé', 'reste', 'mois', 'meilleur', 'fournisseur', 'dette', 'dettes', 'aujourd', 'demain',
  'hier', 'très', 'bon', 'faire', 'veux', 'peux', 'pouvez', 'donne', 'dis', 'montre', 'parler',
  'français', 'francais', 'réponds', 'reponds', 'svp', 'sil', 'plait', 'plaît', 'beaucoup',
  'gagné', 'gagne', 'gagnée', 'gagnee', 'gagner', 'revenu', 'revenus', 'dépensé', 'ai', 'j',
  'aide', 'comprends', 'répéter', 'repeter', 'écoute', 'ecoute', 'rappel', 'rappels', 'nombre',
]);

const ENGLISH_WORDS = new Set([
  'the', 'is', 'are', 'am', 'was', 'were', 'be', 'have', 'has', 'had', 'do', 'does', 'did', 'will',
  'would', 'can', 'could', 'should', 'what', 'how', 'why', 'where', 'when', 'who', 'which', 'this',
  'that', 'these', 'those', 'my', 'your', 'our', 'their', 'me', 'you', 'for', 'with', 'from', 'about',
  'into', 'on', 'in', 'at', 'to', 'of', 'and', 'or', 'but', 'not', 'no', 'yes', 'hello', 'hi', 'hey',
  'please', 'thanks', 'thank', 'profit', 'expense', 'expenses', 'cost', 'budget', 'price', 'paid',
  'remaining', 'owe', 'owes', 'debt', 'worker', 'workers', 'site', 'sites', 'workshop', 'workshops',
  'low', 'inventory', 'supplier', 'suppliers', 'timer', 'timers', 'advance', 'add', 'record', 'start',
  'stop', 'show', 'tell', 'give', 'list', 'best', 'worst', 'today', 'month', 'money', 'revenue',
  'write', 'draft', 'message', 'english', 'answer', 'reply', 'much', 'many', 'total', 'balance',
  'earned', 'earn', 'made', 'income', 'spent', 'spend',
]);

const ARABIZI_DARIJA_WORDS = new Set([
  'chhal', 'shhal', 'bghit', 'bghi', 'baghi', 'dial', 'dyal', 'daba', 'chno', 'chnou', 'achno',
  'kifach', 'kifash', '3lach', 'alach', 'fin', 'chkon', 'chkoun', 'kayn', 'kayna', 'makaynch',
  'bzzaf', 'bzaf', 'chwiya', 'ghir', 'bach', 'machi', 'mashi', 'mzyan', 'mzian', 'safi', 'wakha',
  'walo', 'walou', '3andi', 'andi', '3ndek', 'rbeht', 'rbe7t', 'sreft', 'khllest', 'zid', 'sali',
  'kheddam', 'khdam', 'khedama', 'khdama', 'wercha', 'wrcha', 'sl3a', 'sal3a', 'drogri', 'makla',
  'labas', 'afak', '3afak', 'dir', 'goulia', 'golia', 'wach', 'wash', 'darija', 'darja', 'drhem',
]);

const SPANISH_WORDS = new Set([
  'el', 'los', 'las', 'una', 'unos', 'unas', 'es', 'son', 'está', 'esta', 'están', 'con', 'para',
  'por', 'sobre', 'cuánto', 'cuanto', 'cómo', 'como', 'dónde', 'donde', 'qué', 'quién', 'hola',
  'gracias', 'sí', 'obra', 'obras', 'gasto', 'gastos', 'beneficio', 'gané', 'gane', 'precio',
  'trabajador', 'trabajadores', 'añade', 'agrega', 'registra', 'queda', 'mejor', 'cliente',
  'proveedor', 'deuda', 'inventario', 'español', 'espanol', 'ganado',
]);

const ZGH_WORDS = new Set([
  'azul', 'manect', 'rbiḥeɣ', 'sselɛa', 'ixddamen', 'iɣarman', 'amesruf', 'aself', 'tanemmirt',
  'amek', 'matta', 'yeggran', 'amexyul',
]);

const SHARED_LATIN_WORDS = new Set(['stock', 'whatsapp', 'ok', 'dh', 'mad', 'eur', 'usd', 'email', 'pdf']);

/**
 * Detects the dominant language of a user message across Moroccan Darija (Arabic or Arabizi),
 * Modern Standard Arabic, French, English, Spanish, and Amazigh.
 * Preserves `previousLang` for short/ambiguous follow-ups so the conversation stays locked.
 */
export function detectMessageLanguage(
  rawText: string,
  previousLang: LanguageCode
): LanguageCode {
  const cleaned = normalize(rawText);
  if (!cleaned) return previousLang;

  const tokens = cleaned
    .split(/\s+/)
    .map((tok) => tok.replace(/^['"-]+|['"-]+$/g, ''))
    .filter((tok) => tok.length > 0 && !/^\d+$/.test(tok));

  if (tokens.length === 0) return previousLang;

  let arabicWords = 0;
  let latinWords = 0;
  let darScore = 0;
  let msaScore = 0;
  let frScore = 0;
  let enScore = 0;
  let esScore = 0;
  let zghScore = 0;

  for (const tok of tokens) {
    if (/[\u0600-\u06FF]/.test(tok)) {
      arabicWords += 1;
      if (DARIJA_WORDS.has(tok) && !(tok === 'صافي' && /(كم|الربح|الأرباح|الدخل|الرصيد|الإجمالي)/.test(cleaned))) {
        darScore += 2;
      }
      if (tok === 'صافي' && /(كم|الربح|الأرباح|الدخل|الرصيد|الإجمالي)/.test(cleaned)) {
        msaScore += 1.5;
      }
      if (MSA_WORDS.has(tok)) msaScore += 2;
      if (/^(كن|كت|كي|كـ|ماشي)/.test(tok) && tok.length >= 4 && !MSA_WORDS.has(tok)) {
        darScore += 1.5;
      }
      if (tok === 'المصاريف' || tok === 'الربح') {
        msaScore += 0.5;
        darScore += 0.5;
      }
      if (/^ما.+ش$/.test(tok) && tok.length >= 5) {
        darScore += 2;
      }
    } else if (/[a-zà-ÿɛɣḥṛṣṭẓ]/i.test(tok)) {
      if (SHARED_LATIN_WORDS.has(tok)) continue;
      latinWords += 1;
      if (ARABIZI_DARIJA_WORDS.has(tok)) darScore += 2.5;
      if (FRENCH_WORDS.has(tok)) frScore += 2;
      if (ENGLISH_WORDS.has(tok)) enScore += 2;
      if (SPANISH_WORDS.has(tok)) esScore += 2;
      if (ZGH_WORDS.has(tok)) zghScore += 2.5;
      if (/[éèêëàâçùûôîïœ]/i.test(tok) && !/[ñáíóú]/i.test(tok)) frScore += 1.5;
      if (/[ñáíóú¿¡]/i.test(tok)) esScore += 1.5;
      if (/[ɛɣḥṛṣṭẓ]/i.test(tok)) zghScore += 2;
    }
  }

  if (/(بالفرنسية|en\s+français|en\s+francais|in\s+french)/i.test(cleaned)) return 'fr';
  if (/(بالإنجليزية|بالانجليزية|in\s+english|en\s+anglais)/i.test(cleaned)) return 'en';
  if (/(بالدارجة|darija|darja)/i.test(cleaned)) return 'dar';
  if (/(بالعربية\s+الفصحى|بالعربية|en\s+arabe|in\s+arabic)/i.test(cleaned)) return 'ar';
  if (/(بالإسبانية|en\s+español|in\s+spanish)/i.test(cleaned)) return 'es';

  const totalWords = arabicWords + latinWords;
  if (totalWords === 0) return previousLang;

  const candidates: Array<{ code: LanguageCode; score: number; rawMarker: number }> = [
    { code: 'dar', score: darScore + (arabicWords > latinWords ? arabicWords * 0.4 : 0), rawMarker: darScore },
    { code: 'ar', score: msaScore + (arabicWords > latinWords ? arabicWords * 0.35 : 0), rawMarker: msaScore },
    { code: 'fr', score: frScore + (latinWords > arabicWords ? latinWords * 0.15 : 0), rawMarker: frScore },
    { code: 'en', score: enScore + (latinWords > arabicWords ? latinWords * 0.15 : 0), rawMarker: enScore },
    { code: 'es', score: esScore + (latinWords > arabicWords ? latinWords * 0.15 : 0), rawMarker: esScore },
    { code: 'zgh', score: zghScore, rawMarker: zghScore },
  ];

  candidates.sort((a, b) => b.score - a.score);
  const top = candidates[0];
  const second = candidates[1];

  if (top.rawMarker >= 1.5 && top.score > second.score) {
    return top.code;
  }

  if (arabicWords > latinWords) {
    if (previousLang === 'dar' || previousLang === 'ar') return previousLang;
    return 'dar';
  }

  if (latinWords > arabicWords) {
    return previousLang;
  }

  return previousLang;
}

const ACTION_RE =
  /(^|\s)(زيد|أضف|ضيف|سجل|عطيت|عطي|بدا|شغل|وقف|حبس|سالي|شري|دير\s+تذكير|فكرني|خلق|صاوب|ajoute|enregistre|démarre|arrête|achète|add|record|start|stop|buy|remind|añade|agrega|registra|compra|rnu|fki|sbedd)(\s|$)/i;

const ADVICE_RE =
  /(كيف|كيفاش|شنو\s+ندير|أشنو\s+ندير|رطوبة|جوتن|سامبل|ستيكو|ديكور|صباغة\s+الخشب|الحديد|صدا|واتساب|رسالة|بريد|مقارنة|تحليل|خطة|نصيحة|comment|pourquoi|humidité|stucco|whatsapp|message|rédige|écris|how\s+to|why|humidity|email|draft|write|cómo|humedad|redacta|amek|taluɣt)/i;

const NUMBER_RE =
  /(شحال|أشحال|كم|ربح|ربحت|مصاريف|مصروف|صرفت|باقي|خلص|تخلص|ثمن|مدخول|دخلت|أحسن|أفضل|فلوس|حساب|combien|bénéfice|benefice|profit|dépense|depense|dépensé|reste|payé|prix|meilleur|chiffre|gagné|gagne|revenu|how\s+much|expense|spent|remaining|paid|best|revenue|earned|earn|made|income|cuánto|gasto|beneficio|ganado|queda|mejor|manect|rbiḥeɣ)/i;

const STOCK_RE =
  /(سلعة|مخزون|سطل|قربات|قرب|تسالي|ناقص|سالات|stock|faible|manque|low|inventory|bajo|inventario|sselɛa)/i;

const WORKER_RE =
  /(خدام|خدامة|عامل|عمال|صباغ|مساعد|معلم|سلف|خلاص|أجرة|ouvrier|salaire|avance|worker|advance|owed|pay|trabajador|anticipo|ixddamen|aself)/i;

const TIMER_RE = /(كرونو|مؤقت|الوقت|شكون\s+خدام|chrono|timer|en\s+cours|running|cronómetro)/i;

const DROGUERIE_RE =
  /(دروكري|مورد|كريدي|دين|مسالين|فورنصور|droguerie|fournisseur|dette|crédit|supplier|debt|proveedor|deuda)/i;

const REMINDER_RE = /(تذكير|موعد|مواعيد|برنامج|rappel|reminder|recordatorio)/i;

const WORKSHOP_RE =
  /(ورشة|ورش|اوراش|أوراش|زبون|كليان|فيلا|شقة|شقق|محل|تقرير|chantier|appartement|client|site|workshop|report|rapport|obra|cliente|informe)/i;

const QUERY_STOP_WORDS = new Set([
  'ورشة', 'ورش', 'الورشة', 'الورش', 'اوراش', 'أوراش', 'الأوراش', 'شقة', 'شقق', 'فيلا', 'محل', 'دار',
  'عطيني', 'أعطني', 'أعطيني', 'وريني', 'قوليا', 'بغيت', 'تقرير', 'كامل', 'مفصل', 'شامل', 'تفاصيل',
  'كاملة', 'كاع', 'جميع', 'كل', 'على', 'ديال', 'ديالي', 'ديالك', 'ديالو', 'ديالنا', 'تاع', 'عن', 'في', 'من', 'إلى', 'الى', 'مع', 'هاد', 'هادا', 'هادي', 'هذا', 'هذه',
  'شحال', 'شنو', 'أشنو', 'كيفاش', 'كيف', 'كم', 'ربح', 'ربحت', 'ارباح', 'أرباح', 'الأرباح', 'الربح', 'مصاريف',
  'المصاريف', 'مصروف', 'صرفت', 'باقي', 'الباقي', 'فلوس', 'حساب', 'الزبون', 'الزبناء', 'اللي', 'كاين', 'كاينة',
  'أحسن', 'احسن', 'أفضل', 'افضل', 'أكثر', 'اكثر', 'مهارة', 'واش',
  'ليا', 'ليك', 'ليهم', 'لينا', 'عند', 'عندي', 'عندك', 'عندنا', 'عندهم', 'دابا', 'دبا', 'فين', 'شكون', 'علاش',
  'فوق', 'تحت', 'بعد', 'قبل', 'بين', 'غير', 'بلا', 'بزاف', 'شوية', 'شي', 'حاجة', 'اليوم', 'غدا', 'البارح',
  'تذكير', 'التذكير', 'تذكيرات', 'التذكيرات', 'موعد', 'مواعيد', 'الموعد', 'المواعيد', 'برنامج', 'البرنامج',
  'عمال', 'العمال', 'عامل', 'خدام', 'خدامة', 'الخدامة', 'عدد', 'العدد', 'سلعة', 'السلعة', 'مخزون', 'المخزون',
  'rapport', 'complet', 'chantier', 'chantiers', 'détails', 'details', 'sur', 'des', 'les', 'une', 'mon', 'mes', 'meilleur', 'meilleure', 'quel', 'quelle', 'combien', 'rappel', 'rappels', 'pour', 'dans', 'avec', 'plus', 'reste',
  'full', 'report', 'about', 'all', 'workshop', 'site', 'expenses', 'profit', 'best', 'what', 'how', 'much', 'many', 'reminder', 'reminders', 'informe', 'obra', 'sobre', 'mejor', 'cuanto', 'cuantos', 'recordatorio',
]);

function statusLabel(status: string, lang: LanguageCode): string {
  const map: Record<string, Record<LanguageCode, string>> = {
    new: { dar: 'جديدة', ar: 'جديدة', fr: 'Nouveau', en: 'New', es: 'Nueva', zgh: 'Amaynu' },
    in_progress: { dar: 'خدامة حالياً', ar: 'قيد التنفيذ', fr: 'En cours', en: 'In progress', es: 'En curso', zgh: 'G ubrid' },
    completed: { dar: 'ساليناها', ar: 'مكتملة', fr: 'Terminé', en: 'Completed', es: 'Completada', zgh: 'Tfuk' },
    paid: { dar: 'مخلصة', ar: 'مدفوعة', fr: 'Payé', en: 'Paid', es: 'Pagada', zgh: 'Ittuxelles' },
    settled: { dar: 'مصفّية', ar: 'مسوّاة', fr: 'Réglé', en: 'Settled', es: 'Liquidada', zgh: 'Ittufru' },
    cancelled: { dar: 'ملغاة', ar: 'ملغاة', fr: 'Annulé', en: 'Cancelled', es: 'Cancelada', zgh: 'Ittubṭel' },
  };
  return map[status]?.[lang] ?? status;
}

function findMatchingWorkshops(rawQuestion: string, workshops: AppData['workshops']): AppData['workshops'] {
  const q = normalize(rawQuestion);
  if (!q) return [];

  // 1) Direct full/short title or client name match
  const direct = workshops.filter((w) => {
    const full = normalize(w.title);
    const short = stripWorkshopPrefix(w.title);
    const client = normalize(w.clientName);
    const addr = normalize(w.clientAddress || '');
    return (
      (full.length >= 3 && q.includes(full)) ||
      (short.length >= 3 && q.includes(short)) ||
      (client.length >= 4 && q.includes(client)) ||
      (addr.length >= 5 && q.includes(addr))
    );
  });
  if (direct.length > 0) return direct;

  // 2) Keyword match to capture ALL apartments/sub-workshops sharing a name (e.g. "ورش جابر" -> all "جابر" apartments)
  const keywords = q
    .split(/\s+/)
    .map((tok) => tok.trim())
    .filter((tok) => tok.length >= 3 && !QUERY_STOP_WORDS.has(tok) && !/^\d+$/.test(tok));

  if (keywords.length === 0) return [];

  return workshops.filter((w) => {
    const haystack = normalize(`${w.title} ${w.clientName} ${w.clientAddress || ''}`);
    const words = haystack.split(/[\s—\-–/,.:;()]+/).filter(Boolean);
    return keywords.some((kw) =>
      words.some((word) => word === kw || (kw.length >= 4 && (word.startsWith(kw) || word === `ال${kw}`)))
    );
  });
}

function summaryPrefix(lang: LanguageCode): string {
  if (lang === 'fr') return 'Résumé :';
  if (lang === 'en') return 'Summary:';
  if (lang === 'es') return 'Resumen:';
  if (lang === 'zgh') return 'Agzul:';
  return 'الخلاصة:';
}

function formatWorkshopBlock(
  w: AppData['workshops'][number],
  expenses: AppData['expenses'],
  lang: LanguageCode,
  u: string,
  includeExpenseLines: boolean
): string[] {
  const pf = getWorkshopProfit(w, expenses);
  const wsExpenses = expenses
    .filter((e) => e.workshopId === w.id)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const rem = Math.max(0, pf.clientRemaining);
  const stLabel = statusLabel(w.status, lang);
  const lines: string[] = [];

  if (lang === 'dar') {
    lines.push(`• الورشة: ${w.title} — الحالة: ${stLabel}`);
    if (w.clientName) lines.push(`• الزبون: ${w.clientName}${w.clientPhone ? ` (${w.clientPhone})` : ''}`);
    lines.push(`• التاريخ: من ${w.startDate} حتى ${w.endDate}`);
    lines.push(`• الثمن المتفق عليه: ${fmtNum(w.agreedPrice)} ${u} | المخلص: ${fmtNum(w.paidAmount)} ${u} | الباقي عند الزبون: ${fmtNum(rem)} ${u}`);
    lines.push(`• المصاريف (${wsExpenses.length} عملية): ${fmtNum(pf.totalExpenses)} ${u} | الربح الحقيقي: ${fmtNum(pf.realProfit)} ${u}`);
    if (includeExpenseLines && wsExpenses.length > 0) {
      lines.push(`• تفاصيل المصاريف:`);
      for (const e of wsExpenses) {
        lines.push(`  • ${e.date} — ${e.category}: ${fmtNum(e.amount)} ${u}${e.note ? ` (${e.note})` : ''}${e.paidBy ? ` — خلصها: ${e.paidBy}` : ''}`);
      }
    }
  } else if (lang === 'ar') {
    lines.push(`• الورشة: ${w.title} — الحالة: ${stLabel}`);
    if (w.clientName) lines.push(`• العميل: ${w.clientName}${w.clientPhone ? ` (${w.clientPhone})` : ''}`);
    lines.push(`• التاريخ: من ${w.startDate} إلى ${w.endDate}`);
    lines.push(`• السعر المتفق عليه: ${fmtNum(w.agreedPrice)} ${u} | المدفوع: ${fmtNum(w.paidAmount)} ${u} | المتبقي لدى العميل: ${fmtNum(rem)} ${u}`);
    lines.push(`• المصاريف (${wsExpenses.length} عملية): ${fmtNum(pf.totalExpenses)} ${u} | الربح الحقيقي: ${fmtNum(pf.realProfit)} ${u}`);
    if (includeExpenseLines && wsExpenses.length > 0) {
      lines.push(`• تفاصيل المصاريف:`);
      for (const e of wsExpenses) {
        lines.push(`  • ${e.date} — ${e.category}: ${fmtNum(e.amount)} ${u}${e.note ? ` (${e.note})` : ''}${e.paidBy ? ` — بواسطة: ${e.paidBy}` : ''}`);
      }
    }
  } else if (lang === 'fr') {
    lines.push(`• Chantier : ${w.title} — Statut : ${stLabel}`);
    if (w.clientName) lines.push(`• Client : ${w.clientName}${w.clientPhone ? ` (${w.clientPhone})` : ''}`);
    lines.push(`• Dates : du ${w.startDate} au ${w.endDate}`);
    lines.push(`• Prix convenu : ${fmtNum(w.agreedPrice)} ${u} | Payé : ${fmtNum(w.paidAmount)} ${u} | Reste client : ${fmtNum(rem)} ${u}`);
    lines.push(`• Dépenses (${wsExpenses.length}) : ${fmtNum(pf.totalExpenses)} ${u} | Bénéfice réel : ${fmtNum(pf.realProfit)} ${u}`);
    if (includeExpenseLines && wsExpenses.length > 0) {
      lines.push(`• Détail des dépenses :`);
      for (const e of wsExpenses) {
        lines.push(`  • ${e.date} — ${e.category} : ${fmtNum(e.amount)} ${u}${e.note ? ` (${e.note})` : ''}${e.paidBy ? ` — payé par : ${e.paidBy}` : ''}`);
      }
    }
  } else if (lang === 'es') {
    lines.push(`• Obra: ${w.title} — Estado: ${stLabel}`);
    if (w.clientName) lines.push(`• Cliente: ${w.clientName}${w.clientPhone ? ` (${w.clientPhone})` : ''}`);
    lines.push(`• Fechas: del ${w.startDate} al ${w.endDate}`);
    lines.push(`• Precio acordado: ${fmtNum(w.agreedPrice)} ${u} | Pagado: ${fmtNum(w.paidAmount)} ${u} | Pendiente: ${fmtNum(rem)} ${u}`);
    lines.push(`• Gastos (${wsExpenses.length}): ${fmtNum(pf.totalExpenses)} ${u} | Beneficio real: ${fmtNum(pf.realProfit)} ${u}`);
    if (includeExpenseLines && wsExpenses.length > 0) {
      lines.push(`• Detalle de gastos:`);
      for (const e of wsExpenses) {
        lines.push(`  • ${e.date} — ${e.category}: ${fmtNum(e.amount)} ${u}${e.note ? ` (${e.note})` : ''}`);
      }
    }
  } else if (lang === 'zgh') {
    lines.push(`• Aɣarm: ${w.title} — Addad: ${stLabel}`);
    if (w.clientName) lines.push(`• Amsaɣ: ${w.clientName}`);
    lines.push(`• Azemz: ${w.startDate} - ${w.endDate}`);
    lines.push(`• Atig: ${fmtNum(w.agreedPrice)} ${u} | Ittuxelles: ${fmtNum(w.paidAmount)} ${u} | Yeggran: ${fmtNum(rem)} ${u}`);
    lines.push(`• Imesrufen (${wsExpenses.length}): ${fmtNum(pf.totalExpenses)} ${u} | Rrbeḥ: ${fmtNum(pf.realProfit)} ${u}`);
    if (includeExpenseLines && wsExpenses.length > 0) {
      for (const e of wsExpenses) {
        lines.push(`  • ${e.date} — ${e.category}: ${fmtNum(e.amount)} ${u}${e.note ? ` (${e.note})` : ''}`);
      }
    }
  } else {
    lines.push(`• Site: ${w.title} — Status: ${stLabel}`);
    if (w.clientName) lines.push(`• Client: ${w.clientName}${w.clientPhone ? ` (${w.clientPhone})` : ''}`);
    lines.push(`• Dates: ${w.startDate} to ${w.endDate}`);
    lines.push(`• Agreed price: ${fmtNum(w.agreedPrice)} ${u} | Paid: ${fmtNum(w.paidAmount)} ${u} | Remaining: ${fmtNum(rem)} ${u}`);
    lines.push(`• Expenses (${wsExpenses.length}): ${fmtNum(pf.totalExpenses)} ${u} | Real profit: ${fmtNum(pf.realProfit)} ${u}`);
    if (includeExpenseLines && wsExpenses.length > 0) {
      lines.push(`• Expense breakdown:`);
      for (const e of wsExpenses) {
        lines.push(`  • ${e.date} — ${e.category}: ${fmtNum(e.amount)} ${u}${e.note ? ` (${e.note})` : ''}${e.paidBy ? ` — paid by: ${e.paidBy}` : ''}`);
      }
    }
  }

  return lines;
}

function wakeReply(lang: LanguageCode): string {
  switch (lang) {
    case 'fr':
      return 'Oui, je suis là.';
    case 'en':
      return 'Yes, I am here.';
    case 'es':
      return 'Sí, estoy aquí.';
    case 'zgh':
      return 'Iyih, aq-iyi da.';
    case 'ar':
    case 'dar':
    default:
      return 'نعم، أنا هنا.';
  }
}

function notUnderstoodReply(lang: LanguageCode): string {
  switch (lang) {
    case 'ar':
      return 'لم أفهم، أعد لي السؤال.';
    case 'fr':
      return 'Je n’ai pas compris, répétez la question.';
    case 'en':
      return "I didn't understand, please repeat the question.";
    case 'es':
      return 'No entendí, repite la pregunta.';
    case 'zgh':
      return 'Ur fhimeɣ ara, ales-iyi-d asteqsi.';
    case 'dar':
    default:
      return 'ما فهمتش، عاود ليا السؤال.';
  }
}

function greetingReply(lang: LanguageCode): string {
  switch (lang) {
    case 'ar':
      return 'أهلاً وسهلاً، كيف يمكنني مساعدتك؟';
    case 'fr':
      return 'Bonjour, comment puis-je vous aider ?';
    case 'en':
      return 'Hello! How can I help you?';
    case 'es':
      return '¡Hola! ¿Cómo puedo ayudarte?';
    case 'zgh':
      return 'Azul! Amek zemreɣ ad k-ɛiwneɣ?';
    case 'dar':
    default:
      return 'وعليكم السلام، كيفاش نقدر نعاونك؟';
  }
}

const WAKE_ONLY_RE =
  /^(يا\s+مساعد|يا\s+المساعد|يا\s+مساعدي|أجي\s+لهنا|اجي\s+لهنا|أجي|اجي|مساعد|المساعد|مساعدي|ألو|الو|واش\s+كتسمعني|كتسمعني|سمعتيني|hey\s+assistant|ok\s+assistant|assistant|dis\s+assistant|allo|tu\s+m'?ecoutes|tu\s+m'?écoutes|are\s+you\s+there|oye\s+asistente|asistente)$/i;

const WAKE_PREFIX_RE =
  /^(يا\s+مساعد|يا\s+المساعد|يا\s+مساعدي|أجي\s+لهنا|اجي\s+لهنا|أجي|اجي|مساعدي|المساعد|مساعد|ألو|الو|hey\s+assistant|ok\s+assistant|dis\s+assistant|assistant|allo|oye\s+asistente|asistente)\s+/i;

const GREETING_ONLY_RE =
  /^(السلام\s+عليكم|سلام\s+عليكم|السلام|سلام|صباح\s+الخير|مساء\s+الخير|مرحبا|مرحباً|أهلا|أهلاً|salam\s+alikoum|salam|bonjour|bonsoir|salut|coucou|hello|hi|hey|hola|azul)(\s+(عليك|ورحمة\s+الله|خويا|صاحبي|assistant|مساعد|يا\s+مساعد))?$/i;

function isUnintelligibleInput(raw: string, normalized: string): boolean {
  if (!raw.trim()) return true;
  // Pure punctuation, symbols, emojis, or numbers only
  if (!normalized || /^[\d\s]+$/.test(normalized)) return true;

  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  // Single very short token that is not a known word (e.g., "س", "ق", "x", "ab")
  if (tokens.length === 1) {
    const tok = tokens[0];
    if (tok.length <= 2) {
      const allowedShort = new Set(['hi', 'ok', 'يا', 'كم', 'ما', 'هل', 'آه']);
      if (!allowedShort.has(tok)) return true;
    }
    // Repeated identical character nonsense like "بببب", "qqq", "aaaa"
    if (/^(.)\1{2,}$/.test(tok)) return true;
    // Long single Latin token without vowels or matching common keyboard mashes
    if (/^[a-z]+$/.test(tok)) {
      if (tok.length >= 4 && !/[aeiouy]/.test(tok)) return true;
      if (/(asdf|qwer|zxcv|hjkl|ghjk|sdfg|dfgh|fghj|tyui|uiop|bnm)/i.test(tok)) return true;
      if (
        tok.length >= 5 &&
        !FRENCH_WORDS.has(tok) &&
        !ENGLISH_WORDS.has(tok) &&
        !SPANISH_WORDS.has(tok) &&
        !ARABIZI_DARIJA_WORDS.has(tok) &&
        !ZGH_WORDS.has(tok) &&
        !SHARED_LATIN_WORDS.has(tok) &&
        /(.)\1\1/.test(tok)
      ) {
        return true;
      }
    }
    // Random repeated Arabic chars like "ههههه" aren't questions
    if (/^[\u0600-\u06FF]+$/.test(tok) && tok.length >= 4 && new Set(tok).size <= 2) {
      return true;
    }
  }

  return false;
}

/**
 * Answers data/report questions immediately from real local app data with COMPLETE,
 * structured output (Title -> Detailed bullet points -> Summary).
 * Returns null for actions, trade advice, WhatsApp drafts, or unmatched workshop names so Gemini handles them.
 */
export function tryInstantLocalAnswer(
  rawQuestion: string,
  data: AppData,
  lang: LanguageCode,
  currency: CurrencyCode,
  nowMs: number
): string | null {
  const initialQ = normalize(rawQuestion);
  if (!initialQ) return notUnderstoodReply(lang);
  if (initialQ.length > 180) return null;

  // 0) Exact wake word call (e.g. "يا مساعد", "أجي", "assistant")
  if (WAKE_ONLY_RE.test(initialQ)) {
    return wakeReply(lang);
  }

  // Strip optional wake prefix (e.g. "يا مساعد شحال ربحت؟" -> "شحال ربحت")
  const q = initialQ.replace(WAKE_PREFIX_RE, '').trim();
  const strippedRaw = rawQuestion.trim().replace(WAKE_PREFIX_RE, '').trim();
  if (!q) return wakeReply(lang);

  // 0b) Simple greetings
  if (GREETING_ONLY_RE.test(q)) {
    return greetingReply(lang);
  }

  // 0c) Unclear / gibberish / punctuation-only / numbers-only input
  if (isUnintelligibleInput(strippedRaw, q)) {
    return notUnderstoodReply(lang);
  }

  // Never intercept action commands, trade advice, or WhatsApp drafting
  if (ACTION_RE.test(q) || ADVICE_RE.test(q)) return null;

  const u = unitWord(currency, lang);
  const activeWorkshops = data.workshops.filter((w) => !w.archived && w.status !== 'cancelled');
  const activeWsIds = new Set(activeWorkshops.map((w) => w.id));
  const activeExpenses = data.expenses.filter((e) => activeWsIds.has(e.workshopId));
  const activeWorkers = data.workers.filter((w) => !w.archived);
  const wsTitleById = new Map<string, string>();
  data.workshops.forEach((w) => wsTitleById.set(w.id, w.title));

  // Match ALL workshops/apartments matching the question (supports multi-apartment names like "ورش جابر")
  const matchedWorkshops = findMatchingWorkshops(strippedRaw, activeWorkshops);

  // Match specific worker by name
  const matchedWorker = activeWorkers.find((w) => {
    const full = normalize(w.name);
    const first = full.split(' ')[0] || '';
    return (full.length >= 3 && q.includes(full)) || (first.length >= 4 && q.includes(first));
  });

  // 0d) Pending reminders query
  if (REMINDER_RE.test(q) && matchedWorkshops.length === 0) {
    const pending = data.reminders.filter((r) => !r.done);
    if (pending.length === 0) {
      if (lang === 'fr') return 'Aucun rappel en attente.';
      if (lang === 'en') return 'You have no pending reminders.';
      if (lang === 'es') return 'No tienes recordatorios pendientes.';
      if (lang === 'ar') return 'لا توجد تذكيرات معلقة حالياً.';
      return 'ما عندك حتى تذكير دابا.';
    }
    const header =
      lang === 'fr'
        ? `Rappels (${pending.length}) :`
        : lang === 'en'
          ? `Reminders (${pending.length}):`
          : lang === 'es'
            ? `Recordatorios (${pending.length}):`
            : lang === 'ar'
              ? `التذكيرات (${pending.length}):`
              : `التذكيرات (${pending.length}):`;
    return [header, ...pending.slice(0, 6).map((r) => `• ${r.date} — ${r.text}`)].join('\n');
  }

  // 0e) Quick count questions ("شحال من ورشة عندي؟", "combien d'ouvriers ?")
  const askCount = /(شحال\s+من|كم\s+عدد|عدد\s+ال|combien\s+de|combien\s+d|how\s+many|cuántos|cuantos)/i.test(q);
  if (askCount && matchedWorkshops.length === 0 && !matchedWorker) {
    if (/(ورشة|ورش|اوراش|أوراش|chantier|site|workshop|obra)/i.test(q)) {
      if (lang === 'fr') return `Vous avez ${activeWorkshops.length} chantier(s) actif(s).`;
      if (lang === 'en') return `You have ${activeWorkshops.length} active workshop(s).`;
      if (lang === 'es') return `Tienes ${activeWorkshops.length} obra(s) activa(s).`;
      if (lang === 'ar') return `لديك ${activeWorkshops.length} ورشة نشطة.`;
      return `عندك ${activeWorkshops.length} أوراش نشيطة.`;
    }
    if (/(خدام|عامل|عمال|ouvrier|worker|trabajador)/i.test(q)) {
      if (lang === 'fr') return `Vous avez ${activeWorkers.length} ouvrier(s) actif(s).`;
      if (lang === 'en') return `You have ${activeWorkers.length} active worker(s).`;
      if (lang === 'es') return `Tienes ${activeWorkers.length} trabajador(es) activo(s).`;
      if (lang === 'ar') return `لديك ${activeWorkers.length} عامل نشط.`;
      return `عندك ${activeWorkers.length} خدامة نشيطين.`;
    }
  }

  // 1) Specific workshop (or group of matching apartments/workshops) — FULL structured report
  if (
    matchedWorkshops.length > 0 &&
    !STOCK_RE.test(q) &&
    !WORKER_RE.test(q) &&
    !DROGUERIE_RE.test(q)
  ) {
    const totalAgreed = matchedWorkshops.reduce((s, w) => s + w.agreedPrice, 0);
    const totalPaid = matchedWorkshops.reduce((s, w) => s + w.paidAmount, 0);
    const stats = matchedWorkshops.map((w) => getWorkshopProfit(w, data.expenses));
    const totalExpenses = stats.reduce((s, pf) => s + pf.totalExpenses, 0);
    const totalProfit = stats.reduce((s, pf) => s + pf.realProfit, 0);
    const totalRem = stats.reduce((s, pf) => s + Math.max(0, pf.clientRemaining), 0);

    const lines: string[] = [];
    if (lang === 'dar') {
      lines.push(
        matchedWorkshops.length === 1
          ? `تقرير كامل على ${matchedWorkshops[0].title}`
          : `تقرير كامل (${matchedWorkshops.length} أوراش / شقق مطابقة)`
      );
    } else if (lang === 'ar') {
      lines.push(
        matchedWorkshops.length === 1
          ? `تقرير شامل عن ${matchedWorkshops[0].title}`
          : `تقرير شامل (${matchedWorkshops.length} أوراش / شقق مطابقة)`
      );
    } else if (lang === 'fr') {
      lines.push(
        matchedWorkshops.length === 1
          ? `Rapport complet : ${matchedWorkshops[0].title}`
          : `Rapport complet (${matchedWorkshops.length} chantiers correspondants)`
      );
    } else if (lang === 'es') {
      lines.push(
        matchedWorkshops.length === 1
          ? `Informe completo: ${matchedWorkshops[0].title}`
          : `Informe completo (${matchedWorkshops.length} obras)`
      );
    } else if (lang === 'zgh') {
      lines.push(
        matchedWorkshops.length === 1
          ? `Asfukel: ${matchedWorkshops[0].title}`
          : `Asfukel (${matchedWorkshops.length} iɣarman)`
      );
    } else {
      lines.push(
        matchedWorkshops.length === 1
          ? `Full Report: ${matchedWorkshops[0].title}`
          : `Full Report (${matchedWorkshops.length} matching sites)`
      );
    }

    for (const w of matchedWorkshops) {
      lines.push(...formatWorkshopBlock(w, data.expenses, lang, u, true));
    }

    if (lang === 'dar') {
      lines.push(
        `${summaryPrefix(lang)} العدد ${matchedWorkshops.length} | الثمن الكلي ${fmtNum(totalAgreed)} ${u} | المخلص ${fmtNum(totalPaid)} ${u} | المصاريف ${fmtNum(totalExpenses)} ${u} | الربح الحقيقي ${fmtNum(totalProfit)} ${u} | الباقي عند الزبناء ${fmtNum(totalRem)} ${u}.`
      );
    } else if (lang === 'ar') {
      lines.push(
        `${summaryPrefix(lang)} العدد ${matchedWorkshops.length} | الإجمالي ${fmtNum(totalAgreed)} ${u} | المدفوع ${fmtNum(totalPaid)} ${u} | المصاريف ${fmtNum(totalExpenses)} ${u} | الربح الحقيقي ${fmtNum(totalProfit)} ${u} | المتبقي لدى العملاء ${fmtNum(totalRem)} ${u}.`
      );
    } else if (lang === 'fr') {
      lines.push(
        `${summaryPrefix(lang)} ${matchedWorkshops.length} chantier(s) | Total ${fmtNum(totalAgreed)} ${u} | Payé ${fmtNum(totalPaid)} ${u} | Dépenses ${fmtNum(totalExpenses)} ${u} | Bénéfice réel ${fmtNum(totalProfit)} ${u} | Reste clients ${fmtNum(totalRem)} ${u}.`
      );
    } else if (lang === 'es') {
      lines.push(
        `${summaryPrefix(lang)} ${matchedWorkshops.length} obra(s) | Total ${fmtNum(totalAgreed)} ${u} | Pagado ${fmtNum(totalPaid)} ${u} | Gastos ${fmtNum(totalExpenses)} ${u} | Beneficio real ${fmtNum(totalProfit)} ${u} | Pendiente ${fmtNum(totalRem)} ${u}.`
      );
    } else {
      lines.push(
        `${summaryPrefix(lang)} ${matchedWorkshops.length} site(s) | Agreed ${fmtNum(totalAgreed)} ${u} | Paid ${fmtNum(totalPaid)} ${u} | Expenses ${fmtNum(totalExpenses)} ${u} | Real profit ${fmtNum(totalProfit)} ${u} | Remaining ${fmtNum(totalRem)} ${u}.`
      );
    }

    return lines.join('\n');
  }

  // 2) Specific worker full balance report
  if (matchedWorker && (NUMBER_RE.test(q) || WORKER_RE.test(q)) && matchedWorkshops.length === 0) {
    const st = getWorkerStats(matchedWorker, data.timeEntries, data.advances, nowMs);
    const workerAdvs = data.advances
      .filter((a) => a.personId === matchedWorker.id)
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    const lines: string[] = [];

    if (lang === 'dar') {
      lines.push(`تقرير كامل على الخدام: ${matchedWorker.name}`);
      lines.push(`• الإسم: ${matchedWorker.name}${matchedWorker.phone ? ` (${matchedWorker.phone})` : ''}`);
      lines.push(`• المستحق من الخدمة: ${fmtNum(st.earned)} ${u}`);
      lines.push(`• المجموع اللي خدا (تسبيقات + خلاص): ${fmtNum(st.totalPaid)} ${u}`);
      lines.push(`• الباقي ليه: ${fmtNum(st.remaining)} ${u}`);
      lines.push(`• عدد التسبيقات المسجلة: ${workerAdvs.length}`);
      for (const a of workerAdvs) {
        lines.push(`  • ${a.date} — ${fmtNum(a.amount)} ${u}${a.note ? ` (${a.note})` : ''}`);
      }
      lines.push(`${summaryPrefix(lang)} ${matchedWorker.name} استحق ${fmtNum(st.earned)} ${u}، خدا ${fmtNum(st.totalPaid)} ${u}، وباقي ليه ${fmtNum(st.remaining)} ${u}.`);
    } else if (lang === 'ar') {
      lines.push(`تقرير شامل للعامل: ${matchedWorker.name}`);
      lines.push(`• الاسم: ${matchedWorker.name}${matchedWorker.phone ? ` (${matchedWorker.phone})` : ''}`);
      lines.push(`• المستحق: ${fmtNum(st.earned)} ${u}`);
      lines.push(`• المدفوع الإجمالي: ${fmtNum(st.totalPaid)} ${u}`);
      lines.push(`• المتبقي له: ${fmtNum(st.remaining)} ${u}`);
      lines.push(`• عدد السلف المسجلة: ${workerAdvs.length}`);
      for (const a of workerAdvs) {
        lines.push(`  • ${a.date} — ${fmtNum(a.amount)} ${u}${a.note ? ` (${a.note})` : ''}`);
      }
      lines.push(`${summaryPrefix(lang)} المستحق ${fmtNum(st.earned)} ${u}، المدفوع ${fmtNum(st.totalPaid)} ${u}، المتبقي ${fmtNum(st.remaining)} ${u}.`);
    } else if (lang === 'fr') {
      lines.push(`Rapport complet de l'ouvrier : ${matchedWorker.name}`);
      lines.push(`• Nom : ${matchedWorker.name}${matchedWorker.phone ? ` (${matchedWorker.phone})` : ''}`);
      lines.push(`• Gagné : ${fmtNum(st.earned)} ${u}`);
      lines.push(`• Payé total : ${fmtNum(st.totalPaid)} ${u}`);
      lines.push(`• Reste à payer : ${fmtNum(st.remaining)} ${u}`);
      lines.push(`• Nombre d'avances : ${workerAdvs.length}`);
      for (const a of workerAdvs) {
        lines.push(`  • ${a.date} — ${fmtNum(a.amount)} ${u}${a.note ? ` (${a.note})` : ''}`);
      }
      lines.push(`${summaryPrefix(lang)} Gagné ${fmtNum(st.earned)} ${u}, payé ${fmtNum(st.totalPaid)} ${u}, reste à payer ${fmtNum(st.remaining)} ${u}.`);
    } else {
      lines.push(`Full Worker Report: ${matchedWorker.name}`);
      lines.push(`• Name: ${matchedWorker.name}${matchedWorker.phone ? ` (${matchedWorker.phone})` : ''}`);
      lines.push(`• Earned: ${fmtNum(st.earned)} ${u}`);
      lines.push(`• Total paid: ${fmtNum(st.totalPaid)} ${u}`);
      lines.push(`• Remaining owed: ${fmtNum(st.remaining)} ${u}`);
      lines.push(`• Recorded advances: ${workerAdvs.length}`);
      for (const a of workerAdvs) {
        lines.push(`  • ${a.date} — ${fmtNum(a.amount)} ${u}${a.note ? ` (${a.note})` : ''}`);
      }
      lines.push(`${summaryPrefix(lang)} Earned ${fmtNum(st.earned)} ${u}, paid ${fmtNum(st.totalPaid)} ${u}, remaining ${fmtNum(st.remaining)} ${u}.`);
    }
    return lines.join('\n');
  }

  // If question mentions an unknown workshop/report keyword (like "ورش جابر" not in seedData),
  // let Gemini explain honestly and list ALL active workshops using buildSelectiveContext!
  const domainHits = [
    NUMBER_RE.test(q) && !STOCK_RE.test(q) && !WORKER_RE.test(q) && !DROGUERIE_RE.test(q),
    STOCK_RE.test(q),
    WORKER_RE.test(q),
    DROGUERIE_RE.test(q),
    TIMER_RE.test(q),
  ].filter(Boolean).length;
  if (domainHits > 1) return null;

  // If question asks about a specific named workshop that wasn't found locally, delegate to Gemini
  const hasUnmatchedNameTokens =
    /(ورشة|ورش|تقرير|rapport|report|informe)/i.test(q) &&
    q
      .split(/\s+/)
      .some((tok) => tok.length >= 3 && !QUERY_STOP_WORDS.has(tok) && !/^\d+$/.test(tok));
  if (hasUnmatchedNameTokens && matchedWorkshops.length === 0 && !STOCK_RE.test(q) && !WORKER_RE.test(q) && !DROGUERIE_RE.test(q)) {
    return null;
  }

  // 3) Full stock report
  if (STOCK_RE.test(q)) {
    const lowItems = data.stockItems.filter((s) => s.quantity <= s.minThreshold);
    const askOnlyLow = /(قربات|قرب|تسالي|ناقص|سالات|faible|manque|low|bajo)/i.test(q);
    const list = askOnlyLow ? lowItems : data.stockItems;
    const lines: string[] = [];

    if (lang === 'dar') {
      lines.push(askOnlyLow ? 'تقرير السلعة اللي قربات تسالي' : 'تقرير المخزون الكامل');
      if (list.length === 0) {
        lines.push('• السلعة كاملة مزيانة، ما كاين حتى منتج قرب يسالي.');
      } else {
        for (const s of list) {
          const st = s.quantity <= s.minThreshold ? 'قرب يسالي' : 'متوفر';
          lines.push(`• ${s.name}: الكمية ${s.quantity} ${s.unit} | الحد الأدنى ${s.minThreshold} | الثمن ${fmtNum(s.unitPrice)} ${u} | الحالة: ${st}`);
        }
      }
      lines.push(`${summaryPrefix(lang)} العدد الإجمالي ${data.stockItems.length} منتج، ومنهم ${lowItems.length} قربو يساليو.`);
    } else if (lang === 'ar') {
      lines.push(askOnlyLow ? 'تقرير المواد القريبة من النفاد' : 'تقرير المخزون الكامل');
      if (list.length === 0) {
        lines.push('• المخزون جيد حالياً، لا توجد مواد قاربت على النفاد.');
      } else {
        for (const s of list) {
          const st = s.quantity <= s.minThreshold ? 'قارب على النفاد' : 'متوفر';
          lines.push(`• ${s.name}: الكمية ${s.quantity} ${s.unit} | الحد الأدنى ${s.minThreshold} | السعر ${fmtNum(s.unitPrice)} ${u} | الحالة: ${st}`);
        }
      }
      lines.push(`${summaryPrefix(lang)} إجمالي المنتجات ${data.stockItems.length}، ومنخفضة المخزون ${lowItems.length}.`);
    } else if (lang === 'fr') {
      lines.push(askOnlyLow ? 'Rapport des produits en stock faible' : 'Rapport complet du stock');
      if (list.length === 0) {
        lines.push('• Tout le stock est à niveau, aucun produit faible.');
      } else {
        for (const s of list) {
          const st = s.quantity <= s.minThreshold ? 'Stock faible' : 'Disponible';
          lines.push(`• ${s.name} : Quantité ${s.quantity} ${s.unit} | Seuil ${s.minThreshold} | Prix ${fmtNum(s.unitPrice)} ${u} | Statut : ${st}`);
        }
      }
      lines.push(`${summaryPrefix(lang)} ${data.stockItems.length} article(s) au total, ${lowItems.length} en stock faible.`);
    } else {
      lines.push(askOnlyLow ? 'Low Stock Report' : 'Full Inventory Report');
      if (list.length === 0) {
        lines.push('• All stock levels are healthy; nothing is low.');
      } else {
        for (const s of list) {
          const st = s.quantity <= s.minThreshold ? 'Low' : 'In stock';
          lines.push(`• ${s.name}: Qty ${s.quantity} ${s.unit} | Min ${s.minThreshold} | Price ${fmtNum(s.unitPrice)} ${u} | Status: ${st}`);
        }
      }
      lines.push(`${summaryPrefix(lang)} ${data.stockItems.length} total item(s), ${lowItems.length} low in stock.`);
    }
    return lines.join('\n');
  }

  // 4) Full workers balance report
  if (WORKER_RE.test(q) && (NUMBER_RE.test(q) || /شكون|من|who|qui|quién|تقرير|كامل/i.test(q))) {
    const rows = activeWorkers.map((w) => ({
      w,
      st: getWorkerStats(w, data.timeEntries, data.advances, nowMs),
    }));
    const totalEarned = rows.reduce((s, x) => s + x.st.earned, 0);
    const totalPaid = rows.reduce((s, x) => s + x.st.totalPaid, 0);
    const totalOwed = rows.reduce((s, x) => s + Math.max(0, x.st.remaining), 0);
    const lines: string[] = [];

    if (lang === 'dar') {
      lines.push('تقرير الخدامة والحسابات ديالهم');
      for (const x of rows) {
        const st = x.st.remaining > 0 ? 'باقي ليه الخلاص' : 'خالص';
        lines.push(`• ${x.w.name}: استحق ${fmtNum(x.st.earned)} ${u} | خدا ${fmtNum(x.st.totalPaid)} ${u} | الباقي ${fmtNum(x.st.remaining)} ${u} | الحالة: ${st}`);
      }
      lines.push(`${summaryPrefix(lang)} عدد الخدامة ${rows.length} | مجموع المستحق ${fmtNum(totalEarned)} ${u} | اللي تخلص ${fmtNum(totalPaid)} ${u} | الباقي للخدامة ${fmtNum(totalOwed)} ${u}.`);
    } else if (lang === 'ar') {
      lines.push('تقرير العمال والمستحقات الكامل');
      for (const x of rows) {
        const st = x.st.remaining > 0 ? 'متبقٍ له' : 'مستوفى';
        lines.push(`• ${x.w.name}: المستحق ${fmtNum(x.st.earned)} ${u} | المدفوع ${fmtNum(x.st.totalPaid)} ${u} | المتبقي ${fmtNum(x.st.remaining)} ${u} | الحالة: ${st}`);
      }
      lines.push(`${summaryPrefix(lang)} عدد العمال ${rows.length} | إجمالي المستحق ${fmtNum(totalEarned)} ${u} | المدفوع ${fmtNum(totalPaid)} ${u} | المتبقي ${fmtNum(totalOwed)} ${u}.`);
    } else if (lang === 'fr') {
      lines.push('Rapport complet des ouvriers');
      for (const x of rows) {
        const st = x.st.remaining > 0 ? 'Reste dû' : 'Réglé';
        lines.push(`• ${x.w.name} : Gagné ${fmtNum(x.st.earned)} ${u} | Payé ${fmtNum(x.st.totalPaid)} ${u} | Reste ${fmtNum(x.st.remaining)} ${u} | Statut : ${st}`);
      }
      lines.push(`${summaryPrefix(lang)} ${rows.length} ouvrier(s) | Gagné ${fmtNum(totalEarned)} ${u} | Payé ${fmtNum(totalPaid)} ${u} | Total dû ${fmtNum(totalOwed)} ${u}.`);
    } else {
      lines.push('Full Workers Report');
      for (const x of rows) {
        const st = x.st.remaining > 0 ? 'Owed' : 'Paid';
        lines.push(`• ${x.w.name}: Earned ${fmtNum(x.st.earned)} ${u} | Paid ${fmtNum(x.st.totalPaid)} ${u} | Remaining ${fmtNum(x.st.remaining)} ${u} | Status: ${st}`);
      }
      lines.push(`${summaryPrefix(lang)} ${rows.length} worker(s) | Earned ${fmtNum(totalEarned)} ${u} | Paid ${fmtNum(totalPaid)} ${u} | Total owed ${fmtNum(totalOwed)} ${u}.`);
    }
    return lines.join('\n');
  }

  // 5) Full droguerie / supplier debts report
  if (DROGUERIE_RE.test(q)) {
    const rows = data.drogueries.map((d) => ({
      d,
      bal: getDroguerieBalance(d, data.stockPurchases, data.drogueriePayments),
    }));
    const totalDebt = rows.reduce((s, x) => s + Math.max(0, x.bal.balance), 0);
    const lines: string[] = [];

    if (lang === 'dar') {
      lines.push('تقرير حسابات الدروكريات والكريدي');
      for (const x of rows) {
        const st = x.bal.balance > 0 ? 'عليك كريدي' : 'خالص';
        lines.push(`• ${x.d.name}: شريتي ${fmtNum(x.bal.totalPurchased)} ${u} | خلصتي ${fmtNum(x.bal.totalPaid)} ${u} | الباقي ${fmtNum(x.bal.balance)} ${u} | الحالة: ${st}`);
      }
      lines.push(`${summaryPrefix(lang)} عدد الدروكريات ${rows.length} | مجموع الكريدي اللي عليك ${fmtNum(totalDebt)} ${u}.`);
    } else if (lang === 'ar') {
      lines.push('تقرير حسابات الموردين والديون');
      for (const x of rows) {
        const st = x.bal.balance > 0 ? 'مدين' : 'خالص';
        lines.push(`• ${x.d.name}: المشتريات ${fmtNum(x.bal.totalPurchased)} ${u} | المدفوع ${fmtNum(x.bal.totalPaid)} ${u} | المتبقي ${fmtNum(x.bal.balance)} ${u} | الحالة: ${st}`);
      }
      lines.push(`${summaryPrefix(lang)} عدد الموردين ${rows.length} | إجمالي الديون ${fmtNum(totalDebt)} ${u}.`);
    } else if (lang === 'fr') {
      lines.push('Rapport complet des fournisseurs');
      for (const x of rows) {
        const st = x.bal.balance > 0 ? 'Dette en cours' : 'Réglé';
        lines.push(`• ${x.d.name} : Achats ${fmtNum(x.bal.totalPurchased)} ${u} | Payé ${fmtNum(x.bal.totalPaid)} ${u} | Solde ${fmtNum(x.bal.balance)} ${u} | Statut : ${st}`);
      }
      lines.push(`${summaryPrefix(lang)} ${rows.length} fournisseur(s) | Total dettes ${fmtNum(totalDebt)} ${u}.`);
    } else {
      lines.push('Full Suppliers Report');
      for (const x of rows) {
        const st = x.bal.balance > 0 ? 'Balance owed' : 'Settled';
        lines.push(`• ${x.d.name}: Bought ${fmtNum(x.bal.totalPurchased)} ${u} | Paid ${fmtNum(x.bal.totalPaid)} ${u} | Balance ${fmtNum(x.bal.balance)} ${u} | Status: ${st}`);
      }
      lines.push(`${summaryPrefix(lang)} ${rows.length} supplier(s) | Total debt ${fmtNum(totalDebt)} ${u}.`);
    }
    return lines.join('\n');
  }

  // 6) Active timers report
  if (TIMER_RE.test(q)) {
    const running = data.timeEntries.filter((te) => te.status !== 'stopped');
    const lines: string[] = [];
    if (lang === 'dar') {
      lines.push('حالة المؤقتات (الكرونو) الحالية');
      if (running.length === 0) {
        lines.push('• ما كاين حتى كرونو خدام دابا.');
      } else {
        for (const r of running) {
          lines.push(`• ${r.personName} — الورشة: ${wsTitleById.get(r.workshopId) || '-'} | الحالة: ${r.status === 'running' ? 'خدام' : 'متوقف مؤقتاً'}`);
        }
      }
      lines.push(`${summaryPrefix(lang)} عدد المؤقتات النشيطة: ${running.length}.`);
    } else if (lang === 'fr') {
      lines.push('État des chronos actifs');
      if (running.length === 0) {
        lines.push('• Aucun chrono actif en ce moment.');
      } else {
        for (const r of running) {
          lines.push(`• ${r.personName} — Chantier : ${wsTitleById.get(r.workshopId) || '-'} | Statut : ${r.status === 'running' ? 'En cours' : 'En pause'}`);
        }
      }
      lines.push(`${summaryPrefix(lang)} ${running.length} chrono(s) actif(s).`);
    } else {
      lines.push('Active Timers Status');
      if (running.length === 0) {
        lines.push('• No timers are currently running.');
      } else {
        for (const r of running) {
          lines.push(`• ${r.personName} — Site: ${wsTitleById.get(r.workshopId) || '-'} | Status: ${r.status}`);
        }
      }
      lines.push(`${summaryPrefix(lang)} ${running.length} active timer(s).`);
    }
    return lines.join('\n');
  }

  // 7) Complete Profit / Expenses / Income / Clients Remaining / Best Workshop report
  const askProfit =
    /(ربح|ربحت|ارباح|أرباح|صافي|gagné|gagne|gagnée|gagnee|gagner|bénéfice|benefice|profit|earned|earn|made|gané|ganado|beneficio|rbiḥeɣ)/i.test(
      q
    );
  const askExpenses =
    /(مصاريف|مصروف|صرفت|مصرف|dépense|depense|dépensé|expense|expenses|spent|spend|gasto|gastos|amesruf|imesrufen)/i.test(
      q
    );
  const askIncome =
    /(مدخول|دخلت|دخل|خلصوني|مخلص|revenu|revenus|chiffre|income|revenue|paid\s+in)/i.test(q);
  const askClientRem =
    /(باقي\s+عند\s+الزبناء|باقي\s+عند\s+الزبون|الباقي\s+عند\s+الزبناء|شحال\s+باقي\s+عند|reste\s+client|clients?\s+owe|client\s+remaining|pendiente\s+cliente)/i.test(
      q
    );
  const askBest =
    /(أحسن\s+ورشة|أفضل\s+ورشة|أكثر\s+ورشة|meilleur\s+chantier|best\s+site|best\s+workshop|mejor\s+obra)/i.test(
      q
    );

  if (askProfit || askExpenses || askIncome || askClientRem || askBest) {
    const isFullReport =
      /(تقرير|كامل|مفصل|شامل|كاع|جميع|تفاصيل|لائحة|قائمة|كل\s+ورشة|كل\s+مصروف|rapport|complet|détails|details|detail|liste|full\s+report|breakdown|informe|completo|detalles)/i.test(
        q
      );

    const monthIncome = activeWorkshops.reduce((s, w) => s + w.paidAmount, 0);
    const monthExpenses = activeExpenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = monthIncome - monthExpenses;
    const totalAgreed = activeWorkshops.reduce((s, w) => s + w.agreedPrice, 0);
    const clientsOwe = activeWorkshops.reduce(
      (s, w) => s + Math.max(0, w.agreedPrice - w.paidAmount),
      0
    );
    const totalExpectedProfit = activeWorkshops.reduce(
      (s, w) => s + getWorkshopProfit(w, activeExpenses).realProfit,
      0
    );

    const ranked = activeWorkshops
      .map((w) => ({ w, pf: getWorkshopProfit(w, activeExpenses) }))
      .sort((a, b) => b.pf.realProfit - a.pf.realProfit);
    const best = ranked[0];

    const lines: string[] = [];

    // Focused exact-scope answers (no unrequested dumps) when user didn't ask for a full report
    if (!isFullReport) {
      // A) Pure expenses question
      if (askExpenses && !askProfit && !askIncome && !askClientRem && !askBest) {
        const byCat = new Map<string, number>();
        for (const e of activeExpenses) {
          byCat.set(e.category, (byCat.get(e.category) || 0) + e.amount);
        }
        const topCats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);

        if (lang === 'dar') {
          lines.push('مجموع المصاريف');
          lines.push(`• مجموع المصاريف: ${fmtNum(monthExpenses)} ${u}`);
          lines.push(`• عدد العمليات: ${activeExpenses.length}`);
          for (const [cat, amt] of topCats) {
            lines.push(`• ${cat}: ${fmtNum(amt)} ${u}`);
          }
        } else if (lang === 'ar') {
          lines.push('إجمالي المصاريف');
          lines.push(`• إجمالي المصاريف: ${fmtNum(monthExpenses)} ${u}`);
          lines.push(`• عدد العمليات: ${activeExpenses.length}`);
          for (const [cat, amt] of topCats) {
            lines.push(`• ${cat}: ${fmtNum(amt)} ${u}`);
          }
        } else if (lang === 'fr') {
          lines.push('Total des dépenses');
          lines.push(`• Total des dépenses : ${fmtNum(monthExpenses)} ${u}`);
          lines.push(`• Nombre d'opérations : ${activeExpenses.length}`);
          for (const [cat, amt] of topCats) {
            lines.push(`• ${cat} : ${fmtNum(amt)} ${u}`);
          }
        } else if (lang === 'es') {
          lines.push('Total de gastos');
          lines.push(`• Total de gastos: ${fmtNum(monthExpenses)} ${u}`);
          lines.push(`• Operaciones: ${activeExpenses.length}`);
          for (const [cat, amt] of topCats) {
            lines.push(`• ${cat}: ${fmtNum(amt)} ${u}`);
          }
        } else {
          lines.push('Total Expenses');
          lines.push(`• Total expenses: ${fmtNum(monthExpenses)} ${u}`);
          lines.push(`• Transactions: ${activeExpenses.length}`);
          for (const [cat, amt] of topCats) {
            lines.push(`• ${cat}: ${fmtNum(amt)} ${u}`);
          }
        }
        return lines.join('\n');
      }

      // B) Pure income question
      if (askIncome && !askProfit && !askExpenses && !askClientRem && !askBest) {
        if (lang === 'dar') {
          lines.push('المدخول المخلص');
          lines.push(`• المدخول المخلص: ${fmtNum(monthIncome)} ${u}`);
          lines.push(`• عدد الأوراش النشيطة: ${activeWorkshops.length}`);
        } else if (lang === 'ar') {
          lines.push('الدخل المحصل');
          lines.push(`• الدخل المحصل: ${fmtNum(monthIncome)} ${u}`);
          lines.push(`• عدد الأوراش النشطة: ${activeWorkshops.length}`);
        } else if (lang === 'fr') {
          lines.push('Revenus encaissés');
          lines.push(`• Revenus encaissés : ${fmtNum(monthIncome)} ${u}`);
          lines.push(`• Chantiers actifs : ${activeWorkshops.length}`);
        } else if (lang === 'es') {
          lines.push('Ingresos cobrados');
          lines.push(`• Ingresos cobrados: ${fmtNum(monthIncome)} ${u}`);
          lines.push(`• Obras activas: ${activeWorkshops.length}`);
        } else {
          lines.push('Collected Income');
          lines.push(`• Collected income: ${fmtNum(monthIncome)} ${u}`);
          lines.push(`• Active sites: ${activeWorkshops.length}`);
        }
        return lines.join('\n');
      }

      // C) Pure clients-remaining question
      if (askClientRem && !askProfit && !askExpenses && !askIncome && !askBest) {
        const owing = ranked.filter((r) => r.pf.clientRemaining > 0);
        if (lang === 'dar') {
          lines.push('الباقي عند الزبناء');
          lines.push(`• المجموع الباقي: ${fmtNum(clientsOwe)} ${u}`);
          for (const r of owing) {
            lines.push(`• ${r.w.title}: ${fmtNum(r.pf.clientRemaining)} ${u}`);
          }
          if (owing.length === 0) lines.push('• ما باقي والو عند الزبناء.');
        } else if (lang === 'ar') {
          lines.push('المتبقي لدى العملاء');
          lines.push(`• الإجمالي المتبقي: ${fmtNum(clientsOwe)} ${u}`);
          for (const r of owing) {
            lines.push(`• ${r.w.title}: ${fmtNum(r.pf.clientRemaining)} ${u}`);
          }
          if (owing.length === 0) lines.push('• لا توجد مبالغ متبقية لدى العملاء.');
        } else if (lang === 'fr') {
          lines.push('Reste chez les clients');
          lines.push(`• Total restant : ${fmtNum(clientsOwe)} ${u}`);
          for (const r of owing) {
            lines.push(`• ${r.w.title} : ${fmtNum(r.pf.clientRemaining)} ${u}`);
          }
          if (owing.length === 0) lines.push('• Aucun solde restant chez les clients.');
        } else if (lang === 'es') {
          lines.push('Pendiente de clientes');
          lines.push(`• Total pendiente: ${fmtNum(clientsOwe)} ${u}`);
          for (const r of owing) {
            lines.push(`• ${r.w.title}: ${fmtNum(r.pf.clientRemaining)} ${u}`);
          }
          if (owing.length === 0) lines.push('• No hay saldos pendientes.');
        } else {
          lines.push('Owed by Clients');
          lines.push(`• Total owed: ${fmtNum(clientsOwe)} ${u}`);
          for (const r of owing) {
            lines.push(`• ${r.w.title}: ${fmtNum(r.pf.clientRemaining)} ${u}`);
          }
          if (owing.length === 0) lines.push('• No outstanding client balances.');
        }
        return lines.join('\n');
      }

      // D) Pure best-workshop question
      if (askBest && !askProfit && !askExpenses && !askIncome && !askClientRem) {
        if (!best) {
          if (lang === 'dar') return 'ما كاينة حتى ورشة نشيطة دابا.';
          if (lang === 'ar') return 'لا توجد أي ورشة نشطة حالياً.';
          if (lang === 'fr') return 'Aucun chantier actif pour le moment.';
          if (lang === 'es') return 'No hay obras activas por el momento.';
          return 'There are no active workshops right now.';
        }
        if (lang === 'dar') {
          lines.push('أحسن ورشة');
          lines.push(`• الورشة: ${best.w.title} (${statusLabel(best.w.status, lang)})`);
          lines.push(`• الربح المتوقع: ${fmtNum(best.pf.realProfit)} ${u}`);
          lines.push(`• الثمن المتفق عليه: ${fmtNum(best.w.agreedPrice)} ${u}`);
          lines.push(`• المصاريف: ${fmtNum(best.pf.totalExpenses)} ${u}`);
        } else if (lang === 'ar') {
          lines.push('أفضل ورشة');
          lines.push(`• الورشة: ${best.w.title} (${statusLabel(best.w.status, lang)})`);
          lines.push(`• الربح المتوقع: ${fmtNum(best.pf.realProfit)} ${u}`);
          lines.push(`• السعر المتفق عليه: ${fmtNum(best.w.agreedPrice)} ${u}`);
          lines.push(`• المصاريف: ${fmtNum(best.pf.totalExpenses)} ${u}`);
        } else if (lang === 'fr') {
          lines.push('Meilleur chantier');
          lines.push(`• Chantier : ${best.w.title} (${statusLabel(best.w.status, lang)})`);
          lines.push(`• Bénéfice estimé : ${fmtNum(best.pf.realProfit)} ${u}`);
          lines.push(`• Prix convenu : ${fmtNum(best.w.agreedPrice)} ${u}`);
          lines.push(`• Dépenses : ${fmtNum(best.pf.totalExpenses)} ${u}`);
        } else if (lang === 'es') {
          lines.push('Mejor obra');
          lines.push(`• Obra: ${best.w.title} (${statusLabel(best.w.status, lang)})`);
          lines.push(`• Beneficio estimado: ${fmtNum(best.pf.realProfit)} ${u}`);
          lines.push(`• Precio acordado: ${fmtNum(best.w.agreedPrice)} ${u}`);
          lines.push(`• Gastos: ${fmtNum(best.pf.totalExpenses)} ${u}`);
        } else {
          lines.push('Best Workshop');
          lines.push(`• Site: ${best.w.title} (${statusLabel(best.w.status, lang)})`);
          lines.push(`• Estimated profit: ${fmtNum(best.pf.realProfit)} ${u}`);
          lines.push(`• Agreed price: ${fmtNum(best.w.agreedPrice)} ${u}`);
          lines.push(`• Expenses: ${fmtNum(best.pf.totalExpenses)} ${u}`);
        }
        return lines.join('\n');
      }

      // E) Focused profit question (exact match to DashboardView formulas, crisp & organized)
      const mentionsMonth =
        /(هاد\s+الشهر|هذا\s+الشهر|الشهر|ce\s+mois|mois|this\s+month|month|este\s+mes|mes|ayyur)/i.test(q);
      if (lang === 'dar') {
        lines.push(mentionsMonth ? 'الربح الصافي هاد الشهر' : 'الربح الصافي');
        lines.push(`• الربح الصافي: ${fmtNum(netProfit)} ${u}`);
        lines.push(`• المدخول المخلص: ${fmtNum(monthIncome)} ${u}`);
        lines.push(`• مجموع المصاريف: ${fmtNum(monthExpenses)} ${u}`);
        if (askClientRem) lines.push(`• الباقي عند الزبناء: ${fmtNum(clientsOwe)} ${u}`);
        if (askBest && best) lines.push(`• أحسن ورشة: ${best.w.title} (${fmtNum(best.pf.realProfit)} ${u})`);
        lines.push(`• عدد الأوراش النشيطة: ${activeWorkshops.length}`);
      } else if (lang === 'ar') {
        lines.push(mentionsMonth ? 'صافي الربح هذا الشهر' : 'صافي الربح');
        lines.push(`• صافي الربح: ${fmtNum(netProfit)} ${u}`);
        lines.push(`• الدخل المحصل: ${fmtNum(monthIncome)} ${u}`);
        lines.push(`• إجمالي المصاريف: ${fmtNum(monthExpenses)} ${u}`);
        if (askClientRem) lines.push(`• المتبقي لدى العملاء: ${fmtNum(clientsOwe)} ${u}`);
        if (askBest && best) lines.push(`• أفضل ورشة: ${best.w.title} (${fmtNum(best.pf.realProfit)} ${u})`);
        lines.push(`• عدد الأوراش النشطة: ${activeWorkshops.length}`);
      } else if (lang === 'fr') {
        lines.push(mentionsMonth ? 'Bénéfice net ce mois-ci' : 'Bénéfice net');
        lines.push(`• Bénéfice net : ${fmtNum(netProfit)} ${u}`);
        lines.push(`• Revenus encaissés : ${fmtNum(monthIncome)} ${u}`);
        lines.push(`• Total des dépenses : ${fmtNum(monthExpenses)} ${u}`);
        if (askClientRem) lines.push(`• Reste chez les clients : ${fmtNum(clientsOwe)} ${u}`);
        if (askBest && best) lines.push(`• Meilleur chantier : ${best.w.title} (${fmtNum(best.pf.realProfit)} ${u})`);
        lines.push(`• Chantiers actifs : ${activeWorkshops.length}`);
      } else if (lang === 'es') {
        lines.push(mentionsMonth ? 'Beneficio neto este mes' : 'Beneficio neto');
        lines.push(`• Beneficio neto: ${fmtNum(netProfit)} ${u}`);
        lines.push(`• Ingresos cobrados: ${fmtNum(monthIncome)} ${u}`);
        lines.push(`• Total de gastos: ${fmtNum(monthExpenses)} ${u}`);
        if (askClientRem) lines.push(`• Pendiente de clientes: ${fmtNum(clientsOwe)} ${u}`);
        if (askBest && best) lines.push(`• Mejor obra: ${best.w.title} (${fmtNum(best.pf.realProfit)} ${u})`);
        lines.push(`• Obras activas: ${activeWorkshops.length}`);
      } else {
        lines.push(mentionsMonth ? 'Net Profit This Month' : 'Net Profit');
        lines.push(`• Net profit: ${fmtNum(netProfit)} ${u}`);
        lines.push(`• Collected income: ${fmtNum(monthIncome)} ${u}`);
        lines.push(`• Total expenses: ${fmtNum(monthExpenses)} ${u}`);
        if (askClientRem) lines.push(`• Owed by clients: ${fmtNum(clientsOwe)} ${u}`);
        if (askBest && best) lines.push(`• Best workshop: ${best.w.title} (${fmtNum(best.pf.realProfit)} ${u})`);
        lines.push(`• Active sites: ${activeWorkshops.length}`);
      }
      return lines.join('\n');
    }

    // Full expenses report when explicitly requested
    if (askExpenses && !askProfit && !askIncome && !askClientRem && !askBest) {
      const sortedExp = [...activeExpenses].sort((a, b) => (a.date < b.date ? -1 : 1));
      if (lang === 'dar') {
        lines.push('تقرير المصاريف الكامل');
        for (const e of sortedExp) {
          lines.push(`• ${e.date} — ${wsTitleById.get(e.workshopId) || '-'} | ${e.category}: ${fmtNum(e.amount)} ${u}${e.note ? ` (${e.note})` : ''}`);
        }
        lines.push(`${summaryPrefix(lang)} عدد المصاريف ${sortedExp.length} عملية، والمجموع الكلي هو ${fmtNum(monthExpenses)} ${u}.`);
      } else if (lang === 'ar') {
        lines.push('تقرير المصاريف الكامل');
        for (const e of sortedExp) {
          lines.push(`• ${e.date} — ${wsTitleById.get(e.workshopId) || '-'} | ${e.category}: ${fmtNum(e.amount)} ${u}${e.note ? ` (${e.note})` : ''}`);
        }
        lines.push(`${summaryPrefix(lang)} إجمالي العمليات ${sortedExp.length} والمبلغ الكلي ${fmtNum(monthExpenses)} ${u}.`);
      } else if (lang === 'fr') {
        lines.push('Rapport complet des dépenses');
        for (const e of sortedExp) {
          lines.push(`• ${e.date} — ${wsTitleById.get(e.workshopId) || '-'} | ${e.category} : ${fmtNum(e.amount)} ${u}${e.note ? ` (${e.note})` : ''}`);
        }
        lines.push(`${summaryPrefix(lang)} ${sortedExp.length} dépense(s) pour un total de ${fmtNum(monthExpenses)} ${u}.`);
      } else if (lang === 'es') {
        lines.push('Informe completo de gastos');
        for (const e of sortedExp) {
          lines.push(`• ${e.date} — ${wsTitleById.get(e.workshopId) || '-'} | ${e.category}: ${fmtNum(e.amount)} ${u}${e.note ? ` (${e.note})` : ''}`);
        }
        lines.push(`${summaryPrefix(lang)} ${sortedExp.length} gasto(s) por un total de ${fmtNum(monthExpenses)} ${u}.`);
      } else {
        lines.push('Full Expenses Report');
        for (const e of sortedExp) {
          lines.push(`• ${e.date} — ${wsTitleById.get(e.workshopId) || '-'} | ${e.category}: ${fmtNum(e.amount)} ${u}${e.note ? ` (${e.note})` : ''}`);
        }
        lines.push(`${summaryPrefix(lang)} ${sortedExp.length} expense(s) totaling ${fmtNum(monthExpenses)} ${u}.`);
      }
      return lines.join('\n');
    }

    // Complete financial & workshops breakdown (when user explicitly asks for full report/details)
    if (lang === 'dar') {
      lines.push(askBest && !askProfit ? 'تقرير أحسن ورشة مقارنة بالأوراش الأخرى' : 'تقرير الأرباح والأوراش الكامل');
      lines.push(`• الربح الصافي (المخلص ناقص المصاريف): ${fmtNum(netProfit)} ${u}`);
      lines.push(`• المدخول المخلص: ${fmtNum(monthIncome)} ${u}`);
      lines.push(`• مجموع المصاريف (${activeExpenses.length} عملية): ${fmtNum(monthExpenses)} ${u}`);
      lines.push(`• الباقي عند الزبناء: ${fmtNum(clientsOwe)} ${u}`);
      lines.push(`• مجموع الأثمنة المتفق عليها (${activeWorkshops.length} أوراش): ${fmtNum(totalAgreed)} ${u}`);
      lines.push(`• تفاصيل كل ورشة:`);
      for (const r of ranked) {
        lines.push(`  • ${r.w.title} (${statusLabel(r.w.status, lang)}) — من ${r.w.startDate} حتى ${r.w.endDate} | الثمن ${fmtNum(r.w.agreedPrice)} ${u} | المخلص ${fmtNum(r.w.paidAmount)} ${u} | المصاريف ${fmtNum(r.pf.totalExpenses)} ${u} | الربح ${fmtNum(r.pf.realProfit)} ${u} | الباقي ${fmtNum(Math.max(0, r.pf.clientRemaining))} ${u}`);
      }
      lines.push(
        `${summaryPrefix(lang)} الربح الصافي دابا هو ${fmtNum(netProfit)} ${u}${best ? `، وأحسن ورشة هي ${best.w.title} بربح ${fmtNum(best.pf.realProfit)} ${u}` : ''}، والربح الكامل المتوقع إلى تخلص كاع الباقي هو ${fmtNum(totalExpectedProfit)} ${u}.`
      );
    } else if (lang === 'ar') {
      lines.push(askBest && !askProfit ? 'تقرير أفضل ورشة ومقارنة الأوراش' : 'تقرير الأرباح والأوراش الشامل');
      lines.push(`• صافي الربح (المحصل ناقص المصاريف): ${fmtNum(netProfit)} ${u}`);
      lines.push(`• الدخل المحصل: ${fmtNum(monthIncome)} ${u}`);
      lines.push(`• إجمالي المصاريف (${activeExpenses.length} عملية): ${fmtNum(monthExpenses)} ${u}`);
      lines.push(`• المتبقي لدى العملاء: ${fmtNum(clientsOwe)} ${u}`);
      lines.push(`• إجمالي الأسعار المتفق عليها (${activeWorkshops.length} أوراش): ${fmtNum(totalAgreed)} ${u}`);
      lines.push(`• تفاصيل كل ورشة:`);
      for (const r of ranked) {
        lines.push(`  • ${r.w.title} (${statusLabel(r.w.status, lang)}) — من ${r.w.startDate} إلى ${r.w.endDate} | السعر ${fmtNum(r.w.agreedPrice)} ${u} | المدفوع ${fmtNum(r.w.paidAmount)} ${u} | المصاريف ${fmtNum(r.pf.totalExpenses)} ${u} | الربح ${fmtNum(r.pf.realProfit)} ${u} | المتبقي ${fmtNum(Math.max(0, r.pf.clientRemaining))} ${u}`);
      }
      lines.push(
        `${summaryPrefix(lang)} صافي الربح الحالي ${fmtNum(netProfit)} ${u}${best ? ` وأفضل ورشة هي ${best.w.title} بربح ${fmtNum(best.pf.realProfit)} ${u}` : ''}، والربح المتوقع بعد التحصيل الكامل ${fmtNum(totalExpectedProfit)} ${u}.`
      );
    } else if (lang === 'fr') {
      lines.push(askBest && !askProfit ? 'Classement et meilleur chantier' : 'Rapport complet des bénéfices et chantiers');
      lines.push(`• Bénéfice net (encaissé − dépenses) : ${fmtNum(netProfit)} ${u}`);
      lines.push(`• Revenus encaissés : ${fmtNum(monthIncome)} ${u}`);
      lines.push(`• Total des dépenses (${activeExpenses.length}) : ${fmtNum(monthExpenses)} ${u}`);
      lines.push(`• Reste chez les clients : ${fmtNum(clientsOwe)} ${u}`);
      lines.push(`• Total des devis (${activeWorkshops.length} chantiers) : ${fmtNum(totalAgreed)} ${u}`);
      lines.push(`• Détail par chantier :`);
      for (const r of ranked) {
        lines.push(`  • ${r.w.title} (${statusLabel(r.w.status, lang)}) — du ${r.w.startDate} au ${r.w.endDate} | Prix ${fmtNum(r.w.agreedPrice)} ${u} | Payé ${fmtNum(r.w.paidAmount)} ${u} | Dépenses ${fmtNum(r.pf.totalExpenses)} ${u} | Bénéfice ${fmtNum(r.pf.realProfit)} ${u} | Reste ${fmtNum(Math.max(0, r.pf.clientRemaining))} ${u}`);
      }
      lines.push(
        `${summaryPrefix(lang)} Bénéfice net actuel : ${fmtNum(netProfit)} ${u}${best ? `. Meilleur chantier : ${best.w.title} (${fmtNum(best.pf.realProfit)} ${u})` : ''}. Bénéfice total attendu après encaissement : ${fmtNum(totalExpectedProfit)} ${u}.`
      );
    } else if (lang === 'es') {
      lines.push('Informe completo de beneficios y obras');
      lines.push(`• Beneficio neto (cobrado − gastos): ${fmtNum(netProfit)} ${u}`);
      lines.push(`• Ingresos cobrados: ${fmtNum(monthIncome)} ${u}`);
      lines.push(`• Total gastos (${activeExpenses.length}): ${fmtNum(monthExpenses)} ${u}`);
      lines.push(`• Pendiente de clientes: ${fmtNum(clientsOwe)} ${u}`);
      lines.push(`• Detalle por obra:`);
      for (const r of ranked) {
        lines.push(`  • ${r.w.title} (${statusLabel(r.w.status, lang)}) — ${r.w.startDate} a ${r.w.endDate} | Precio ${fmtNum(r.w.agreedPrice)} ${u} | Pagado ${fmtNum(r.w.paidAmount)} ${u} | Gastos ${fmtNum(r.pf.totalExpenses)} ${u} | Beneficio ${fmtNum(r.pf.realProfit)} ${u}`);
      }
      lines.push(`${summaryPrefix(lang)} Beneficio neto actual: ${fmtNum(netProfit)} ${u}. Beneficio total esperado: ${fmtNum(totalExpectedProfit)} ${u}.`);
    } else {
      lines.push('Full Profit & Workshops Report');
      lines.push(`• Net profit (collected − expenses): ${fmtNum(netProfit)} ${u}`);
      lines.push(`• Collected income: ${fmtNum(monthIncome)} ${u}`);
      lines.push(`• Total expenses (${activeExpenses.length}): ${fmtNum(monthExpenses)} ${u}`);
      lines.push(`• Owed by clients: ${fmtNum(clientsOwe)} ${u}`);
      lines.push(`• Total agreed price (${activeWorkshops.length} sites): ${fmtNum(totalAgreed)} ${u}`);
      lines.push(`• Site breakdown:`);
      for (const r of ranked) {
        lines.push(`  • ${r.w.title} (${statusLabel(r.w.status, lang)}) — ${r.w.startDate} to ${r.w.endDate} | Price ${fmtNum(r.w.agreedPrice)} ${u} | Paid ${fmtNum(r.w.paidAmount)} ${u} | Expenses ${fmtNum(r.pf.totalExpenses)} ${u} | Profit ${fmtNum(r.pf.realProfit)} ${u} | Remaining ${fmtNum(Math.max(0, r.pf.clientRemaining))} ${u}`);
      }
      lines.push(
        `${summaryPrefix(lang)} Current net profit is ${fmtNum(netProfit)} ${u}${best ? `, best site is ${best.w.title} (${fmtNum(best.pf.realProfit)} ${u})` : ''}, and total expected profit once all balances are paid is ${fmtNum(totalExpectedProfit)} ${u}.`
      );
    }

    return lines.join('\n');
  }

  return null;
}

/**
 * Builds a complete, untruncated JSON context containing all relevant app data needed for the question.
 */
export function buildSelectiveContext(
  rawQuestion: string,
  data: AppData,
  currency: CurrencyCode,
  nowMs: number
): Record<string, unknown> {
  const q = normalize(rawQuestion);
  const activeWorkshops = data.workshops.filter((w) => !w.archived && w.status !== 'cancelled');
  const activeWsIds = new Set(activeWorkshops.map((w) => w.id));
  const activeExpenses = data.expenses.filter((e) => activeWsIds.has(e.workshopId));
  const activeWorkers = data.workers.filter((w) => !w.archived);

  const wsTitleById = new Map<string, string>();
  data.workshops.forEach((w) => wsTitleById.set(w.id, w.title));

  const ctx: Record<string, unknown> = {
    company: data.settings.companyName,
    currency,
    today: todayISO(),
  };

  const matchedWorkshops = findMatchingWorkshops(rawQuestion, activeWorkshops);

  const needsWorkshops =
    WORKSHOP_RE.test(q) ||
    NUMBER_RE.test(q) ||
    ACTION_RE.test(q) ||
    matchedWorkshops.length > 0;
  const needsExpenses = /(مصاريف|مصروف|صرفت|ماكلة|بنزين|كراء|تقرير|dépense|expense|report|rapport|gasto|amesruf)/i.test(q);
  const needsWorkers = WORKER_RE.test(q) || TIMER_RE.test(q) || /(سلف|avance|advance)/i.test(q);
  const needsStock = STOCK_RE.test(q) || /(شري|شراء|buy|achète|compra)/i.test(q);
  const needsDrogueries = DROGUERIE_RE.test(q);
  const needsReminders = REMINDER_RE.test(q);

  // Pure trade/general advice question: send minimal metadata only
  if (!needsWorkshops && !needsExpenses && !needsWorkers && !needsStock && !needsDrogueries && !needsReminders) {
    return ctx;
  }

  if (ACTION_RE.test(q)) {
    ctx.workshopIndex = activeWorkshops.map((w) => ({ id: w.id, title: w.title }));
  }

  const mapFullWorkshop = (w: AppData['workshops'][number]) => {
    const pf = getWorkshopProfit(w, activeExpenses);
    const doneTasks = w.checklist.filter((c) => c.done).length;
    return {
      id: w.id,
      title: w.title,
      client: w.clientName,
      phone: w.clientPhone,
      address: w.clientAddress,
      serviceType: w.serviceType,
      status: w.status,
      startDate: w.startDate,
      endDate: w.endDate,
      price: w.agreedPrice,
      paid: w.paidAmount,
      expenses: pf.totalExpenses,
      profit: pf.realProfit,
      remaining: Math.max(0, pf.clientRemaining),
      rooms: w.conditions.rooms,
      checklistDone: doneTasks,
      checklistTotal: w.checklist.length,
    };
  };

  if (matchedWorkshops.length > 0) {
    ctx.matchedCount = matchedWorkshops.length;
    ctx.workshops = matchedWorkshops.map(mapFullWorkshop);
    const ids = new Set(matchedWorkshops.map((w) => w.id));
    ctx.expenses = activeExpenses
      .filter((e) => ids.has(e.workshopId))
      .map((e) => ({
        ws: wsTitleById.get(e.workshopId) || '',
        cat: e.category,
        amount: e.amount,
        date: e.date,
        paidBy: e.paidBy,
        note: e.note,
      }));
  } else if (needsWorkshops) {
    const details = activeWorkshops.map(mapFullWorkshop);
    const monthIncome = activeWorkshops.reduce((s, w) => s + w.paidAmount, 0);
    const monthExpenses = activeExpenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = monthIncome - monthExpenses;
    const clientsOwe = activeWorkshops.reduce(
      (s, w) => s + Math.max(0, w.agreedPrice - w.paidAmount),
      0
    );
    ctx.summary = {
      count: details.length,
      monthIncome,
      monthExpenses,
      netProfit,
      clientsOwe,
      totalPrice: details.reduce((s, w) => s + w.price, 0),
      totalExpenses: monthExpenses,
      totalProfit: details.reduce((s, w) => s + w.profit, 0),
      totalRemaining: clientsOwe,
    };
    ctx.workshops = details;
  }

  if (needsExpenses && matchedWorkshops.length === 0) {
    ctx.expenses = activeExpenses.map((e) => ({
      ws: wsTitleById.get(e.workshopId) || '',
      cat: e.category,
      amount: e.amount,
      date: e.date,
      paidBy: e.paidBy,
      note: e.note,
    }));
  }

  if (needsWorkers) {
    ctx.workers = activeWorkers.map((w) => {
      const st = getWorkerStats(w, data.timeEntries, data.advances, nowMs);
      return {
        id: w.id,
        name: w.name,
        phone: w.phone,
        trade: w.trade,
        payMode: w.payMode,
        earned: st.earned,
        paid: st.totalPaid,
        remaining: st.remaining,
      };
    });
    if (TIMER_RE.test(q) || ACTION_RE.test(q)) {
      ctx.activeTimers = data.timeEntries
        .filter((te) => te.status !== 'stopped')
        .map((te) => ({
          person: te.personName,
          ws: wsTitleById.get(te.workshopId) || '',
          status: te.status,
        }));
    }
    if (/(سلف|avance|advance)/i.test(q)) {
      ctx.advances = data.advances.map((a) => ({
        person: a.personName,
        ws: wsTitleById.get(a.workshopId) || '',
        amount: a.amount,
        date: a.date,
        note: a.note,
      }));
    }
  }

  if (needsStock) {
    ctx.stock = data.stockItems.map((s) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      qty: s.quantity,
      minThreshold: s.minThreshold,
      unit: s.unit,
      unitPrice: s.unitPrice,
      low: s.quantity <= s.minThreshold,
    }));
  }

  if (needsDrogueries) {
    ctx.drogueries = data.drogueries.map((d) => {
      const bal = getDroguerieBalance(d, data.stockPurchases, data.drogueriePayments);
      return {
        id: d.id,
        name: d.name,
        totalBought: bal.totalPurchased,
        totalPaid: bal.totalPaid,
        balanceWeOwe: bal.balance,
      };
    });
  }

  if (needsReminders) {
    ctx.reminders = data.reminders
      .filter((r) => !r.done)
      .map((r) => ({ text: r.text, date: r.date }));
  }

  return ctx;
}
