import { AIProposedAction, AppData, CurrencyCode, LanguageCode } from '../types';
import {
  getDroguerieBalance,
  getWorkerStats,
  getWorkshopProfit,
  todayISO,
} from './calculations';
import { buildFullLocalReply } from './localAssistantEngine';

export interface LocalAnswerResult {
  reply: string;
  proposedAction?: AIProposedAction;
}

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
  'الشهر', 'شهر', 'هاد', 'هادي', 'هادا', 'لائحة', 'قائمة', 'الورشات', 'ورشتي', 'نشيطة', 'النشطة', 'الموجودة',
  'هو', 'هي', 'هم', 'ما', 'وما', 'وشنو', 'أو', 'او', 'اللي', 'ها', 'فيه', 'فيها', 'الأحسن', 'الأفضل', 'أحسن', 'أفضل',
  'تذكير', 'التذكير', 'تذكيرات', 'التذكيرات', 'موعد', 'مواعيد', 'الموعد', 'المواعيد', 'برنامج', 'البرنامج',
  'عمال', 'العمال', 'عامل', 'خدام', 'خدامة', 'الخدامة', 'عدد', 'العدد', 'سلعة', 'السلعة', 'مخزون', 'المخزون',
  'الشانطي', 'شانطي', 'وقع', 'واقع', 'طرا', 'ملاحظة', 'ملاحظات', 'أخبار', 'اخبار', 'الجديد',
  'rapport', 'complet', 'chantier', 'chantiers', 'détails', 'details', 'sur', 'des', 'les', 'une', 'mon', 'mes', 'meilleur', 'meilleure', 'quel', 'quelle', 'combien', 'rappel', 'rappels', 'pour', 'dans', 'avec', 'plus', 'reste',
  'full', 'report', 'about', 'all', 'workshop', 'site', 'expenses', 'profit', 'best', 'what', 'how', 'much', 'many', 'reminder', 'reminders', 'informe', 'obra', 'sobre', 'mejor', 'cuanto', 'cuantos', 'recordatorio',
]);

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
      return 'عليكم السلام ورحمة الله، كيف يمكنني مساعدتك؟';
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
      return 'عليكم السلام ورحمة الله، كيفاش نقدر نعاونك؟';
  }
}

const WAKE_ONLY_RE =
  /^(يا\s+مساعد|يا\s+المساعد|يا\s+مساعدي|أجي\s+لهنا|اجي\s+لهنا|أجي|اجي|مساعد|المساعد|مساعدي|ألو|الو|واش\s+كتسمعني|كتسمعني|سمعتيني|hey\s+assistant|ok\s+assistant|assistant|dis\s+assistant|allo|tu\s+m'?ecoutes|tu\s+m'?écoutes|are\s+you\s+there|oye\s+asistente|asistente)$/i;

const WAKE_PREFIX_RE =
  /^(يا\s+مساعد|يا\s+المساعد|يا\s+مساعدي|أجي\s+لهنا|اجي\s+لهنا|أجي|اجي|مساعدي|المساعد|مساعد|ألو|الو|hey\s+assistant|ok\s+assistant|dis\s+assistant|assistant|allo|oye\s+asistente|asistente)\s+/i;

const SALAM_RE = /(السلام\s+عليكم|سلام\s+عليكم|\bسلام\b|\bsalam\b)/i;
const SALAM_PREFIX_RE =
  /^(السلام\s+عليكم\s+ورحمة\s+الله\s+وبركاته|السلام\s+عليكم\s+ورحمة\s+الله|السلام\s+عليكم|سلام\s+عليكم|السلام|سلام|salam\s+alikoum|salam)\s+/i;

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

  // Multi-part full-question engine: reads the entire question without truncating and answers ALL parts!
  return buildFullLocalReply(strippedRaw, data, lang, currency, nowMs);
}

function buildMissingInfoReply(
  lang: LanguageCode,
  data: AppData,
  currency: CurrencyCode,
  nowMs: number
): string {
  const u = unitWord(currency, lang);
  const activeWorkshops = data.workshops.filter((w) => !w.archived && w.status !== 'cancelled');
  const activeWsIds = new Set(activeWorkshops.map((w) => w.id));
  const activeExpenses = data.expenses.filter((e) => activeWsIds.has(e.workshopId));
  const activeWorkers = data.workers.filter((w) => !w.archived);
  const totalIncome = activeWorkshops.reduce((s, w) => s + w.paidAmount, 0);
  const totalExpenses = activeExpenses.reduce((s, e) => s + e.amount, 0);
  const netProfit = totalIncome - totalExpenses;
  const pendingReminders = data.reminders.filter((r) => !r.done).length;
  const wsNames = activeWorkshops.slice(0, 4).map((w) => w.title).join('، ');
  const workerNames = activeWorkers.slice(0, 4).map((w) => w.name).join('، ');
  // Suppress unused warning while keeping signature consistent
  void nowMs;

  if (lang === 'ar') {
    return [
      'هذه المعلومة غير متوفرة، الموجود في التطبيق هو:',
      `• الأوراش النشطة: ${activeWorkshops.length}${wsNames ? ` (${wsNames})` : ''}`,
      `• العمال: ${activeWorkers.length}${workerNames ? ` (${workerNames})` : ''}`,
      `• المصاريف: ${fmtNum(totalExpenses)} ${u} (${activeExpenses.length} عملية)`,
      `• صافي الربح: ${fmtNum(netProfit)} ${u}`,
      `• المخزون: ${data.stockItems.length} منتج | العملاء: ${data.clients.length} | الموردون: ${data.drogueries.length} | التذكيرات: ${pendingReminders}`,
    ].join('\n');
  }
  if (lang === 'fr') {
    return [
      'Cette information n’est pas disponible. Voici ce qui existe dans l’application :',
      `• Chantiers actifs : ${activeWorkshops.length}${wsNames ? ` (${wsNames})` : ''}`,
      `• Ouvriers : ${activeWorkers.length}${workerNames ? ` (${workerNames})` : ''}`,
      `• Dépenses : ${fmtNum(totalExpenses)} ${u} (${activeExpenses.length} opérations)`,
      `• Bénéfice net : ${fmtNum(netProfit)} ${u}`,
      `• Stock : ${data.stockItems.length} | Clients : ${data.clients.length} | Fournisseurs : ${data.drogueries.length} | Rappels : ${pendingReminders}`,
    ].join('\n');
  }
  if (lang === 'en') {
    return [
      'This information is not available. Here is what is currently in the app:',
      `• Active workshops: ${activeWorkshops.length}${wsNames ? ` (${wsNames})` : ''}`,
      `• Workers: ${activeWorkers.length}${workerNames ? ` (${workerNames})` : ''}`,
      `• Expenses: ${fmtNum(totalExpenses)} ${u} (${activeExpenses.length} entries)`,
      `• Net profit: ${fmtNum(netProfit)} ${u}`,
      `• Stock: ${data.stockItems.length} | Clients: ${data.clients.length} | Suppliers: ${data.drogueries.length} | Reminders: ${pendingReminders}`,
    ].join('\n');
  }
  if (lang === 'es') {
    return [
      'Esta información no está disponible. Lo que sí hay en la aplicación es:',
      `• Obras activas: ${activeWorkshops.length}${wsNames ? ` (${wsNames})` : ''}`,
      `• Trabajadores: ${activeWorkers.length}${workerNames ? ` (${workerNames})` : ''}`,
      `• Gastos: ${fmtNum(totalExpenses)} ${u} (${activeExpenses.length} registros)`,
      `• Beneficio neto: ${fmtNum(netProfit)} ${u}`,
      `• Stock: ${data.stockItems.length} | Clientes: ${data.clients.length} | Proveedores: ${data.drogueries.length} | Recordatorios: ${pendingReminders}`,
    ].join('\n');
  }
  if (lang === 'zgh') {
    return `Talɣut-a ur telli ara. Ayen yellan d: ${activeWorkshops.length} iɣarman, ${activeWorkers.length} ixddamen, imesrufen ${fmtNum(totalExpenses)} ${u}, rbeḥ ${fmtNum(netProfit)} ${u}.`;
  }
  return [
    'هاد المعلومة ما كايناش، اللي كاين هو:',
    `• الأوراش النشيطة: ${activeWorkshops.length}${wsNames ? ` (${wsNames})` : ''}`,
    `• العمال: ${activeWorkers.length}${workerNames ? ` (${workerNames})` : ''}`,
    `• المصاريف: ${fmtNum(totalExpenses)} ${u} (${activeExpenses.length} عملية)`,
    `• الربح الصافي: ${fmtNum(netProfit)} ${u}`,
    `• السلعة: ${data.stockItems.length} منتج | الزبناء: ${data.clients.length} | الدروكريات: ${data.drogueries.length} | التذكيرات: ${pendingReminders}`,
  ].join('\n');
}

function parseLocalAction(
  rawQuestion: string,
  data: AppData,
  lang: LanguageCode,
  currency: CurrencyCode
): LocalAnswerResult | null {
  const q = normalize(rawQuestion);
  const stripped = q.replace(WAKE_PREFIX_RE, '').trim();
  if (!ACTION_RE.test(stripped)) return null;

  const u = unitWord(currency, lang);
  const activeWorkshops = data.workshops.filter((w) => !w.archived && w.status !== 'cancelled');
  const activeWorkers = data.workers.filter((w) => !w.archived);
  const amountMatch = stripped.match(/(\d+(?:[.,]\d+)?)/);
  const amount = amountMatch ? Number(amountMatch[1].replace(',', '.')) : 0;
  const matchedWs = findMatchingWorkshops(rawQuestion, activeWorkshops)[0] || activeWorkshops[0];
  const matchedWorker = activeWorkers.find((w) => {
    const full = normalize(w.name);
    const first = full.split(' ')[0] || '';
    return (full.length >= 3 && stripped.includes(full)) || (first.length >= 4 && stripped.includes(first));
  });

  // Add daily note to workshop
  if (/(ملاحظة|ملاحضة|note|remarque)/i.test(stripped) && /(زيد|أضف|ضيف|سجل|كتب|ajoute|enregistre|add|save|record|añade|agrega)/i.test(stripped)) {
    const colonIdx = rawQuestion.indexOf(':');
    const noteText = (
      colonIdx >= 0
        ? rawQuestion.slice(colonIdx + 1)
        : rawQuestion
            .replace(/^(يا\s+مساعد|أجي|اجي)\s+/i, '')
            .replace(/(زيد|أضف|ضيف|سجل|كتب|ملاحظة|ملاحضة|اليوم|في|ف|فـ|ajoute\s+une?\s+note|add\s+note)/gi, '')
    ).trim();
    if (noteText && matchedWs) {
      const label =
        lang === 'fr'
          ? `Ajouter une note à ${matchedWs.title}`
          : lang === 'en'
            ? `Add note to ${matchedWs.title}`
            : lang === 'es'
              ? `Añadir nota a ${matchedWs.title}`
              : `حفظ ملاحظة فـ ${matchedWs.title}`;
      return {
        reply:
          lang === 'fr'
            ? `Confirmez pour enregistrer cette note dans ${matchedWs.title} :\n"${noteText}"`
            : lang === 'en'
              ? `Confirm saving this note in ${matchedWs.title}:\n"${noteText}"`
              : lang === 'es'
                ? `Confirma guardar esta nota en ${matchedWs.title}:\n"${noteText}"`
                : `أكد باش نسجل هاد الملاحظة فـ "${matchedWs.title}":\n"${noteText}"`,
        proposedAction: {
          type: 'add_workshop_note',
          label,
          payload: {
            workshopId: matchedWs.id,
            note: noteText,
            date: todayISO(),
          },
        },
      };
    }
  }

  // Add reminder
  if (/(تذكير|فكرني|rappel|remind|recordatorio)/i.test(stripped)) {
    const note = rawQuestion
      .replace(/^(يا\s+مساعد|أجي|اجي)\s+/i, '')
      .replace(/(دير|زيد|أضف|سجل|فكرني\s+ب?|فكرني|تذكير|ajoute\s+un?\s+rappel|add\s+reminder)/gi, '')
      .trim();
    if (!note) return null;
    const label =
      lang === 'fr'
        ? `Ajouter un rappel : ${note}`
        : lang === 'en'
          ? `Add reminder: ${note}`
          : lang === 'es'
            ? `Añadir recordatorio: ${note}`
            : lang === 'ar'
              ? `إضافة تذكير: ${note}`
              : `نزيد تذكير: ${note}`;
    return {
      reply:
        lang === 'fr'
          ? 'Confirmez pour ajouter ce rappel :'
          : lang === 'en'
            ? 'Please confirm to add this reminder:'
            : lang === 'es'
              ? 'Confirma para añadir este recordatorio:'
              : lang === 'ar'
                ? 'أكد لإضافة هذا التذكير:'
                : 'أكد باش نزيد هاد التذكير:',
      proposedAction: {
        type: 'add_reminder',
        label,
        payload: { note, date: todayISO() },
      },
    };
  }

  // Stop timer
  if (/(وقف|حبس|سالي|arrête|arrete|stop)/i.test(stripped) && /(كرونو|مؤقت|chrono|timer)/i.test(stripped)) {
    const running =
      (matchedWorker && data.timeEntries.find((te) => te.status !== 'stopped' && te.personId === matchedWorker.id)) ||
      data.timeEntries.find((te) => te.status !== 'stopped');
    if (!running) {
      return {
        reply:
          lang === 'fr'
            ? 'Aucun chrono actif à arrêter.'
            : lang === 'en'
              ? 'There is no running timer to stop.'
              : lang === 'es'
                ? 'No hay cronómetros activos.'
                : lang === 'ar'
                  ? 'لا يوجد مؤقت نشط لإيقافه.'
                  : 'ما كاين حتى كرونو خدام باش نوقفو.',
      };
    }
    return {
      reply:
        lang === 'fr'
          ? `Confirmez pour arrêter le chrono de ${running.personName} :`
          : lang === 'en'
            ? `Confirm to stop ${running.personName}'s timer:`
            : lang === 'ar'
              ? `أكد لإيقاف مؤقت ${running.personName}:`
              : `أكد باش نوقف الكرونو ديال ${running.personName}:`,
      proposedAction: {
        type: 'stop_timer',
        label:
          lang === 'fr'
            ? `Arrêter le chrono : ${running.personName}`
            : lang === 'en'
              ? `Stop timer: ${running.personName}`
              : lang === 'ar'
                ? `إيقاف مؤقت ${running.personName}`
                : `توقيف كرونو ${running.personName}`,
        payload: { personId: running.personId, personName: running.personName },
      },
    };
  }

  // Start timer
  if (/(بدا|شغل|démarre|demarre|start)/i.test(stripped) && /(كرونو|مؤقت|chrono|timer)/i.test(stripped) && matchedWorker && matchedWs) {
    return {
      reply:
        lang === 'fr'
          ? `Confirmez pour démarrer le chrono de ${matchedWorker.name} :`
          : lang === 'en'
            ? `Confirm to start timer for ${matchedWorker.name}:`
            : lang === 'ar'
              ? `أكد لبدء مؤقت ${matchedWorker.name}:`
              : `أكد باش نبدا الكرونو لـ ${matchedWorker.name}:`,
      proposedAction: {
        type: 'start_timer',
        label:
          lang === 'fr'
            ? `Démarrer chrono : ${matchedWorker.name} (${matchedWs.title})`
            : lang === 'en'
              ? `Start timer: ${matchedWorker.name} (${matchedWs.title})`
              : lang === 'ar'
                ? `بدء مؤقت ${matchedWorker.name} (${matchedWs.title})`
                : `بدء كرونو ${matchedWorker.name} (${matchedWs.title})`,
        payload: { personId: matchedWorker.id, personName: matchedWorker.name, workshopId: matchedWs.id },
      },
    };
  }

  // Add advance to worker
  if (amount > 0 && /(سلف|تسبيق|عطيت|عطي|avance|advance)/i.test(stripped) && matchedWorker) {
    return {
      reply:
        lang === 'fr'
          ? `Confirmez cette avance de ${fmtNum(amount)} ${u} pour ${matchedWorker.name} :`
          : lang === 'en'
            ? `Confirm this advance of ${fmtNum(amount)} ${u} for ${matchedWorker.name}:`
            : lang === 'ar'
              ? `أكد تسجيل سلف ${fmtNum(amount)} ${u} للعامل ${matchedWorker.name}:`
              : `أكد باش نسجل سلف ${fmtNum(amount)} ${u} لـ ${matchedWorker.name}:`,
      proposedAction: {
        type: 'add_advance',
        label: `${matchedWorker.name} — ${fmtNum(amount)} ${u}`,
        payload: {
          personType: 'worker',
          personId: matchedWorker.id,
          personName: matchedWorker.name,
          workshopId: matchedWs?.id,
          amount,
          note: rawQuestion.trim().slice(0, 100),
        },
      },
    };
  }

  // Add expense
  if (amount > 0 && /(مصروف|مصاريف|صرفت|dépense|depense|expense|gasto)/i.test(stripped) && matchedWs) {
    const cat =
      data.settings.customExpenseCategories.find((c) => stripped.includes(normalize(c))) ||
      data.settings.customExpenseCategories[0] ||
      'أخرى';
    return {
      reply:
        lang === 'fr'
          ? `Confirmez l'ajout de cette dépense (${fmtNum(amount)} ${u}) :`
          : lang === 'en'
            ? `Confirm adding this expense (${fmtNum(amount)} ${u}):`
            : lang === 'ar'
              ? `أكد إضافة مصروف بمبلغ ${fmtNum(amount)} ${u}:`
              : `أكد باش نزيد مصروف ${fmtNum(amount)} ${u}:`,
      proposedAction: {
        type: 'add_expense',
        label: `${cat} — ${fmtNum(amount)} ${u} (${matchedWs.title})`,
        payload: {
          workshopId: matchedWs.id,
          category: cat,
          amount,
          date: todayISO(),
          note: rawQuestion.trim().slice(0, 100),
        },
      },
    };
  }

  return null;
}

/**
 * 100% offline/local assistant entry point — never calls any external API or internet service.
 * Always returns a direct, polite, same-language answer grounded strictly in local app data.
 */
export function answerLocally(
  rawQuestion: string,
  data: AppData,
  lang: LanguageCode,
  currency: CurrencyCode,
  nowMs: number
): LocalAnswerResult {
  const initialQ = normalize(rawQuestion);
  if (!initialQ) return { reply: notUnderstoodReply(lang) };

  // Wake word & pure greetings take priority
  if (WAKE_ONLY_RE.test(initialQ)) {
    return { reply: wakeReply(lang) };
  }
  const withoutWake = initialQ.replace(WAKE_PREFIX_RE, '').trim();
  const rawWithoutWake = rawQuestion.trim().replace(WAKE_PREFIX_RE, '').trim();
  if (!withoutWake) return { reply: wakeReply(lang) };
  if (GREETING_ONLY_RE.test(withoutWake)) {
    return { reply: greetingReply(lang) };
  }

  // Detect salam greeting prefix when combined with a question (e.g. "السلام عليكم واش ...")
  const hasSalam = SALAM_RE.test(withoutWake) && (lang === 'dar' || lang === 'ar');
  const q = withoutWake.replace(SALAM_PREFIX_RE, '').trim();
  const strippedRaw = rawWithoutWake.replace(SALAM_PREFIX_RE, '').trim();
  const salamPrefix = hasSalam ? 'عليكم السلام ورحمة الله.\n\n' : '';

  if (!q) return { reply: greetingReply(lang) };
  if (isUnintelligibleInput(strippedRaw, q)) {
    return { reply: notUnderstoodReply(lang) };
  }

  // Try structured local action first when user explicitly gives an action command
  const actionResult = parseLocalAction(strippedRaw, data, lang, currency);
  if (actionResult) {
    return {
      reply: `${salamPrefix}${actionResult.reply}`,
      proposedAction: actionResult.proposedAction,
    };
  }

  // Query all local app data across the ENTIRE question (never truncates)
  const localReply = tryInstantLocalAnswer(strippedRaw, data, lang, currency, nowMs);
  if (localReply) {
    return { reply: `${salamPrefix}${localReply}` };
  }

  // Missing info fallback strictly listing what local data IS available
  return { reply: `${salamPrefix}${buildMissingInfoReply(lang, data, currency, nowMs)}` };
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
