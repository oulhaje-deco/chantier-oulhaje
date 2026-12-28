import { LanguageCode } from '../types';

export interface DetectedLanguageInfo {
  primary: LanguageCode;
  secondary?: LanguageCode;
  isMixed: boolean;
  label: string;
}

const LANG_LABEL_DAR: Record<LanguageCode, string> = {
  dar: 'الدارجة',
  fr: 'الفرنسية',
  ar: 'العربية',
  en: 'الإنجليزية',
  zgh: 'الأمازيغية',
  es: 'الإسبانية',
};

const FRENCH_WORDS = new Set([
  'bonjour', 'salut', 'bonsoir', 'merci', 'oui', 'non', 'combien', 'quel', 'quelle', 'quels', 'quelles',
  'est', 'sont', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'dans', 'pour', 'avec', 'sans', 'sur', 'sous',
  'les', 'des', 'une', 'un', 'le', 'la', 'du', 'au', 'aux', 'et', 'ou', 'que', 'qui', 'quoi', 'comment',
  'pourquoi', 'quand', 'chantier', 'chantiers', 'ouvrier', 'ouvriers', 'bénéfice', 'benefice', 'profit',
  'dépense', 'depense', 'dépenses', 'depenses', 'revenu', 'revenus', 'recette', 'reste', 'payé', 'paye',
  'prix', 'client', 'clients', 'fournisseur', 'fournisseurs', 'dette', 'dettes', 'stock', 'matériel',
  'materiel', 'rappel', 'rappels', 'travaille', 'travaillent', 'passé', 'passe', 'caisse', 'note', 'notes',
  'aujourd', 'hui', 'mois', 'meilleur', 'liste', 'ajoute', 'ajouter', 'arrête', 'démarre', 'tout', 'tous',
  'total', 'combien', 'gagne', 'gagné', 'gagnee', 'dépensé', 'depense', 'situation', 'projet', 'projets',
  'aide', 'conseil', 'humidité', 'humidite', 'peinture', 'bois', 'rouille', 'stucco', 'vernis',
]);

const ENGLISH_WORDS = new Set([
  'hello', 'hi', 'hey', 'thanks', 'thank', 'yes', 'no', 'how', 'much', 'many', 'what', 'which', 'who',
  'where', 'when', 'why', 'my', 'your', 'the', 'is', 'are', 'in', 'on', 'for', 'with', 'from', 'and', 'or',
  'workshop', 'workshops', 'site', 'sites', 'worker', 'workers', 'profit', 'profits', 'expense', 'expenses',
  'spent', 'income', 'revenue', 'client', 'clients', 'owed', 'owe', 'remaining', 'paid', 'stock', 'inventory',
  'low', 'note', 'notes', 'today', 'happened', 'working', 'timer', 'timers', 'reminder', 'reminders',
  'cashbox', 'cash', 'debt', 'debts', 'supplier', 'suppliers', 'best', 'total', 'show', 'give', 'tell',
  'list', 'all', 'overview', 'summary', 'project', 'month', 'advice', 'paint', 'humidity', 'rust', 'wood',
  'give', 'me', 'status', 'report', 'balance', 'do', 'does', 'have', 'left', 'materials', 'material', 'happening', 'about',
]);

const SPANISH_WORDS = new Set([
  'hola', 'gracias', 'cuánto', 'cuanto', 'cuántos', 'cuantos', 'qué', 'que', 'cuál', 'cual', 'quién',
  'quien', 'dónde', 'donde', 'obra', 'obras', 'trabajador', 'trabajadores', 'gasto', 'gastos', 'beneficio',
  'cliente', 'clientes', 'nota', 'notas', 'hoy', 'pasó', 'paso', 'material', 'deuda', 'mejor',
]);

const AMAZIGH_LATIN_WORDS = new Set([
  'azul', 'tanmirt', 'tanmmirt', 'manik', 'manzak', 'mchhal', 'mchḥal', 'manchhal', 'awrach', 'ixdamen',
  'ixddamen', 'imhdaren', 'idrimen', 'lflus', 'lmasruf', 'lmasarif', 'rrbh', 'rbaḥ', 'rbah', 'tawuri',
  'mayd', 'is', 'ghas', 'salam', 'amzwaru', 'tigmmi', 'tamazight', 'amazigh', 'achhal', 'mecta', 'dagi',
  'lla', 'ur', 'ar', 'ass', 'assa', 'ixdmn',
]);

const DARIJA_MARKERS = new Set([
  'شحال', 'أشحال', 'اشحال', 'واش', 'شنو', 'أشنو', 'اشنو', 'وشنو', 'وشكون', 'شكون', 'كيفاش', 'علاش', 'فين',
  'دابا', 'دبا', 'بغيت', 'ديال', 'ديالي', 'ديالك', 'ديالنا', 'هاد', 'هادي', 'هادا', 'كاين', 'كاينة', 'بزاف',
  'عندي', 'عندك', 'عندنا', 'تيتسال', 'كيتسال', 'كيتسالو', 'كيتسالوني', 'يتسال', 'ربحت', 'صرفت', 'دخلت',
  'بقات', 'بقا', 'باقي', 'واقع', 'وقع', 'طرا', 'شانطي', 'الشانطي', 'الخدامة', 'خدامة', 'خدام', 'خدامين',
  'الكليان', 'كليان', 'لاكيس', 'الكيس', 'زيد', 'سجل', 'عفاك', 'عافاك', 'خويا', 'بصح', 'مزيان', 'والو',
  'السلعة', 'سلعة', 'الحاج', 'نكمل', 'بغيتي', 'واخا', 'يلاه', 'غدا', 'البارح', 'سير', 'قيد',
]);

const MSA_MARKERS = new Set([
  'كم', 'ماذا', 'ماهي', 'ماهو', 'ما', 'لماذا', 'أين', 'متى', 'هل', 'أريد', 'أرجو', 'فضلك', 'يرجى',
  'إجمالي', 'الأرباح', 'أرباحي', 'الربح', 'المصروفات', 'مصاريفي', 'المصاريف', 'العمال', 'الموظفين',
  'العملاء', 'المتبقي', 'أفضل', 'الورشة', 'الورش', 'المداخيل', 'الإيرادات', 'الدخل', 'المخزون', 'الديون',
  'الموردين', 'التفاصيل', 'ملخص', 'تقرير', 'اليوم', 'الشهر', 'نعم', 'لا', 'شكراً', 'شكرا', 'مرحباً',
  'مرحبا', 'أعطني', 'اعطني', 'أخبرني', 'اخبرني', 'كيف', 'لدي', 'عندي', 'الصافي', 'الحالة',
  'هي', 'هو', 'هذا', 'هذه', 'عدد', 'قائمة', 'الخاصة', 'الحالي', 'الحالية', 'نصيحة', 'عامة', 'بيانات',
]);

const AMAZIGH_AR_MARKERS = new Set([
  'أزول', 'ازول', 'تنميرت', 'تنّميرت', 'مانيك', 'منيك', 'مشنحال', 'مانشحال', 'تأمازيغت', 'تمازيغت',
  'امازيغ', 'أمازيغ', 'إخدامن', 'اخدامن', 'إدريمن', 'ادريمن',
]);

export function getBcp47LocaleForLang(code: LanguageCode, sampleText?: string): string {
  switch (code) {
    case 'fr':
      return 'fr-FR';
    case 'en':
      return 'en-US';
    case 'es':
      return 'es-ES';
    case 'ar':
      return 'ar-SA';
    case 'zgh':
      if (sampleText) {
        const tifOrArCount = (sampleText.match(/[\u0600-\u06FF\u2D30-\u2D7F]/g) || []).length;
        const latinCount = (sampleText.match(/[a-zA-ZÀ-ÿ]/g) || []).length;
        if (tifOrArCount > latinCount) return 'ar-MA';
      }
      return 'fr-FR';
    case 'dar':
    default:
      return 'ar-MA';
  }
}

export function detectLanguageDetails(
  text: string,
  fallback: LanguageCode = 'dar'
): DetectedLanguageInfo {
  const clean = text
    .toLowerCase()
    .replace(/[؟?!.,،:;()\[\]"'`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) {
    return { primary: fallback, isMixed: false, label: LANG_LABEL_DAR[fallback] };
  }

  const hasTifinagh = /[\u2D30-\u2D7F]/.test(clean);
  const hasArabic = /[\u0600-\u06FF]/.test(clean);
  const hasLatin = /[a-zàâçéèêëîïôûùüÿñæœ]/i.test(clean);
  const tokens = clean.split(/\s+/);

  const scores: Record<LanguageCode, number> = {
    dar: 0,
    ar: 0,
    fr: 0,
    en: 0,
    es: 0,
    zgh: 0,
  };

  if (hasTifinagh) scores.zgh += 6;

  for (const tok of tokens) {
    if (AMAZIGH_AR_MARKERS.has(tok)) scores.zgh += 4;
    if (AMAZIGH_LATIN_WORDS.has(tok)) scores.zgh += 3;
    if (DARIJA_MARKERS.has(tok)) scores.dar += 2;
    if (MSA_MARKERS.has(tok)) scores.ar += 2;
    if (FRENCH_WORDS.has(tok)) scores.fr += 2;
    if (ENGLISH_WORDS.has(tok)) scores.en += 2;
    if (SPANISH_WORDS.has(tok)) scores.es += 2;
  }

  // Script presence tie-breakers so short natural sentences always stay accurate
  if (hasArabic && scores.dar === 0 && scores.ar === 0 && scores.zgh === 0) {
    if (fallback === 'ar') scores.ar += 1;
    else scores.dar += 1;
  }
  if (hasLatin && !hasArabic && !hasTifinagh && scores.fr === 0 && scores.en === 0 && scores.es === 0 && scores.zgh === 0) {
    if (fallback === 'fr' || fallback === 'en' || fallback === 'es' || fallback === 'zgh') {
      scores[fallback] += 1;
    } else {
      scores.fr += 1;
    }
  }

  const ranked = (Object.entries(scores) as Array<[LanguageCode, number]>)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1]);

  if (ranked.length === 0) {
    return { primary: fallback, isMixed: false, label: LANG_LABEL_DAR[fallback] };
  }

  const SHARED_COGNATES = new Set([
    'total', 'profit', 'stock', 'client', 'clients', 'note', 'notes', 'action', 'site', 'sites', 'caisse',
  ]);

  const [primary, primaryScore] = ranked[0];
  let secondary: LanguageCode | undefined;

  // Detect genuine two-language mixes (ignoring shared FR/EN cognates like "total" / "profit")
  const hasNonCognate = (code: LanguageCode): boolean => {
    for (const tok of tokens) {
      if (SHARED_COGNATES.has(tok)) continue;
      if (code === 'fr' && FRENCH_WORDS.has(tok)) return true;
      if (code === 'en' && ENGLISH_WORDS.has(tok)) return true;
      if (code === 'es' && SPANISH_WORDS.has(tok)) return true;
      if (code === 'zgh' && (AMAZIGH_LATIN_WORDS.has(tok) || AMAZIGH_AR_MARKERS.has(tok))) return true;
      if (code === 'dar' && DARIJA_MARKERS.has(tok)) return true;
      if (code === 'ar' && MSA_MARKERS.has(tok)) return true;
    }
    return false;
  };

  if (ranked.length >= 2) {
    const [cand, candScore] = ranked[1];
    const isArDarPair = (primary === 'dar' && cand === 'ar') || (primary === 'ar' && cand === 'dar');
    if (!isArDarPair && candScore >= 2 && hasNonCognate(cand) && candScore >= Math.min(2, primaryScore)) {
      secondary = cand;
    }
  }

  // Treat combined Arabic + Latin vocabulary (like "شحال bénéfice عندي") as mixed
  if (!secondary && hasArabic && hasLatin) {
    const latinBest = (['fr', 'en', 'zgh', 'es'] as LanguageCode[])
      .map((code) => [code, scores[code]] as const)
      .sort((a, b) => b[1] - a[1])[0];
    if (latinBest[1] >= 2) {
      secondary = latinBest[0];
    }
  }

  const isMixed = Boolean(secondary && secondary !== primary);
  const label = isMixed
    ? `${LANG_LABEL_DAR[primary]} + ${LANG_LABEL_DAR[secondary!]}`
    : LANG_LABEL_DAR[primary];

  return {
    primary,
    secondary: isMixed ? secondary : undefined,
    isMixed,
    label,
  };
}

export interface ReplyLabels {
  opening: string;
  closing: string;
  missingIntro: string;
  emptyDashboardNote: string;
  offerAdd: string;
  generalAdviceNote: string;
  generalAdviceSource: string;
  workshops: string;
  activeWorkshops: string;
  income: string;
  monthIncome: string;
  totalIncome: string;
  expenses: string;
  monthExpenses: string;
  totalExpenses: string;
  profit: string;
  monthProfit: string;
  netProfit: string;
  bestWorkshop: string;
  caisse: string;
  clientsOwe: string;
  workersOwed: string;
  workersCount: string;
  suppliersDebt: string;
  suppliersCount: string;
  stockItems: string;
  lowStock: string;
  projectSummary: string;
  noClientsOwe: string;
  noWorkers: string;
  noRunningWorkers: string;
  noRunningTimers: string;
  noReminders: string;
  noConflicts: string;
  runningWorkers: string;
  runningTimers: string;
  remindersTitle: string;
  conflictsTitle: string;
  clientsTitle: string;
  invoicesTitle: string;
  details: string;
  opsUnit: string;
  paid: string;
  remaining: string;
  earned: string;
  worked: string;
  hours: string;
  days: string;
  location: string;
  notSpecified: string;
  workingNow: string;
  paidOff: string;
  owes: string;
  todayNoInvoice: string;
  todayInvoiceIncome: string;
  boxExpenses: string;
  cashSuppliersOut: string;
  purchased: string;
  ofTotal: string;
  sourcePrefix: string;
  defaultSource: string;
  dashboardTempSource: string;
  dashboardRealSource: string;
  noNoteToday: (date: string) => string;
  noNoteWorkshop: (title: string, date: string) => string;
  workerLabel: string;
  caisseHeader: string;
  expensesHeader: string;
  debtsHeader: string;
  clientsOweHeader: string;
  workersOwedHeader: string;
  workersActiveHeader: (n: number) => string;
  workshopsActiveHeader: (n: number) => string;
  profitMonthHeader: (month: string) => string;
  incomeMonthHeader: (month: string) => string;
  totalAllProfitNote: string;
}

const DICT: Record<LanguageCode, ReplyLabels> = {
  dar: {
    opening: 'وعليكم السلام سيدي الحاج.',
    closing: 'واش بغيتي نكمل ليك؟ ولا نزيد ليك هاد المعلومة في السيت؟',
    missingIntro: 'سيدي الحاج، هادي ما لقيتهاش في الموقع دابا، ولكن ها شنو لقيت:',
    emptyDashboardNote: 'هادو الأرقام اللي باينين في لوحة القيادة دابا:',
    offerAdd: 'واش بغيتي نزيدها ليك دابا؟ قولي ليا الاسم والثمن وانا نقيدهم ليك.',
    generalAdviceNote: 'هادي نصيحة عامة، ماشي من البيانات ديالك.',
    generalAdviceSource: 'نصيحة عامة (ماشي من البيانات)',
    workshops: 'عدد الأوراش',
    activeWorkshops: 'الأوراش النشيطة',
    income: 'المدخول',
    monthIncome: 'مدخول هاد الشهر',
    totalIncome: 'مجموع المدخول',
    expenses: 'المصاريف',
    monthExpenses: 'مصاريف هاد الشهر',
    totalExpenses: 'مجموع المصاريف',
    profit: 'الربح',
    monthProfit: 'الربح (هاد الشهر)',
    netProfit: 'الربح الصافي',
    bestWorkshop: 'أحسن ورشة',
    caisse: 'الكيس',
    clientsOwe: 'الباقي عند الكليان',
    workersOwed: 'كيتسالو الخدامة',
    workersCount: 'عدد الخدامة',
    suppliersDebt: 'الديون (الدروكري)',
    suppliersCount: 'عدد الموردين',
    stockItems: 'منتجات المخزون',
    lowStock: 'قربات تسالي',
    projectSummary: 'ملخص المشروع كامل:',
    noClientsOwe: 'كاع الكليان مخلصين، ما باقي عندهم والو.',
    noWorkers: 'ما مسجل حتى خدام فـ التطبيق دابا.',
    noRunningWorkers: 'ما كاين حتى خدام عندو الكرونو خدام دابا.',
    noRunningTimers: 'ما كاين حتى كرونو خدام دابا.',
    noReminders: 'ما عندك حتى تذكير دابا.',
    noConflicts: 'ما كاين حتى تعارض فـ التقويم',
    runningWorkers: 'الخدامة اللي خدامين دابا',
    runningTimers: 'المؤقتات الخدامة',
    remindersTitle: 'التذكيرات',
    conflictsTitle: 'تعارضات فـ المواعيد',
    clientsTitle: 'الزبناء',
    invoicesTitle: 'الدوفي والفواتير',
    details: 'التفاصيل :',
    opsUnit: 'عملية',
    paid: 'خلصت',
    remaining: 'الباقي',
    earned: 'المستحق',
    worked: 'شحال خدم',
    hours: 'ساعة',
    days: 'يوم',
    location: 'فين خدام',
    notSpecified: 'ما محددش',
    workingNow: 'خدام دابا',
    paidOff: 'خالص ما كيتسال والو',
    owes: 'كيتسال',
    todayNoInvoice: 'ما مسجلاش دفعة فاتورة جديدة بتاريخ اليوم.',
    todayInvoiceIncome: 'دخلت اليوم فـ الفواتير',
    boxExpenses: 'مصاريف من صندوق الورشة',
    cashSuppliersOut: 'خلاص الدروكري / السلعة نقداً',
    purchased: 'شريت',
    ofTotal: 'من',
    sourcePrefix: 'المصدر:',
    defaultSource: 'البيانات المحلية',
    dashboardTempSource: 'لوحة القيادة (مؤقت)',
    dashboardRealSource: 'لوحة القيادة · الضاطا الحقيقية',
    noNoteToday: (d) => `ما كتبتي حتى ملاحظة اليوم ${d} فـ الأوراش ديالك.`,
    noNoteWorkshop: (t, d) => `ما كتبتي حتى ملاحظة اليوم (${d}) فـ «${t}». زيدها فـ قسم الملاحظات ديال الورشة ولا قوليا: «زيد ملاحظة فـ ${t}: ...» باش نسجلها ليك.`,
    workerLabel: 'العامل',
    caisseHeader: 'الرصيد ديال الكيس',
    expensesHeader: 'مجموع المصاريف',
    debtsHeader: 'ديون الدروكريات والموردين',
    clientsOweHeader: 'الباقي عند الكليان',
    workersOwedHeader: 'مجموع اللي كيتسالو الخدامة',
    workersActiveHeader: (n) => `عندك ${n} خدامة نشيطين :`,
    workshopsActiveHeader: (n) => `عندك ${n} أوراش نشيطة :`,
    profitMonthHeader: (m) => `الربح ديال هاد الشهر (${m})`,
    incomeMonthHeader: (m) => `مجموع المداخيل ديال هاد الشهر (${m})`,
    totalAllProfitNote: 'الربح الكلي (جميع الأوراش النشيطة)',
  },
  ar: {
    opening: 'وعليكم السلام ورحمة الله.',
    closing: 'هل تريد أن أكمل لك، أم أضيف هذه المعلومة إلى التطبيق؟',
    missingIntro: 'لم أجد هذه المعلومة في الموقع حالياً، ولكن إليك ما وجدته:',
    emptyDashboardNote: 'هذه هي الأرقام الظاهرة في لوحة القيادة حالياً:',
    offerAdd: 'هل تريد أن أضيفها لك الآن؟ أخبرني بالاسم والسعر وسأسجلهما لك.',
    generalAdviceNote: 'هذه نصيحة عامة، وليست من بياناتك.',
    generalAdviceSource: 'نصيحة عامة (خارج البيانات)',
    workshops: 'عدد الورش',
    activeWorkshops: 'الورش النشطة',
    income: 'الإيرادات',
    monthIncome: 'إيرادات هذا الشهر',
    totalIncome: 'إجمالي الإيرادات',
    expenses: 'المصروفات',
    monthExpenses: 'مصروفات هذا الشهر',
    totalExpenses: 'إجمالي المصروفات',
    profit: 'الربح',
    monthProfit: 'ربح هذا الشهر',
    netProfit: 'صافي الربح',
    bestWorkshop: 'أفضل ورشة',
    caisse: 'الصندوق',
    clientsOwe: 'المتبقي لدى العملاء',
    workersOwed: 'مستحقات العمال',
    workersCount: 'عدد العمال',
    suppliersDebt: 'ديون الموردين',
    suppliersCount: 'عدد الموردين',
    stockItems: 'منتجات المخزون',
    lowStock: 'قريبة من النفاد',
    projectSummary: 'ملخص المشروع الكامل:',
    noClientsOwe: 'جميع العملاء قاموا بالسداد، لا توجد متبقيات.',
    noWorkers: 'لا يوجد عمال مسجلون في التطبيق حالياً.',
    noRunningWorkers: 'لا يوجد عامل يعمل حالياً على المؤقت.',
    noRunningTimers: 'لا يوجد مؤقت قيد التشغيل حالياً.',
    noReminders: 'لا توجد تذكيرات حالياً.',
    noConflicts: 'لا يوجد أي تعارض في التقويم',
    runningWorkers: 'العمال الذين يعملون الآن',
    runningTimers: 'المؤقتات النشطة',
    remindersTitle: 'التذكيرات',
    conflictsTitle: 'تعارضات المواعيد',
    clientsTitle: 'العملاء',
    invoicesTitle: 'الفواتير والعروض',
    details: 'التفاصيل:',
    opsUnit: 'عملية',
    paid: 'المدفوع',
    remaining: 'المتبقي',
    earned: 'المستحق',
    worked: 'ساعات العمل',
    hours: 'ساعة',
    days: 'يوم',
    location: 'الموقع',
    notSpecified: 'غير محدد',
    workingNow: 'يعمل الآن',
    paidOff: 'خالص بدون متبقيات',
    owes: 'له متبقي',
    todayNoInvoice: 'لا توجد دفعة فاتورة مسجلة بتاريخ اليوم.',
    todayInvoiceIncome: 'دخل اليوم من الفواتير',
    boxExpenses: 'مصروفات من صندوق الورشة',
    cashSuppliersOut: 'مدفوعات نقدية للموردين والمواد',
    purchased: 'المشتريات',
    ofTotal: 'من',
    sourcePrefix: 'المصدر:',
    defaultSource: 'البيانات المحلية',
    dashboardTempSource: 'لوحة القيادة (مؤقت)',
    dashboardRealSource: 'لوحة القيادة · البيانات الحقيقية',
    noNoteToday: (d) => `لا توجد ملاحظات مسجلة اليوم (${d}) في ورشك.`,
    noNoteWorkshop: (t, d) => `لا توجد ملاحظة اليوم (${d}) في «${t}». أضفها من قسم ملاحظات الورشة أو اطلب مني تسجيلها.`,
    workerLabel: 'العامل',
    caisseHeader: 'رصيد الصندوق الحالي',
    expensesHeader: 'إجمالي المصروفات',
    debtsHeader: 'ديون الموردين',
    clientsOweHeader: 'المتبقي لدى العملاء',
    workersOwedHeader: 'إجمالي مستحقات العمال',
    workersActiveHeader: (n) => `لديك ${n} عمال نشطين:`,
    workshopsActiveHeader: (n) => `لديك ${n} ورش نشطة:`,
    profitMonthHeader: (m) => `ربح هذا الشهر (${m})`,
    incomeMonthHeader: (m) => `إجمالي إيرادات هذا الشهر (${m})`,
    totalAllProfitNote: 'صافي الربح الإجمالي (جميع الورش النشطة)',
  },
  fr: {
    opening: 'Bonjour, voici les informations exactes depuis vos données :',
    closing: 'Voulez-vous continuer ou ajouter cette information au site ?',
    missingIntro: "Je n'ai pas trouvé ce détail exact dans l'application, mais voici ce que j'ai :",
    emptyDashboardNote: 'Voici les chiffres actuellement affichés dans le tableau de bord :',
    offerAdd: 'Voulez-vous que je l’ajoute maintenant ? Donnez-moi le nom et le prix.',
    generalAdviceNote: "Ceci est un conseil général, pas issu de vos données.",
    generalAdviceSource: 'Conseil général (hors données)',
    workshops: 'Chantiers',
    activeWorkshops: 'Chantiers actifs',
    income: 'Revenus',
    monthIncome: 'Revenus du mois',
    totalIncome: 'Total des revenus',
    expenses: 'Dépenses',
    monthExpenses: 'Dépenses du mois',
    totalExpenses: 'Total des dépenses',
    profit: 'Bénéfice',
    monthProfit: 'Bénéfice du mois',
    netProfit: 'Bénéfice net',
    bestWorkshop: 'Meilleur chantier',
    caisse: 'Caisse',
    clientsOwe: 'Reste clients',
    workersOwed: 'Dû aux ouvriers',
    workersCount: 'Ouvriers',
    suppliersDebt: 'Dettes fournisseurs',
    suppliersCount: 'Fournisseurs',
    stockItems: 'Articles en stock',
    lowStock: 'Stock faible',
    projectSummary: 'Résumé complet du projet :',
    noClientsOwe: 'Tous les clients sont à jour, aucun reste à payer.',
    noWorkers: "Aucun ouvrier n'est enregistré pour le moment.",
    noRunningWorkers: "Aucun ouvrier n'a de chronomètre actif pour le moment.",
    noRunningTimers: "Aucun chronomètre actif pour le moment.",
    noReminders: 'Aucun rappel en attente.',
    noConflicts: 'Aucun conflit dans le calendrier',
    runningWorkers: 'Ouvriers en train de travailler',
    runningTimers: 'Chronomètres actifs',
    remindersTitle: 'Rappels',
    conflictsTitle: 'Conflits de planning',
    clientsTitle: 'Clients',
    invoicesTitle: 'Devis et factures',
    details: 'Détails :',
    opsUnit: 'opération(s)',
    paid: 'Payé',
    remaining: 'Reste',
    earned: 'Gagné',
    worked: 'Travaillé',
    hours: 'h',
    days: 'j',
    location: 'Chantier',
    notSpecified: 'Non précisé',
    workingNow: 'En cours',
    paidOff: 'Soldé',
    owes: 'À payer',
    todayNoInvoice: "Aucun paiement de facture enregistré aujourd'hui.",
    todayInvoiceIncome: "Encaissé aujourd'hui (factures)",
    boxExpenses: 'Dépenses depuis la caisse chantier',
    cashSuppliersOut: 'Paiements cash fournisseurs / stock',
    purchased: 'Achats',
    ofTotal: 'sur',
    sourcePrefix: 'Source :',
    defaultSource: 'Données locales',
    dashboardTempSource: 'Tableau de bord (temporaire)',
    dashboardRealSource: 'Tableau de bord · Données réelles',
    noNoteToday: (d) => `Aucune note enregistrée aujourd'hui (${d}) sur vos chantiers.`,
    noNoteWorkshop: (t, d) => `Aucune note enregistrée aujourd'hui (${d}) sur « ${t} ». Ajoutez-la depuis la fiche du chantier ou demandez-moi de l'enregistrer.`,
    workerLabel: 'Ouvrier',
    caisseHeader: 'Solde actuel de la caisse',
    expensesHeader: 'Total des dépenses',
    debtsHeader: 'Dettes fournisseurs / drogueries',
    clientsOweHeader: 'Reste à encaisser chez les clients',
    workersOwedHeader: 'Total dû aux ouvriers',
    workersActiveHeader: (n) => `Vous avez ${n} ouvrier(s) actif(s) :`,
    workshopsActiveHeader: (n) => `Vous avez ${n} chantier(s) actif(s) :`,
    profitMonthHeader: (m) => `Bénéfice du mois (${m})`,
    incomeMonthHeader: (m) => `Revenus du mois (${m})`,
    totalAllProfitNote: 'Bénéfice total (tous les chantiers actifs)',
  },
  en: {
    opening: 'Hello, here are the exact details from your data:',
    closing: 'Would you like to continue or add this info to the site?',
    missingIntro: "I didn't find that exact detail in the app yet, but here is what I have:",
    emptyDashboardNote: 'Here are the numbers currently shown on the dashboard:',
    offerAdd: 'Would you like me to add it now? Tell me the name and price and I will record it.',
    generalAdviceNote: 'This is general advice, not from your app data.',
    generalAdviceSource: 'General advice (outside app data)',
    workshops: 'Workshops',
    activeWorkshops: 'Active workshops',
    income: 'Income',
    monthIncome: 'Monthly income',
    totalIncome: 'Total income',
    expenses: 'Expenses',
    monthExpenses: 'Monthly expenses',
    totalExpenses: 'Total expenses',
    profit: 'Profit',
    monthProfit: 'Monthly profit',
    netProfit: 'Net profit',
    bestWorkshop: 'Best workshop',
    caisse: 'Cashbox',
    clientsOwe: 'Clients owe',
    workersOwed: 'Owed to workers',
    workersCount: 'Workers',
    suppliersDebt: 'Supplier debts',
    suppliersCount: 'Suppliers',
    stockItems: 'Stock items',
    lowStock: 'Low stock',
    projectSummary: 'Full project summary:',
    noClientsOwe: 'All clients are paid up with nothing remaining.',
    noWorkers: 'No workers are registered yet.',
    noRunningWorkers: 'No workers currently have a running timer.',
    noRunningTimers: 'No active timers right now.',
    noReminders: 'You have no pending reminders.',
    noConflicts: 'No calendar conflicts',
    runningWorkers: 'Workers currently active',
    runningTimers: 'Active timers',
    remindersTitle: 'Reminders',
    conflictsTitle: 'Schedule conflicts',
    clientsTitle: 'Clients',
    invoicesTitle: 'Quotes & invoices',
    details: 'Details:',
    opsUnit: 'record(s)',
    paid: 'Paid',
    remaining: 'Remaining',
    earned: 'Earned',
    worked: 'Worked',
    hours: 'h',
    days: 'd',
    location: 'Site',
    notSpecified: 'Unspecified',
    workingNow: 'Working now',
    paidOff: 'Paid off',
    owes: 'Owed',
    todayNoInvoice: 'No invoice payment is recorded for today.',
    todayInvoiceIncome: "Collected today (invoices)",
    boxExpenses: 'Expenses from workshop box',
    cashSuppliersOut: 'Cash paid to suppliers / stock',
    purchased: 'Purchased',
    ofTotal: 'of',
    sourcePrefix: 'Source:',
    defaultSource: 'Local data',
    dashboardTempSource: 'Dashboard (temporary)',
    dashboardRealSource: 'Dashboard · Live data',
    noNoteToday: (d) => `No daily note recorded today (${d}) on your workshops.`,
    noNoteWorkshop: (t, d) => `No daily note recorded today (${d}) on "${t}". Add it in the workshop notes section or ask me to save it.`,
    workerLabel: 'Worker',
    caisseHeader: 'Current cashbox balance',
    expensesHeader: 'Total expenses',
    debtsHeader: 'Supplier debts',
    clientsOweHeader: 'Remaining from clients',
    workersOwedHeader: 'Total owed to workers',
    workersActiveHeader: (n) => `You have ${n} active worker(s):`,
    workshopsActiveHeader: (n) => `You have ${n} active workshop(s):`,
    profitMonthHeader: (m) => `Profit for this month (${m})`,
    incomeMonthHeader: (m) => `Income for this month (${m})`,
    totalAllProfitNote: 'Total net profit (all active workshops)',
  },
  zgh: {
    opening: 'Azul fellak sidi lhaj, ha d-isefka n twuri nnek:',
    closing: 'Is trit ad nkemmel, neɣ ad nrnu anɣmis-a g usmel?',
    missingIntro: 'Ur ufiɣ anɣmis-a dagi g usmel, maca ha ma yellan ɣuri:',
    emptyDashboardNote: 'Ha d-izwilen yellan g tfelwit n tɣiwant dagi:',
    offerAdd: 'Is trit ad t-nrnu dagi? Ini-yi isem d watig ad ten-aruɣ.',
    generalAdviceNote: 'Taggara d tanṣiḥt tamatut, maci seg isefka nnek.',
    generalAdviceSource: 'Tanṣiḥt tamatut',
    workshops: 'Iɣerman / Awrach',
    activeWorkshops: 'Iɣerman iddernin',
    income: 'Idrimen d-ikecmen',
    monthIncome: 'Idrimen n wayyur-a',
    totalIncome: 'Akk idrimen d-ikecmen',
    expenses: 'Lmasarif',
    monthExpenses: 'Lmasarif n wayyur-a',
    totalExpenses: 'Akk lmasarif',
    profit: 'RRbeḥ',
    monthProfit: 'RRbeḥ n wayyur-a',
    netProfit: 'RRbeḥ amezday',
    bestWorkshop: 'Awrach ifazen',
    caisse: 'Tasenduq',
    clientsOwe: 'Ma yeqqimen ɣur imsagen',
    workersOwed: 'Ma ttwalasen ixdamen',
    workersCount: 'Ixdamen',
    suppliersDebt: 'Amurwas n iseqqamen',
    suppliersCount: 'Iseqqamen',
    stockItems: 'Iferdisen n ustuk',
    lowStock: 'Qrib ad tfuk',
    projectSummary: 'Agzul n usenfar:',
    noClientsOwe: 'Akk imsagen xellsen, ur d-yeqqim walu.',
    noWorkers: 'Ur illi uxdam g usmel dagi.',
    noRunningWorkers: 'Ur illi uxdam ixeddmen dagi.',
    noRunningTimers: 'Ur illi ukrunu ixeddmen dagi.',
    noReminders: 'Ur llin ismektiyen dagi.',
    noConflicts: 'Ur illi umyenkaf g uwitay',
    runningWorkers: 'Ixdamen ixeddmen dagi',
    runningTimers: 'Ikrunuten iddernin',
    remindersTitle: 'Ismektiyen',
    conflictsTitle: 'Imyenkafen',
    clientsTitle: 'Imsagen',
    invoicesTitle: 'Tifatutin',
    details: 'Ifatusen :',
    opsUnit: 'tigawt',
    paid: 'Ittuxelles',
    remaining: 'Yeqqim',
    earned: 'Ittwalas',
    worked: 'Ixeddem',
    hours: 'h',
    days: 'ass',
    location: 'Awrach',
    notSpecified: 'Ur ibayn',
    workingNow: 'Ixeddem dagi',
    paidOff: 'Ixelles',
    owes: 'Ittwalas',
    todayNoInvoice: 'Ur telli tfaṭurt t-ttuxelles ass-a.',
    todayInvoiceIncome: 'Idrimen n ass-a',
    boxExpenses: 'Lmasarif n tsenduq',
    cashSuppliersOut: 'Uxelles n iseqqamen s idrimen',
    purchased: 'Tmesɣit',
    ofTotal: 'seg',
    sourcePrefix: 'Aɣbalu:',
    defaultSource: 'Isefka idiganen',
    dashboardTempSource: 'Tafelwit (akudan)',
    dashboardRealSource: 'Tafelwit · Isefka n tidet',
    noNoteToday: (d) => `Ur telli tezmmamt ass-a (${d}).`,
    noNoteWorkshop: (t, d) => `Ur telli tezmmamt ass-a (${d}) g «${t}».`,
    workerLabel: 'Axdam',
    caisseHeader: 'Atig n tsenduq',
    expensesHeader: 'Akk lmasarif',
    debtsHeader: 'Amurwas n iseqqamen',
    clientsOweHeader: 'Ma yeqqimen ɣur imsagen',
    workersOwedHeader: 'Ma ttwalasen ixdamen',
    workersActiveHeader: (n) => `Ɣurek ${n} ixdamen iddernin :`,
    workshopsActiveHeader: (n) => `Ɣurek ${n} awrach iddernin :`,
    profitMonthHeader: (m) => `RRbeḥ n wayyur-a (${m})`,
    incomeMonthHeader: (m) => `Idrimen n wayyur-a (${m})`,
    totalAllProfitNote: 'Akk rrbeḥ amezday',
  },
  es: {
    opening: 'Hola, aquí tienes los datos exactos de tu aplicación:',
    closing: '¿Quieres continuar o añadir esta información al sitio?',
    missingIntro: 'No encontré ese detalle exacto en el sitio todavía, pero esto es lo que tengo:',
    emptyDashboardNote: 'Estos son los números visibles en el panel ahora mismo:',
    offerAdd: '¿Quieres que lo añada ahora? Dime el nombre y el precio.',
    generalAdviceNote: 'Este es un consejo general, no proviene de tus datos.',
    generalAdviceSource: 'Consejo general (fuera de datos)',
    workshops: 'Obras',
    activeWorkshops: 'Obras activas',
    income: 'Ingresos',
    monthIncome: 'Ingresos del mes',
    totalIncome: 'Total de ingresos',
    expenses: 'Gastos',
    monthExpenses: 'Gastos del mes',
    totalExpenses: 'Total de gastos',
    profit: 'Beneficio',
    monthProfit: 'Beneficio del mes',
    netProfit: 'Beneficio neto',
    bestWorkshop: 'Mejor obra',
    caisse: 'Caja',
    clientsOwe: 'Pendiente clientes',
    workersOwed: 'Debemos a trabajadores',
    workersCount: 'Trabajadores',
    suppliersDebt: 'Deudas proveedores',
    suppliersCount: 'Proveedores',
    stockItems: 'Artículos en stock',
    lowStock: 'Stock bajo',
    projectSummary: 'Resumen completo del proyecto:',
    noClientsOwe: 'Todos los clientes están al día.',
    noWorkers: 'No hay trabajadores registrados todavía.',
    noRunningWorkers: 'Ningún trabajador tiene cronómetro activo.',
    noRunningTimers: 'No hay cronómetros activos ahora.',
    noReminders: 'No tienes recordatorios pendientes.',
    noConflicts: 'No hay conflictos en el calendario',
    runningWorkers: 'Trabajadores activos ahora',
    runningTimers: 'Cronómetros activos',
    remindersTitle: 'Recordatorios',
    conflictsTitle: 'Conflictos',
    clientsTitle: 'Clientes',
    invoicesTitle: 'Presupuestos y facturas',
    details: 'Detalles:',
    opsUnit: 'operación(es)',
    paid: 'Pagado',
    remaining: 'Restante',
    earned: 'Ganado',
    worked: 'Trabajado',
    hours: 'h',
    days: 'd',
    location: 'Obra',
    notSpecified: 'Sin especificar',
    workingNow: 'Trabajando',
    paidOff: 'Pagado',
    owes: 'Pendiente',
    todayNoInvoice: 'No hay pagos de factura registrados hoy.',
    todayInvoiceIncome: 'Cobrado hoy (facturas)',
    boxExpenses: 'Gastos desde caja de obra',
    cashSuppliersOut: 'Pagos en efectivo a proveedores',
    purchased: 'Comprado',
    ofTotal: 'de',
    sourcePrefix: 'Fuente:',
    defaultSource: 'Datos locales',
    dashboardTempSource: 'Panel (temporal)',
    dashboardRealSource: 'Panel · Datos reales',
    noNoteToday: (d) => `No hay notas hoy (${d}).`,
    noNoteWorkshop: (t, d) => `No hay notas hoy (${d}) en «${t}».`,
    workerLabel: 'Trabajador',
    caisseHeader: 'Saldo actual de caja',
    expensesHeader: 'Total de gastos',
    debtsHeader: 'Deudas a proveedores',
    clientsOweHeader: 'Pendiente de clientes',
    workersOwedHeader: 'Total pendiente a trabajadores',
    workersActiveHeader: (n) => `Tienes ${n} trabajador(es) activo(s):`,
    workshopsActiveHeader: (n) => `Tienes ${n} obra(s) activa(s):`,
    profitMonthHeader: (m) => `Beneficio de este mes (${m})`,
    incomeMonthHeader: (m) => `Ingresos de este mes (${m})`,
    totalAllProfitNote: 'Beneficio neto total',
  },
};

export function getReplyLabels(lang: LanguageCode): ReplyLabels {
  return DICT[lang] || DICT.dar;
}

/**
 * Formats a label keeping primary language clean, or mirroring the user's mix
 * when two languages were combined in the same question (e.g., "الربح / Profit").
 */
export function mixTerm(
  primary: LanguageCode,
  secondary: LanguageCode | undefined,
  key: 'income' | 'expenses' | 'profit' | 'workshops' | 'caisse' | 'clientsOwe' | 'workersOwed' | 'suppliersDebt' | 'stockItems'
): string {
  const p = getReplyLabels(primary)[key];
  if (!secondary || secondary === primary) return p;
  const s = getReplyLabels(secondary)[key];
  if (!s || s === p) return p;
  return `${p} (${s})`;
}
