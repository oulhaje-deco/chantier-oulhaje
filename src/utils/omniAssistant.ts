import {
  AICard,
  AIProposedAction,
  AppData,
  CurrencyCode,
  LanguageCode,
  UserRole,
  Workshop,
} from '../types';
import {
  daysBetween,
  findCalendarConflicts,
  getDroguerieBalance,
  getWorkerStats,
  getWorkshopProfit,
  getWorkshopProgress,
  todayISO,
} from './calculations';
import { computeCentralSnapshot } from '../store/centralStore';
import {
  detectLanguageDetails,
  getReplyLabels,
  mixTerm,
} from './assistantI18n';

export interface OmniReply {
  reply: string;
  replyLang: LanguageCode;
  secondaryLang?: LanguageCode;
  isMixed?: boolean;
  detectedLangLabel?: string;
  cards?: AICard[];
  sourceLabel?: string;
  isGeneralAdvice?: boolean;
  proposedAction?: AIProposedAction;
}

export function detectMessageLanguage(text: string, fallback: LanguageCode = 'dar'): LanguageCode {
  return detectLanguageDetails(text, fallback).primary;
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

function fmtMoney(n: number, currency: CurrencyCode, lang: LanguageCode): string {
  return `${fmtNum(n)} ${unitWord(currency, lang)}`;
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
    .replace(/^(ورشة|فيلا|شقة|محل|دار|إقامة|اقامة|chantier|villa|app\.?|site)\s+/i, '')
    .trim();
}

function statusLabel(status: string, lang: LanguageCode): string {
  const map: Record<string, Record<LanguageCode, string>> = {
    new: { dar: 'جديدة', ar: 'جديدة', fr: 'Nouveau', en: 'New', es: 'Nueva', zgh: 'Amaynu' },
    in_progress: { dar: 'خدامة دابا', ar: 'قيد التنفيذ', fr: 'En cours', en: 'In progress', es: 'En curso', zgh: 'G ubrid' },
    completed: { dar: 'ساليناها', ar: 'مكتملة', fr: 'Terminé', en: 'Completed', es: 'Completada', zgh: 'Tfuk' },
    paid: { dar: 'مخلصة', ar: 'مدفوعة', fr: 'Payé', en: 'Paid', es: 'Pagada', zgh: 'Ittuxelles' },
    settled: { dar: 'مصفّية', ar: 'مسوّاة', fr: 'Réglé', en: 'Settled', es: 'Liquidada', zgh: 'Ittufru' },
    cancelled: { dar: 'ملغاة', ar: 'ملغاة', fr: 'Annulé', en: 'Cancelled', es: 'Cancelada', zgh: 'Ittubṭel' },
  };
  return map[status]?.[lang] ?? status;
}

function stockUnitLabel(unit: string, lang: LanguageCode): string {
  const map: Record<string, Record<LanguageCode, string>> = {
    bucket: { dar: 'سطل', ar: 'سطل', fr: 'seau(x)', en: 'bucket(s)', es: 'cubo(s)', zgh: 'aɣenja' },
    liter: { dar: 'لتر', ar: 'لتر', fr: 'L', en: 'L', es: 'L', zgh: 'L' },
    kg: { dar: 'كيلو', ar: 'كيلو', fr: 'kg', en: 'kg', es: 'kg', zgh: 'kg' },
    pack: { dar: 'علبة', ar: 'علبة', fr: 'pack(s)', en: 'pack(s)', es: 'paquete(s)', zgh: 'pak' },
  };
  return map[unit]?.[lang] ?? unit;
}

const WS_STOP_WORDS = new Set([
  'ورشة', 'ورش', 'الورشة', 'الورش', 'الورشات', 'اوراش', 'أوراش', 'الأوراش', 'الاوراش', 'شقة', 'شقق', 'فيلا', 'محل', 'دار',
  'عطيني', 'أعطني', 'وريني', 'قوليا', 'بغيت', 'تقرير', 'كامل', 'مفصل', 'شامل', 'تفاصيل', 'على', 'ديال', 'ديالي', 'ديالك', 'ديالو', 'ديالنا',
  'في', 'ف', 'فـ', 'من', 'إلى', 'الى', 'مع', 'هاد', 'هادا', 'هادي', 'هذا', 'هذه', 'الشهر', 'شهر', 'اليوم', 'غدا', 'البارح',
  'شحال', 'شنو', 'أشنو', 'اشنو', 'وشنو', 'اش', 'وش', 'كيفاش', 'كيف', 'كم', 'ربح', 'ربحت', 'ارباح', 'أرباح', 'الأرباح', 'الربح', 'صافي',
  'مصاريف', 'المصاريف', 'مصروف', 'صرفت', 'باقي', 'الباقي', 'بقات', 'بقا', 'مداخيل', 'مدخول', 'دخلت', 'فلوس', 'حساب',
  'الزبون', 'الزبناء', 'الكليان', 'كليان', 'اللي', 'كاين', 'كاينة', 'أحسن', 'احسن', 'أفضل', 'افضل', 'واش',
  'تيتسال', 'كيتسال', 'كيتسالو', 'كيتسالوني', 'يتسال', 'تخلص', 'ليا', 'ليك', 'ليهم', 'لينا', 'عند', 'عندي', 'عندك', 'عندنا',
  'دابا', 'دبا', 'فين', 'شكون', 'وشكون', 'علاش', 'هو', 'هي', 'هم', 'ما', 'وما', 'أو', 'او', 'لائحة', 'قائمة', 'نشيطة',
  'عمال', 'العمال', 'عامل', 'خدام', 'خدامة', 'الخدامة', 'خدامين', 'عدد', 'سلعة', 'السلعة', 'مخزون', 'المخزون',
  'الشانطي', 'شانطي', 'المشروع', 'مشروع', 'وقع', 'واقع', 'طرا', 'ملاحظة', 'ملاحظات', 'أخبار', 'اخبار', 'الجديد', 'جديد',
  'الكيس', 'كيس', 'لاكيس', 'الصندوق', 'صندوق', 'الديون', 'ديون', 'كريدي', 'الدروكري', 'دروكري', 'الموردين',
  'تذكير', 'تذكيرات', 'موعد', 'مواعيد', 'تقويم', 'دوفي', 'فاتورة', 'فواتير',
  'chantier', 'chantiers', 'ouvrier', 'ouvriers', 'rapport', 'complet', 'sur', 'des', 'les', 'une', 'mon', 'mes', 'dans',
  'combien', 'quel', 'quelle', 'benefice', 'bénéfice', 'profit', 'depense', 'dépense', 'depenses', 'dépenses', 'reste',
  'stock', 'materiel', 'matériel', 'caisse', 'dette', 'dettes', 'client', 'clients', 'note', 'notes', 'aujourd', 'hui',
  'workshop', 'workshops', 'site', 'sites', 'worker', 'workers', 'expenses', 'income', 'remaining', 'materials', 'today', 'happened', 'working', 'cash', 'cashbox',
]);

function findMatchingWorkshops(rawQuestion: string, workshops: Workshop[]): Workshop[] {
  const q = normalize(rawQuestion);
  if (!q) return [];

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

  const keywords = q
    .split(/\s+/)
    .map((tok) => tok.trim())
    .filter((tok) => tok.length >= 3 && !WS_STOP_WORDS.has(tok) && !/^\d+$/.test(tok));

  if (keywords.length === 0) return [];

  return workshops.filter((w) => {
    const haystack = normalize(`${w.title} ${w.clientName} ${w.clientAddress || ''}`);
    const words = haystack.split(/[\s—\-–/,.:;()]+/).filter(Boolean);
    return keywords.some((kw) =>
      words.some((word) => word === kw || (kw.length >= 4 && (word.startsWith(kw) || word === `ال${kw}`)))
    );
  });
}

function getWorkerSites(
  workerId: string,
  data: AppData,
  activeWorkshops: Workshop[],
  wsTitleById: Map<string, string>
): string[] {
  const ids = new Set<string>();
  data.timeEntries
    .filter((te) => te.personType === 'worker' && te.personId === workerId)
    .forEach((te) => ids.add(te.workshopId));
  activeWorkshops
    .filter((w) => w.assignedWorkerIds.includes(workerId))
    .forEach((w) => ids.add(w.id));
  return [...ids].map((id) => wsTitleById.get(id)).filter((x): x is string => Boolean(x));
}

function getWorkshopWorkers(w: Workshop, data: AppData, nowMs: number) {
  const ids = new Set<string>(w.assignedWorkerIds || []);
  data.timeEntries
    .filter((te) => te.workshopId === w.id && te.personType === 'worker')
    .forEach((te) => ids.add(te.personId));

  return [...ids]
    .map((id) => data.workers.find((wk) => wk.id === id && !wk.archived))
    .filter((wk): wk is AppData['workers'][number] => Boolean(wk))
    .map((wk) => {
      const st = getWorkerStats(wk, data.timeEntries, data.advances, nowMs);
      const activeEntry = data.timeEntries.find(
        (te) => te.workshopId === w.id && te.personId === wk.id && te.status !== 'stopped'
      );
      return {
        worker: wk,
        stats: st,
        isRunningHere: activeEntry?.status === 'running',
        isPausedHere: activeEntry?.status === 'paused',
      };
    });
}

function computeFinances(data: AppData, nowMs: number) {
  const snap = computeCentralSnapshot(data, nowMs);
  const { todayStr, monthPrefix, activeWorkshops, activeExpenses, rankedWorkshops } = snap;
  const monthExpensesList = activeExpenses.filter((e) => e.date.startsWith(monthPrefix));
  const todayExpensesList = activeExpenses.filter((e) => e.date === todayStr);

  const droguerieRows = data.drogueries.map((d) => ({
    d,
    bal: getDroguerieBalance(d, data.stockPurchases, data.drogueriePayments),
  }));

  const workersRows = data.workers
    .filter((w) => !w.archived)
    .map((w) => ({
      worker: w,
      stats: getWorkerStats(w, data.timeEntries, data.advances, nowMs),
    }));

  const clientOwingWorkshops = activeWorkshops
    .map((w) => ({ w, pf: getWorkshopProfit(w, activeExpenses) }))
    .filter((x) => x.pf.clientRemaining > 0)
    .sort((a, b) => b.pf.clientRemaining - a.pf.clientRemaining);

  return {
    todayStr,
    monthPrefix,
    activeWorkshops,
    activeExpenses,
    monthExpensesList,
    todayExpensesList,
    totalCollectedIncome: snap.cashbox.totalIncome,
    monthCollectedIncome: snap.cashbox.monthIncome,
    todayInvoicesPaid: snap.cashbox.todayInvoicesPaid,
    totalExpenses: snap.cashbox.totalExpenses,
    monthExpenses: snap.cashbox.monthExpenses,
    boxExpenses: snap.cashbox.boxExpenses,
    droguerieRows,
    totalSupplierDebt: snap.debts.suppliersOwe,
    totalCashSupplierOut: snap.cashbox.cashSupplierOut,
    workersRows,
    totalWorkersOwed: snap.debts.workersOwe,
    clientOwingWorkshops,
    totalClientsOwe: snap.debts.clientsOwe,
    rankedWorkshops: rankedWorkshops.map((x) => ({ w: x.ws, pf: x.pf })),
    caisseBalance: snap.cashbox.caisseBalance,
    monthProfit: snap.cashbox.monthProfit,
    totalNetProfit: snap.cashbox.netProfit,
  };
}

function addSource(sources: Set<string>, label: string) {
  sources.add(label);
}

function formatSourceLine(sources: Set<string>, lang: LanguageCode, todayStr: string): string {
  const L = getReplyLabels(lang);
  const list = [...sources];
  const joined = list.length > 0 ? list.join(' + ') : L.defaultSource;
  return `${L.sourcePrefix} ${joined} + ${todayStr}`;
}

function buildMissingReply(
  lang: LanguageCode,
  fin: ReturnType<typeof computeFinances>,
  currency: CurrencyCode,
  role: UserRole,
  data: AppData,
  extraContext?: string,
  secondaryLang?: LanguageCode,
  detectedLangLabel?: string
): OmniReply {
  const L = getReplyLabels(lang);
  const wsCount = fin.activeWorkshops.length;
  const isEmpty = wsCount === 0;
  const cards: AICard[] =
    role === 'owner'
      ? [
          { label: mixTerm(lang, secondaryLang, 'workshops'), value: `${wsCount}`, tone: 'default' },
          { label: mixTerm(lang, secondaryLang, 'income'), value: fmtMoney(fin.totalCollectedIncome, currency, lang), tone: 'good' },
          { label: mixTerm(lang, secondaryLang, 'expenses'), value: fmtMoney(fin.totalExpenses, currency, lang), tone: 'bad' },
          {
            label: mixTerm(lang, secondaryLang, 'profit'),
            value: fmtMoney(fin.totalNetProfit, currency, lang),
            tone: fin.totalNetProfit >= 0 ? 'good' : 'bad',
          },
        ]
      : [
          { label: mixTerm(lang, secondaryLang, 'workshops'), value: `${wsCount}`, tone: 'default' },
          { label: mixTerm(lang, secondaryLang, 'stockItems'), value: `${data.stockItems.length}`, tone: 'default' },
          { label: L.workersCount, value: `${data.workers.filter((w) => !w.archived).length}`, tone: 'default' },
        ];

  const sourceNote = isEmpty ? L.dashboardTempSource : L.dashboardRealSource;
  const lines: string[] = [L.missingIntro];
  if (isEmpty) lines.push(L.emptyDashboardNote);
  lines.push(`- ${mixTerm(lang, secondaryLang, 'workshops')} : ${wsCount}`);
  if (role === 'owner') {
    lines.push(`- ${mixTerm(lang, secondaryLang, 'income')} : ${fmtMoney(fin.totalCollectedIncome, currency, lang)}`);
    lines.push(`- ${mixTerm(lang, secondaryLang, 'expenses')} : ${fmtMoney(fin.totalExpenses, currency, lang)}`);
    lines.push(`- ${mixTerm(lang, secondaryLang, 'profit')} : ${fmtMoney(fin.totalNetProfit, currency, lang)}`);
  } else {
    lines.push(`- ${mixTerm(lang, secondaryLang, 'stockItems')} : ${data.stockItems.length}`);
    lines.push(`- ${L.workersCount} : ${data.workers.filter((w) => !w.archived).length}`);
  }
  if (extraContext) lines.push(`(${extraContext})`);
  lines.push('');
  lines.push(L.offerAdd);
  lines.push(L.closing);

  return {
    reply: lines.join('\n'),
    replyLang: lang,
    secondaryLang,
    isMixed: Boolean(secondaryLang),
    detectedLangLabel,
    cards,
    sourceLabel: formatSourceLine(new Set([sourceNote]), lang, fin.todayStr),
  };
}

function matchGeneralAdvice(q: string, lang: LanguageCode): OmniReply | null {
  const isAdvice =
    /(رطوبة|الرطوبة|تشقق|التشقق|تقشير|التقشير|صدأ|صدا|الصدأ|الحديد|الخشب|ستوكو|ورني|لاندوي|برايمر|جوطون|كم\s+كوش|شحال\s+من\s+كوش|كيفاش\s+نصبغ|كيفاش\s+نعالج|كيفاش\s+نخدم|نصيحة|humidité|humidite|stucco|rouille|vernis|comment\s+peindre|conseil|how\s+to\s+paint|humidity|primer|rust|advice|wood|humedad|consejo)/i.test(
      q
    );
  const asksOwnData =
    /(عندي|ديالي|فـ\s*الورشة|فالورشة|فالمخزون|السلعة\s+اللي|شحال\s+ربحت|شحال\s+صرفت|شحال\s+بقات|شحال\s+كيتسال|mon\s+chantier|mes\s+dépenses|mon\s+bénéfice|mon\s+stock|my\s+profit|my\s+stock|my\s+workshop|my\s+expenses)/i.test(q);
  if (!isAdvice || asksOwnData) return null;

  let tip = '';
  if (/(رطوبة|الرطوبة|humidité|humidite|humidity|humedad)/i.test(q)) {
    const map: Record<LanguageCode, string> = {
      dar: 'أول حاجة خاصك تحبس مصدر الماء، من بعد تحك الصباغة اللي طايحة، تخلي الحيط ينشف مزيان، دير بريماير ديال الرطوبة عاد اللاندوي وجوج كوشات ديال الصباغة.',
      ar: 'أولاً يجب معالجة مصدر الرطوبة، ثم كشط الطلاء المتضرر، وترك الجدار يجف تماماً، بعدها يوضع أساس مقاوم للرطوبة ثم المعجون وطبقتان من الطلاء.',
      fr: 'Traitez d’abord la source de fuite, grattez la peinture abîmée, laissez sécher complètement, appliquez un fixateur/anti-humidité puis l’enduit et 2 couches de peinture respirante.',
      en: 'First fix the moisture source, scrape off loose paint, let the wall dry completely, apply an anti-humidity primer, skim coat, and finish with 2 breathable coats of paint.',
      zgh: 'Amzwaru ḥbes aɣbalu n waman, seg uya kkes tizgert iɣlin, eǧǧ aɣrab ad yeqqur mliḥ, teggeḍ abrimeyr n urṭuba d sin iɣerbazen n tizgert.',
      es: 'Primero repara la fuente de humedad, raspa la pintura suelta, deja secar por completo, aplica imprimación antihumedad, masilla y 2 manos de pintura transpirable.',
    };
    tip = map[lang] || map.dar;
  } else if (/(صدأ|صدا|الحديد|rouille|rust)/i.test(q)) {
    const map: Record<LanguageCode, string> = {
      dar: 'حك الصدا مزيان بـ البابي فير أو البرواس، نظف الغبرة، دير كوش أو جوج ديال أونتي روي (ضد الصدا)، ومن بعد الفينيسيون باللاكي.',
      ar: 'قم بصنفرة الصدأ جيداً وإزالة الغبار، ثم ضع طبقة أو طبقتين من أساس مضاد للصدأ، وبعد ذلك طبقة التشطيب النهائية.',
      fr: 'Poncez toute la rouille, dépoussiérez, appliquez 1 à 2 couches d’anti-rouille, puis la finition laque glycéro.',
      en: 'Sand away all rust thoroughly, remove dust, apply 1 to 2 coats of anti-rust primer, and finish with enamel paint.',
      zgh: 'Ṣneḍ ṣṣeda mliḥ, kkes aɣebbar, teggeḍ 1 neɣ 2 iɣerbazen n unti-ruy, dɣa tazegzawt taneggarut.',
      es: 'Lija bien todo el óxido, limpia el polvo, aplica 1 o 2 capas de imprimación antioxidante y termina con esmalte.',
    };
    tip = map[lang] || map.dar;
  } else if (/(الخشب|ورني|vernis|wood)/i.test(q)) {
    const map: Record<LanguageCode, string> = {
      dar: 'حك الخشب فـ اتجاه العروق، عمر الثقابي بالمستيك، مسح الغبرة مزيان، ودير الفوندور عاد جوج كوشات رقاق ديال الورني.',
      ar: 'اصقل الخشب باتجاه الألياف، املأ الفراغات بالمعجون، امسح الغبار، ثم ضع طبقة أساس للخشب تليها طبقتان خفيفتان من الورنيش.',
      fr: 'Poncez dans le sens du bois, rebouchez avec du mastic bois, dépoussiérez, puis appliquez fond dur + 2 couches fines de vernis.',
      en: 'Sand with the grain, fill holes with wood filler, wipe away dust, apply a sealer coat, and finish with 2 thin coats of varnish.',
      zgh: 'Ṣneḍ akecud s ubrid n tixxert, ččar tiɣbula s umastik, kkes aɣebbar, teggeḍ fundur d sin iɣerbazen n uvernis.',
      es: 'Lija en el sentido de la veta, rellena con masilla para madera, limpia el polvo y aplica tapaporos más 2 capas finas de barniz.',
    };
    tip = map[lang] || map.dar;
  } else if (/(ستوكو|stucco)/i.test(q)) {
    const map: Record<LanguageCode, string> = {
      dar: 'فوق حيط ملس ومهيأ بالبرايمر، دير 2 حتى 3 باصات رقاق بالسباتول إينوكس، وخدم التلميع بالفيرور عاد لا سير فـ الآخر.',
      ar: 'على جدار أملس ومجهز بالأساس، طبق 2 إلى 3 طبقات رقيقة متقاطعة من الستوكو بملعقة ستانلس، ثم صقلها وتلميعها بالشمع.',
      fr: 'Sur mur très lisse et préparé avec un primaire adapté, appliquez 2 à 3 passes fines croisées de stucco à la spatule inox puis ferrez et cirez.',
      en: 'On a smooth primed wall, apply 2 to 3 thin crossed passes of stucco with a stainless trowel, burnish, and finish with wax.',
      zgh: 'F uɣrab ilsa yellan s ubrimeyr, teggeḍ 2 ar 3 iɣerbazen n ustukku s uspatul inuks, dɣa tessemlileḍ-t s lcire.',
      es: 'Sobre una pared lisa y con imprimación, aplica 2 o 3 manos finas cruzadas de estuco con espátula inox, bruñe y encera.',
    };
    tip = map[lang] || map.dar;
  } else {
    const map: Record<LanguageCode, string> = {
      dar: 'السر ديال الخدمة النقية هو التهيئة: حك وتنقية، لاندوي مزيان، بريماير ديال التثبيت، ومن بعد جوج كوشات متوازنين.',
      ar: 'سر العمل المتقن هو التحضير الجيد: تنظيف وصنفرة، معجون متساوٍ، أساس للتثبيت، ثم طبقتان متوازنتان من الطلاء.',
      fr: 'La clé d’un bon travail : bonne préparation du support (grattage, enduit, ponçage), primaire d’accrochage, puis 2 couches régulières.',
      en: 'The key to a clean paint job is proper prep (scraping, filling, sanding), a bonding primer, and 2 even finishing coats.',
      zgh: 'Tawuri ifazen tebna f uheggi : asneḍ d usizdeg, lundwi mliḥ, abrimeyr, d sin iɣerbazen n tizgert.',
      es: 'La clave de un buen acabado es la preparación (raspar, masillar, lijar), imprimación de agarre y 2 manos uniformes.',
    };
    tip = map[lang] || map.dar;
  }

  const L = getReplyLabels(lang);
  return {
    reply: `${L.generalAdviceNote}\n\n${tip}\n\n${L.closing}`.trim(),
    replyLang: lang,
    isGeneralAdvice: true,
    sourceLabel: L.generalAdviceSource,
  };
}

function parseActionCommand(
  rawQuestion: string,
  data: AppData,
  lang: LanguageCode,
  currency: CurrencyCode,
  role: UserRole
): OmniReply | null {
  const q = normalize(rawQuestion);
  const activeWorkshops = data.workshops.filter((w) => !w.archived && w.status !== 'cancelled');
  const activeWorkers = data.workers.filter((w) => !w.archived);
  const matchedWs = findMatchingWorkshops(rawQuestion, activeWorkshops)[0] || activeWorkshops[0];
  const matchedWorker = activeWorkers.find((w) => {
    const full = normalize(w.name);
    const first = full.split(' ')[0] || '';
    return (full.length >= 3 && q.includes(full)) || (first.length >= 4 && q.includes(first));
  });
  const amountMatch = q.match(/(\d+(?:[.,]\d+)?)/);
  const amount = amountMatch ? Number(amountMatch[1].replace(',', '.')) : 0;

  // Add daily note (allowed for both owner and worker!)
  if (
    /(ملاحظة|ملاحضة|note|remarque)/i.test(q) &&
    /(زيد|أضف|ضيف|سجل|كتب|ajoute|enregistre|add|save|record|añade)/i.test(q)
  ) {
    const colonIdx = rawQuestion.indexOf(':');
    const noteText = (
      colonIdx >= 0
        ? rawQuestion.slice(colonIdx + 1)
        : rawQuestion
            .replace(/^(السلام\s+عليكم|يا\s+مساعد|أجي|اجي)\s+/i, '')
            .replace(/(زيد|أضف|ضيف|سجل|كتب|ملاحظة|ملاحضة|اليوم|في|ف|فـ|ajoute\s+une?\s+note|add\s+note)/gi, '')
    ).trim();
    if (noteText && matchedWs) {
      return {
        reply:
          lang === 'fr'
            ? `Confirmez pour enregistrer cette note dans « ${matchedWs.title} » :\n"${noteText}"`
            : lang === 'en'
              ? `Please confirm to save this note on "${matchedWs.title}":\n"${noteText}"`
              : lang === 'ar'
                ? `أكد لحفظ هذه الملاحظة في «${matchedWs.title}»:\n"${noteText}"`
                : lang === 'zgh'
                  ? `Sentem iwakken ad n-naru tazmmamt-a g «${matchedWs.title}»:\n"${noteText}"`
                  : `أكد سيدي الحاج باش نسجل هاد الملاحظة فـ «${matchedWs.title}»:\n"${noteText}"`,
        replyLang: lang,
        proposedAction: {
          type: 'add_workshop_note',
          label:
            lang === 'fr'
              ? `Enregistrer note : ${matchedWs.title}`
              : lang === 'en'
                ? `Save note: ${matchedWs.title}`
                : lang === 'ar'
                  ? `حفظ ملاحظة في ${matchedWs.title}`
                  : `حفظ ملاحظة فـ ${matchedWs.title}`,
          payload: { workshopId: matchedWs.id, note: noteText, date: todayISO() },
        },
      };
    }
  }

  // Stop timer (allowed for both)
  if (/(وقف|حبس|سالي|arrête|arrete|stop)/i.test(q) && /(كرونو|مؤقت|chrono|timer)/i.test(q)) {
    const running =
      (matchedWorker && data.timeEntries.find((te) => te.status !== 'stopped' && te.personId === matchedWorker.id)) ||
      data.timeEntries.find((te) => te.status !== 'stopped');
    if (!running) {
      return {
        reply:
          lang === 'fr'
            ? 'Aucun chrono actif à arrêter.'
            : lang === 'en'
              ? 'No active timer to stop.'
              : lang === 'ar'
                ? 'لا يوجد مؤقت نشط لإيقافه.'
                : 'ما كاين حتى كرونو خدام دابا باش نوقفو.',
        replyLang: lang,
      };
    }
    return {
      reply:
        lang === 'fr'
          ? `Confirmez pour arrêter le chrono de ${running.personName} :`
          : lang === 'en'
            ? `Please confirm to stop ${running.personName}'s timer:`
            : lang === 'ar'
              ? `أكد لإيقاف مؤقت ${running.personName}:`
              : `أكد باش نوقف الكرونو ديال ${running.personName}:`,
      replyLang: lang,
      proposedAction: {
        type: 'stop_timer',
        label:
          lang === 'fr'
            ? `Arrêter chrono : ${running.personName}`
            : lang === 'en'
              ? `Stop timer: ${running.personName}`
              : lang === 'ar'
                ? `إيقاف مؤقت ${running.personName}`
                : `توقيف كرونو ${running.personName}`,
        payload: { personId: running.personId, personName: running.personName },
      },
    };
  }

  // Start timer (allowed for both)
  if (/(بدا|شغل|démarre|demarre|start)/i.test(q) && /(كرونو|مؤقت|chrono|timer)/i.test(q) && matchedWorker && matchedWs) {
    return {
      reply:
        lang === 'fr'
          ? `Confirmez pour démarrer le chrono de ${matchedWorker.name} :`
          : lang === 'en'
            ? `Please confirm to start ${matchedWorker.name}'s timer on "${matchedWs.title}":`
            : lang === 'ar'
              ? `أكد لبدء مؤقت ${matchedWorker.name} في «${matchedWs.title}»:`
              : `أكد باش نبدا الكرونو لـ ${matchedWorker.name} فـ ${matchedWs.title}:`,
      replyLang: lang,
      proposedAction: {
        type: 'start_timer',
        label:
          lang === 'fr'
            ? `Démarrer chrono : ${matchedWorker.name}`
            : lang === 'en'
              ? `Start timer: ${matchedWorker.name}`
              : lang === 'ar'
                ? `بدء مؤقت ${matchedWorker.name}`
                : `بداية كرونو ${matchedWorker.name}`,
        payload: { personId: matchedWorker.id, personName: matchedWorker.name, workshopId: matchedWs.id },
      },
    };
  }

  // Add reminder (allowed for both)
  if (/(تذكير|فكرني|rappel|remind)/i.test(q) && /(دير|زيد|أضف|سجل|فكرني|ajoute|add)/i.test(q)) {
    const note = rawQuestion
      .replace(/^(السلام\s+عليكم|يا\s+مساعد|أجي|اجي)\s+/i, '')
      .replace(/(دير|زيد|أضف|سجل|فكرني\s+ب?|فكرني|تذكير|ajoute\s+un?\s+rappel|add\s+reminder)/gi, '')
      .trim();
    if (note) {
      return {
        reply:
          lang === 'fr'
            ? `Confirmez pour ajouter ce rappel : ${note}`
            : lang === 'en'
              ? `Please confirm to add this reminder: ${note}`
              : lang === 'ar'
                ? `أكد لإضافة هذا التذكير: ${note}`
                : `أكد باش نزيد هاد التذكير: ${note}`,
        replyLang: lang,
        proposedAction: {
          type: 'add_reminder',
          label:
            lang === 'fr'
              ? `Rappel : ${note}`
              : lang === 'en'
                ? `Reminder: ${note}`
                : `تذكير: ${note}`,
          payload: { note, date: todayISO() },
        },
      };
    }
  }

  // Financial actions are OWNER-only!
  if (role === 'owner') {
    if (amount > 0 && /(سلف|تسبيق|عطيت|avance|advance)/i.test(q) && matchedWorker) {
      return {
        reply:
          lang === 'fr'
            ? `Confirmez pour enregistrer une avance de ${fmtMoney(amount, currency, lang)} pour ${matchedWorker.name} :`
            : lang === 'en'
              ? `Please confirm to record an advance of ${fmtMoney(amount, currency, lang)} for ${matchedWorker.name}:`
              : lang === 'ar'
                ? `أكد لتسجيل سلفة بقيمة ${fmtMoney(amount, currency, lang)} للعامل ${matchedWorker.name}:`
                : `أكد سيدي الحاج باش نسجل سلف ${fmtMoney(amount, currency, lang)} لـ ${matchedWorker.name}:`,
        replyLang: lang,
        proposedAction: {
          type: 'add_advance',
          label: `${matchedWorker.name} — ${fmtMoney(amount, currency, lang)}`,
          payload: {
            personType: 'worker',
            personId: matchedWorker.id,
            personName: matchedWorker.name,
            workshopId: matchedWs?.id,
            amount,
            note: rawQuestion.trim().slice(0, 120),
          },
        },
      };
    }

    if (amount > 0 && /(زيد|سجل|أضف|ضيف|ajoute|enregistre|add)/i.test(q) && /(مصروف|مصاريف|صرفت|dépense|depense|expense)/i.test(q) && matchedWs) {
      const cat =
        data.settings.customExpenseCategories.find((c) => q.includes(normalize(c))) ||
        data.settings.customExpenseCategories[0] ||
        (lang === 'fr' ? 'Autre' : lang === 'en' ? 'Other' : 'أخرى');
      return {
        reply:
          lang === 'fr'
            ? `Confirmez pour ajouter une dépense de ${fmtMoney(amount, currency, lang)} sur « ${matchedWs.title} » :`
            : lang === 'en'
              ? `Please confirm to add an expense of ${fmtMoney(amount, currency, lang)} to "${matchedWs.title}":`
              : lang === 'ar'
                ? `أكد لإضافة مصروف بقيمة ${fmtMoney(amount, currency, lang)} في «${matchedWs.title}»:`
                : `أكد سيدي الحاج باش نزيد مصروف ${fmtMoney(amount, currency, lang)} فـ «${matchedWs.title}»:`,
        replyLang: lang,
        proposedAction: {
          type: 'add_expense',
          label: `${cat} — ${fmtMoney(amount, currency, lang)} (${matchedWs.title})`,
          payload: {
            workshopId: matchedWs.id,
            category: cat,
            amount,
            date: todayISO(),
            note: rawQuestion.trim().slice(0, 120),
          },
        },
      };
    }
  }

  return null;
}

function buildWorkshopBriefing(
  w: Workshop,
  data: AppData,
  lang: LanguageCode,
  currency: CurrencyCode,
  nowMs: number,
  todayStr: string,
  role: UserRole
): string {
  const L = getReplyLabels(lang);
  const wsName = w.title;
  const notesSorted = [...(w.dailyNotes || [])].sort((a, b) =>
    a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1
  );
  const todayNotes = notesSorted.filter((n) => n.date === todayStr);
  const workersHere = getWorkshopWorkers(w, data, nowMs);
  const wsUsages = data.materialUsages.filter((m) => m.workshopId === w.id);
  const wsExpenses = data.expenses
    .filter((e) => e.workshopId === w.id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const pf = getWorkshopProfit(w, data.expenses);
  const progress = getWorkshopProgress(w.checklist);
  const pendingTasks = w.checklist.filter((tk) => !tk.done);
  const daysLeft = daysBetween(todayStr, w.endDate);

  const noteLine =
    todayNotes.length > 0
      ? todayNotes.map((n) => n.text.replace(/[.。]+$/, '').trim()).join(' | ')
      : notesSorted.length > 0
        ? lang === 'fr'
          ? `Aucune note aujourd'hui (dernière note le ${notesSorted[0].date} : ${notesSorted[0].text})`
          : lang === 'en'
            ? `No note today (last note on ${notesSorted[0].date}: ${notesSorted[0].text})`
            : lang === 'ar'
              ? `لا توجد ملاحظة اليوم (آخر ملاحظة ${notesSorted[0].date}: ${notesSorted[0].text})`
              : lang === 'zgh'
                ? `Ur telli tezmmamt ass-a (taneggarut ${notesSorted[0].date}: ${notesSorted[0].text})`
                : `ما كايناش ملاحظة اليوم (آخر ملاحظة ${notesSorted[0].date}: ${notesSorted[0].text})`
        : lang === 'fr'
          ? "Aucune note enregistrée aujourd'hui sur ce chantier."
          : lang === 'en'
            ? 'No note recorded today on this workshop.'
            : lang === 'ar'
              ? 'لا توجد ملاحظة مسجلة اليوم في هذه الورشة.'
              : lang === 'zgh'
                ? 'Ur telli tezmmamt ass-a g uwrach-a.'
                : 'ما كتبتي حتى ملاحظة اليوم فـ هاد الورشة.';

  const workersLine =
    workersHere.length > 0
      ? workersHere
          .map(({ worker, stats, isRunningHere, isPausedHere }) => {
            const state = isRunningHere
              ? lang === 'fr'
                ? ', chrono actif'
                : lang === 'en'
                  ? ', timer running'
                  : lang === 'ar'
                    ? '، المؤقت يعمل'
                    : '، الكرونو خدام'
              : isPausedHere
                ? lang === 'fr'
                  ? ', en pause'
                  : lang === 'en'
                    ? ', paused'
                    : lang === 'ar'
                      ? '، متوقف'
                      : '، واقف'
                : '';
            if (role !== 'owner') {
              return `${worker.name} (${stats.totalHours}${L.hours}${state})`;
            }
            const owed =
              stats.remaining > 0
                ? lang === 'fr'
                  ? `, dû ${fmtMoney(stats.remaining, currency, lang)}`
                  : lang === 'en'
                    ? `, owed ${fmtMoney(stats.remaining, currency, lang)}`
                    : lang === 'ar'
                      ? `، متبقي ${fmtMoney(stats.remaining, currency, lang)}`
                      : `، كيتسال ${fmtMoney(stats.remaining, currency, lang)}`
                : lang === 'fr'
                  ? ', soldé'
                  : lang === 'en'
                    ? ', paid off'
                    : lang === 'ar'
                      ? '، خالص'
                      : '، خالص';
            return `${worker.name} (${stats.totalHours}${L.hours}${state}${owed})`;
          })
          .join(lang === 'fr' || lang === 'en' || lang === 'zgh' || lang === 'es' ? ', ' : '، ')
      : L.noWorkers;

  const matLines = wsUsages.map((m) => {
    const rem = Math.max(0, m.deliveredQty - m.consumedQty - m.returnedQty - m.wastedQty);
    const unit = stockUnitLabel(m.unit, lang);
    const warehouse = data.stockItems.find((s) => s.id === m.stockItemId);
    const whLabel =
      lang === 'fr' ? 'en stock' : lang === 'en' ? 'in stock' : lang === 'ar' ? 'في المخزون' : 'فـ المخزون';
    const wh = warehouse ? ` (${whLabel}: ${warehouse.quantity} ${unit})` : '';
    return `${m.stockItemName}: ${L.remaining} ${rem} ${unit}${wh}`;
  });
  const matText =
    matLines.length > 0
      ? matLines.join(' | ')
      : lang === 'fr'
        ? 'Aucun matériel sorti pour ce chantier'
        : lang === 'en'
          ? 'No materials issued for this workshop'
          : lang === 'ar'
            ? 'لا توجد مواد مسجلة لهذه الورشة'
            : 'ما مسجلاش سلعة مخرجة لهاد الورشة';

  const topTasks = [
    ...new Set(pendingTasks.map((tk) => (tk.room ? `${tk.room}: ${tk.title}` : tk.title))),
  ]
    .slice(0, 3)
    .join(lang === 'fr' || lang === 'en' || lang === 'zgh' || lang === 'es' ? ', ' : '، ');

  const daysText =
    daysLeft > 0
      ? lang === 'fr'
        ? `${daysLeft} jour(s) restant(s) (livraison ${w.endDate})`
        : lang === 'en'
          ? `${daysLeft} day(s) left (delivery ${w.endDate})`
          : lang === 'ar'
            ? `متبقي ${daysLeft} يوم (التسليم ${w.endDate})`
            : `باقي ${daysLeft} يوم (التسليم ${w.endDate})`
      : daysLeft === 0
        ? lang === 'fr'
          ? `Livraison aujourd'hui (${w.endDate})`
          : lang === 'en'
            ? `Delivery today (${w.endDate})`
            : lang === 'ar'
              ? `التسليم اليوم (${w.endDate})`
              : `التسليم اليوم (${w.endDate})`
        : lang === 'fr'
          ? `Échéance dépassée (${w.endDate})`
          : lang === 'en'
            ? `Past due date (${w.endDate})`
            : lang === 'ar'
              ? `تجاوز الموعد (${w.endDate})`
              : `تعدّى الموعد (${w.endDate})`;

  const todayLbl = lang === 'fr' ? "Aujourd'hui" : lang === 'en' ? 'Today' : lang === 'zgh' ? 'Ass-a' : 'اليوم';
  const workersLbl = lang === 'fr' ? 'Ouvriers' : lang === 'en' ? 'Workers' : lang === 'ar' ? 'العمال' : lang === 'zgh' ? 'Ixdamen' : 'العمال اللي خدامين';
  const stockLbl = lang === 'fr' ? 'Matériel restant' : lang === 'en' ? 'Remaining stock' : lang === 'ar' ? 'المواد المتبقية' : lang === 'zgh' ? 'Stuk iqqimen' : 'السلعة اللي بقات';
  const tasksLbl = lang === 'fr' ? 'Tâches restantes' : lang === 'en' ? 'Remaining tasks' : lang === 'ar' ? 'المهام المتبقية' : lang === 'zgh' ? 'Tiwuriwin' : 'الباقي خاصو يتدار';
  const progLbl = lang === 'fr' ? 'Avancement' : lang === 'en' ? 'Progress' : lang === 'ar' ? 'التقدم' : 'التقدم';

  const lines = [
    `${wsName} (${statusLabel(w.status, lang)} — ${w.clientName})`,
    `- ${todayLbl} : ${noteLine}`,
    `- ${workersLbl} : ${workersLine}`,
    `- ${stockLbl} : ${matText}`,
  ];

  if (role === 'owner') {
    const expItems = wsExpenses
      .slice(0, 4)
      .map((e) => `${e.note || e.category} ${fmtMoney(e.amount, currency, lang)}`)
      .join(lang === 'fr' || lang === 'en' || lang === 'zgh' || lang === 'es' ? ', ' : '، ');
    lines.push(
      `- ${L.expenses} : ${fmtMoney(pf.totalExpenses, currency, lang)}${expItems ? ` (${expItems})` : ''}`
    );
    lines.push(
      `- ${L.paid} / ${L.remaining} : ${L.paid} ${fmtMoney(w.paidAmount, currency, lang)} ${L.ofTotal} ${fmtMoney(w.agreedPrice, currency, lang)} | ${L.clientsOwe}: ${fmtMoney(Math.max(0, pf.clientRemaining), currency, lang)} | ${L.profit}: ${fmtMoney(pf.realProfit, currency, lang)}`
    );
  }

  lines.push(
    `- ${tasksLbl} : ${pendingTasks.length} (${progLbl} ${progress.overall}%)${topTasks ? ` — ${topTasks}` : ''} | ${daysText}`
  );
  return lines.join('\n');
}

function buildStockBlock(data: AppData, lang: LanguageCode, currency: CurrencyCode, role: UserRole, onlyLow: boolean): string {
  const lowItems = data.stockItems.filter((s) => s.quantity <= s.minThreshold);
  const list = onlyLow ? lowItems : data.stockItems;
  const header = onlyLow
    ? lang === 'fr'
      ? `Stock faible (${lowItems.length}) :`
      : lang === 'en'
        ? `Low stock items (${lowItems.length}):`
        : lang === 'ar'
          ? `السلع القريبة من النفاد (${lowItems.length}):`
          : `السلعة اللي قربات تسالي (${lowItems.length}):`
    : lang === 'fr'
      ? `Liste complète du stock (${data.stockItems.length} article(s)) :`
      : lang === 'en'
        ? `Full stock list (${data.stockItems.length} item(s)):`
        : lang === 'ar'
          ? `لائحة المخزون الكاملة (${data.stockItems.length} منتج):`
          : `لائحة السلعة / الستوك كاملة (${data.stockItems.length} منتج):`;

  if (list.length === 0) {
    return lang === 'fr'
      ? `${header}\n- Tout est disponible en stock.`
      : lang === 'en'
        ? `${header}\n- Everything is available in stock.`
        : lang === 'ar'
          ? `${header}\n- جميع المنتجات متوفرة حالياً.`
          : `${header}\n- كلشي متوفر فـ المخزون، ما كاين حتى منتج قريب يسالي.`;
  }

  return [
    header,
    ...list.map((s) => {
      const unit = stockUnitLabel(s.unit, lang);
      const isLow = s.quantity <= s.minThreshold;
      const statusText =
        lang === 'fr'
          ? isLow
            ? '⚠️ stock faible (bientôt épuisé)'
            : '✅ disponible'
          : lang === 'en'
            ? isLow
              ? '⚠️ low stock'
              : '✅ in stock'
            : lang === 'ar'
              ? isLow
                ? '⚠️ قريبة من النفاد'
                : '✅ متوفرة'
              : isLow
                ? '⚠️ قريبة تسالي'
                : '✅ متوفرة مزيان';
      const priceTag =
        role === 'owner'
          ? lang === 'fr'
            ? ` | Prix : ${fmtMoney(s.unitPrice, currency, lang)}`
            : lang === 'en'
              ? ` | Unit price: ${fmtMoney(s.unitPrice, currency, lang)}`
              : lang === 'ar'
                ? ` | سعر الوحدة: ${fmtMoney(s.unitPrice, currency, lang)}`
                : ` | الثمن: ${fmtMoney(s.unitPrice, currency, lang)}`
          : '';
      const qtyLabel =
        lang === 'fr' ? 'Reste' : lang === 'en' ? 'Remaining' : lang === 'ar' ? 'المتبقي' : 'الباقي';
      return `- ${s.name} : ${qtyLabel} ${s.quantity} ${unit} — ${statusText}${priceTag}`;
    }),
  ].join('\n');
}

/**
 * Brand-new 100% local Omni Assistant engine (zero Gemini API, zero hallucinations).
 * Reads ALL real in-app data across every page, enforces Owner/Worker permissions,
 * returns structured text + KPI cards + source page citation + date.
 */
export function askOmniAssistant(
  rawQuestion: string,
  data: AppData,
  role: UserRole,
  uiLang: LanguageCode,
  currency: CurrencyCode,
  nowMs: number
): OmniReply {
  const trimmed = rawQuestion.trim();
  const langInfo = detectLanguageDetails(trimmed, uiLang);
  const lang = langInfo.primary;
  const secondaryLang = langInfo.secondary;
  const L = getReplyLabels(lang);
  const attachMeta = (res: OmniReply): OmniReply => ({
    ...res,
    replyLang: res.replyLang || lang,
    secondaryLang: res.secondaryLang ?? secondaryLang,
    isMixed: res.isMixed ?? langInfo.isMixed,
    detectedLangLabel: res.detectedLangLabel || langInfo.label,
  });
  const q = normalize(trimmed);

  if (!q) {
    return attachMeta({
      reply:
        lang === 'fr'
          ? "Je n'ai rien entendu, répétez votre question s'il vous plaît."
          : lang === 'en'
            ? "I didn't hear anything, please repeat your question."
            : lang === 'ar'
              ? 'لم أسمع شيئاً، أعد سؤالك من فضلك.'
              : lang === 'zgh'
                ? 'Ur sliɣ i walu, ales aseqsi nnek.'
                : 'ما سمعت والو، عاود سولني سيدي الحاج.',
      replyLang: lang,
    });
  }

  // Wake call
  if (/^(يا\s+مساعد|أجي|اجي|مساعد|assistant|hey|allo|ألو|الو|azul)$/i.test(q)) {
    return attachMeta({
      reply:
        lang === 'fr'
          ? 'Bonjour, je suis là. Quelle information voulez-vous voir depuis vos données ?'
          : lang === 'en'
            ? 'Hello, I am here. What would you like to check from your data?'
            : lang === 'ar'
              ? 'مرحباً، أنا هنا. ماذا تريد أن تعرف من بيانات المشروع؟'
              : lang === 'zgh'
                ? 'Azul, aql-iyi dagi. Mayd trit ad t-ẓred seg isefka?'
                : role === 'owner'
                  ? `${L.opening} أنا هنا، شنو بغيتي نعرف ليك من الضاطا ديال المشروع؟`
                  : 'أهلاً، أنا هنا. تقدر تسولني على الأوراش والمهام والملاحظات والسلعة.',
      replyLang: lang,
    });
  }

  // Pure greeting
  if (/^(السلام\s+عليكم|سلام\s+عليكم|سلام|صباح\s+الخير|مساء\s+الخير|لاباس|bonjour|salut|bonsoir|hello|hi|hola|azul|tanmirt)$/i.test(q)) {
    return attachMeta({
      reply:
        lang === 'fr'
          ? 'Bonjour ! Je suis prêt à répondre à partir de vos données réelles.'
          : lang === 'en'
            ? 'Hello! Ready to answer from your real workshop data.'
            : lang === 'ar'
              ? 'وعليكم السلام ورحمة الله. أنا جاهز للإجابة من بياناتك الحقيقية.'
              : lang === 'zgh'
                ? 'Azul fellak! Aql-iyi wjdeɣ ad k-d-rreɣ seg isefka n tidet.'
                : lang === 'es'
                  ? '¡Hola! Estoy listo para responder con tus datos reales.'
                  : role === 'owner'
                    ? `${L.opening} مرحبا بك. أنا واجد، سولني على الأرباح، الأوراش، الخدامة، الكليان، السلعة، ولا الكيس.`
                    : 'وعليكم السلام! أنا واجد نجاوبك على الأوراش، المهام، والملاحظات.',
      replyLang: lang,
    });
  }

  // General advice check (non-data questions)
  const adviceReply = matchGeneralAdvice(q, lang);
  if (adviceReply) return attachMeta(adviceReply);

  // Action commands (save note, timer, reminder, advance, expense)
  const actionReply = parseActionCommand(trimmed, data, lang, currency, role);
  if (actionReply) return attachMeta(actionReply);

  // Normalize common SpeechRecognition mishears of "السلعة" (e.g., "نصف ساعة" / "الساعة") in stock questions
  const stockMishearAsTime =
    /(السلعه|السالع|نصف\s+ساعة|نص\s+ساعة|شحال\s+(?:بقات?|كاين[ةا]?|عندي)\s+(?:فـ?\s*)?(?:الساعة|ساعة))/i.test(q);

  // Detect ALL intents across the FULL question (multilingual including Amazigh)
  const askGeneralSiteStatus =
    /(شنو\s+(?:طاري|واقع|وقع|كاين)\s+(?:فـ?|في)\s*(?:الشانطي|شانطي)|اش\s+(?:طاري|واقع|وقع)\s+(?:فـ?|في)\s*(?:الشانطي|شانطي)|وش\s+(?:طاري|واقع|وقع)\s+(?:فـ?|في)\s*(?:الشانطي|شانطي)|أشنو\s+(?:طاري|واقع|وقع)\s+(?:فـ?|في)\s*(?:الشانطي|شانطي)|شنو\s+طاري|أخبار\s+الشانطي|ماذا\s+يحدث\s+في\s+الورشة|que\s+se\s+passe|what[' ]?s\s+happening|what\s+is\s+happening)/i.test(
      q
    );
  const askProjectOverview =
    /(شنو\s+واقع\s+فـ?\s*المشروع|تقرير\s+كامل|تقرير\s+شامل|ملخص\s+المشروع|ملخص\s+كامل|حالة\s+المشروع|كلشي\s+فـ?\s*المشروع|situation\s+générale|résumé\s+complet|rapport\s+complet|project\s+overview|full\s+report|summary)/i.test(q);
  const askSiteUpdate =
    /(شنو\s+وقع|أشنو\s+وقع|اش\s+وقع|وش\s+وقع|شنو\s+واقع|أشنو\s+واقع|اش\s+واقع|شنو\s+طرا|شنو\s+طاري|ملاحظة|ملاحظات|يوميات|الشانطي|شانطي|أخبار\s+الورشة|آخر\s+أخبار|qu[' ]?est[\s-]ce\s+qui\s+s[' ]?est\s+passé|what\s+happened|daily\s+notes|site\s+update)/i.test(q);
  const askProfit =
    /(ربح|ربحت|ارباح|أرباح|الأرباح|صافي|bénéfice|benefice|profit|earned|beneficio|rrbh|rbaḥ|rbah)/i.test(q);
  const askBest =
    /(أحسن\s+ورشة|احسن\s+ورشة|أفضل\s+ورشة|افضل\s+ورشة|meilleur\s+chantier|best\s+workshop|best\s+site)/i.test(q);
  const askIncome =
    /(شحال\s+دخلت|مدخول|مداخيل|المداخيل|الإيرادات|إيرادات|الدخل|دخلت\s+اليوم|دخلت\s+هاد\s+الشهر|revenu|revenus|income|revenue|idrimen|lflus)/i.test(q);
  const askExpenses =
    /(مصاريف|المصاريف|المصروفات|مصروف|صرفت|dépense|depense|dépenses|depenses|expense|expenses|spent|lmasruf|lmasarif)/i.test(q);
  const askCaisse =
    /(الكيس|لاكيس|كيس|الصندوق|صندوق|لا\s+كيس|caisse|cashbox|cash)/i.test(q);
  const askDebts =
    /(الديون|ديون|كريدي|دروكري|الدروكري|مورد|موردين|الموردين|التقسيط|تقسيط|شحال\s+عليا|dette|dettes|crédit|fournisseur|droguerie|debt|supplier)/i.test(q);
  const askClientsOwe =
    /(كيتسالوني\s+الكليان|كيتسالوني\s+الزبناء|باقي\s+عند\s+الكليان|باقي\s+عند\s+الزبناء|الزبناء\s+كيتسال|المتبقي\s+لدى\s+العملاء|reste\s+client|clients?\s+owe|client\s+remaining)/i.test(q);
  const askWorkersOwed =
    /(كيتسالو\s+الخدامة|تيتسالو\s+الخدامة|شحال\s+كيتسالو(?:\s|$)|شحال\s+تيتسالو(?:\s|$)|الخدامة\s+شحال|مستحقات\s+العمال|أجرة|صالير|salaire|ouvriers?\s+dû|workers?\s+owed)/i.test(q) ||
    (/(تيتسال|كيتسال|يتسال)(?!وني)/i.test(q) && !askClientsOwe);
  const askWhoWorking =
    /(شكون\s+خدام|شكون\s+اللي\s+خدام|شكون\s+لي\s+خدام|شكون\s+كيخدم|qui\s+travaille|who\s+is\s+working|who[' ]?s\s+working)/i.test(q);
  const askWorkersGeneral =
    /(خدامة|الخدامة|خدام|خدامين|عمال|العمال|عامل|سلف|تسبيق|ouvrier|ouvriers|worker|workers|advance|ixdamen)/i.test(q);
  const askStock =
    stockMishearAsTime ||
    /(سلعة|السلعة|السلعه|ستوك|الستوك|مخزون|المخزون|سطل|سطولة|قربات|قرب\s+يسالي|ناقص|stock|matériel|materiel|inventory|materials?)/i.test(q);
  const askOnlyLowStock =
    /(قربات|قرب\s+يسالي|ناقص|سالات|faible|low|manque)/i.test(q);
  const askClientsList =
    /(لائحة\s+الزبناء|قائمة\s+الزبناء|العملاء|الكليان|الزبناء|زبون|clients?|customers?)/i.test(q) && !askClientsOwe;
  const askWorkshopsList =
    /(شحال\s+(?:عندي\s+)?من\s+(?:ورشة|ورش|اوراش|أوراش)|الورشات|الأوراش|اوراش|أوراش|كم\s+عدد\s+الورش|الورش|الورشة|chantiers?|workshops?|sites?|awrach)/i.test(q);
  const askTimers =
    !stockMishearAsTime && /(كرونو|الكرونو|مؤقت|المؤقتات|chrono|timer)/i.test(q);
  const askInvoices =
    /(دوفي|ديفي|فاتورة|فواتير|الفواتير|devis|facture|factures|quotes?|invoices?)/i.test(q);
  const askReminders =
    /(تذكير|تذكيرات|موعد|مواعيد|rappel|rappels|reminder|reminders)/i.test(q);
  const askCalendar =
    /(تقويم|جدول|تعارض|تداخل|calendrier|conflit|calendar|conflict)/i.test(q);
  const askTodayOnly = /(اليوم|دابا|دبا|aujourd|today|now|assa)/i.test(q);

  // Strict Worker Permission Gate
  const isFinancialQuery =
    askProfit || askIncome || askExpenses || askCaisse || askDebts || askClientsOwe || askWorkersOwed || askInvoices;
  if (role === 'worker' && isFinancialQuery) {
    return attachMeta({
      reply:
        lang === 'fr'
          ? 'Ces données financières (prix, bénéfices, salaires, dettes, caisse) sont réservées au propriétaire.'
          : lang === 'en'
            ? 'Financial data (prices, profits, salaries, debts, cashbox) is restricted to the owner.'
            : lang === 'ar'
              ? 'هذه المعلومات المالية (الأسعار، الأرباح، الرواتب، الديون، والصندوق) خاصة بالمالك فقط.'
              : lang === 'zgh'
                ? 'Isefka n idrimen (rrbeḥ, lmasarif, amurwas, tasenduq) ẓlin s bab n twuri kan.'
                : lang === 'es'
                  ? 'Los datos financieros (precios, beneficios, salarios, deudas, caja) son solo para el propietario.'
                  : 'هاد المعلومات (الأثمنة، الأرباح، الصالير، الديون، والكيس) خاصة غير بالمالك (سيدي الحاج). كخدام تقدر تسول غير على الأوراش، المهام، الملاحظات، والكميات ديال السلعة.',
      replyLang: lang,
      sourceLabel: formatSourceLine(new Set([L.defaultSource]), lang, todayISO()),
    });
  }

  const fin = computeFinances(data, nowMs);
  const wsTitleById = new Map<string, string>();
  data.workshops.forEach((w) => wsTitleById.set(w.id, w.title));

  const matchedWorkshops = findMatchingWorkshops(trimmed, fin.activeWorkshops);
  const matchedWorkers = fin.workersRows
    .map((r) => r.worker)
    .filter((w) => {
      const full = normalize(w.name);
      const first = full.split(' ')[0] || '';
      return (full.length >= 3 && q.includes(full)) || (first.length >= 4 && q.includes(first));
    });

  const sections: string[] = [];
  const cards: AICard[] = [];
  const sources = new Set<string>();
  const pushCard = (card: AICard) => {
    if (cards.length < 6 && !cards.some((c) => c.label === card.label)) {
      cards.push(card);
    }
  };
  let briefingsDone = false;

  // 1) Full Project Overview OR general "شنو طاري في الشانطي؟" (all workshops + stock + workers + income + expenses)
  const isFullSiteReport = askProjectOverview || (askGeneralSiteStatus && matchedWorkshops.length === 0);
  if (isFullSiteReport) {
    addSource(sources, L.activeWorkshops);
    addSource(sources, L.stockItems);
    addSource(sources, L.workersCount);
    if (role === 'owner') {
      addSource(sources, L.expenses);
      addSource(sources, L.caisse);
    }

    if (role === 'owner') {
      pushCard({ label: mixTerm(lang, secondaryLang, 'workshops'), value: `${fin.activeWorkshops.length}`, tone: 'default' });
      pushCard({ label: mixTerm(lang, secondaryLang, 'income'), value: fmtMoney(fin.totalCollectedIncome, currency, lang), tone: 'good' });
      pushCard({ label: mixTerm(lang, secondaryLang, 'expenses'), value: fmtMoney(fin.totalExpenses, currency, lang), tone: 'bad' });
      pushCard({ label: mixTerm(lang, secondaryLang, 'profit'), value: fmtMoney(fin.totalNetProfit, currency, lang), tone: fin.totalNetProfit >= 0 ? 'good' : 'bad' });
      pushCard({ label: mixTerm(lang, secondaryLang, 'stockItems'), value: `${data.stockItems.length}`, tone: 'default' });
      pushCard({ label: mixTerm(lang, secondaryLang, 'workersOwed'), value: fmtMoney(fin.totalWorkersOwed, currency, lang), tone: fin.totalWorkersOwed > 0 ? 'warn' : 'good' });

      sections.push([
        L.projectSummary,
        `- ${L.activeWorkshops} : ${fin.activeWorkshops.length}`,
        `- ${mixTerm(lang, secondaryLang, 'income')} : ${fmtMoney(fin.totalCollectedIncome, currency, lang)}`,
        `- ${mixTerm(lang, secondaryLang, 'expenses')} : ${fmtMoney(fin.totalExpenses, currency, lang)} (${fin.activeExpenses.length} ${L.opsUnit})`,
        `- ${mixTerm(lang, secondaryLang, 'profit')} : ${fmtMoney(fin.totalNetProfit, currency, lang)}`,
        `- ${mixTerm(lang, secondaryLang, 'caisse')} : ${fmtMoney(fin.caisseBalance, currency, lang)}`,
        `- ${mixTerm(lang, secondaryLang, 'suppliersDebt')} : ${fmtMoney(fin.totalSupplierDebt, currency, lang)}`,
        `- ${mixTerm(lang, secondaryLang, 'clientsOwe')} : ${fmtMoney(fin.totalClientsOwe, currency, lang)}`,
        `- ${mixTerm(lang, secondaryLang, 'workersOwed')} : ${fmtMoney(fin.totalWorkersOwed, currency, lang)}`,
      ].join('\n'));
    }

    // All active workshops (not just one)
    sections.push([
      L.workshopsActiveHeader(fin.activeWorkshops.length),
      ...fin.activeWorkshops.map((w) => {
        const pf = getWorkshopProfit(w, fin.activeExpenses);
        const prog = getWorkshopProgress(w.checklist).overall;
        const latestNote = (w.dailyNotes || []).slice().sort((a, b) => b.date.localeCompare(a.date))[0];
        const noteSnippet = latestNote ? ` — «${latestNote.text}»` : '';
        if (role !== 'owner') {
          return `- ${w.title} [${statusLabel(w.status, lang)}] (${prog}%)${noteSnippet}`;
        }
        return `- ${w.title} [${statusLabel(w.status, lang)}] (${prog}% | ${L.income} ${fmtMoney(w.paidAmount, currency, lang)} | ${L.expenses} ${fmtMoney(pf.totalExpenses, currency, lang)} | ${L.profit} ${fmtMoney(pf.realProfit, currency, lang)})${noteSnippet}`;
      }),
    ].join('\n'));

    // Full stock list (name + remaining qty + low/ok status)
    sections.push(buildStockBlock(data, lang, currency, role, false));

    // All active workers
    const runningEntries = data.timeEntries.filter((te) => te.status === 'running');
    sections.push([
      L.workersActiveHeader(fin.workersRows.length),
      ...fin.workersRows.map((r) => {
        const sites = getWorkerSites(r.worker.id, data, fin.activeWorkshops, wsTitleById).join(', ') || '-';
        const isRun = runningEntries.some((te) => te.personId === r.worker.id) ? ` (${L.workingNow})` : '';
        if (role !== 'owner') {
          return `- ${r.worker.name}${isRun} : ${r.stats.totalHours} ${L.hours} | ${sites}`;
        }
        return `- ${r.worker.name}${isRun} : ${r.stats.remaining > 0 ? `${L.owes} ${fmtMoney(r.stats.remaining, currency, lang)}` : L.paidOff} | ${r.stats.totalHours} ${L.hours} | ${sites}`;
      }),
    ].join('\n'));

    briefingsDone = true;
  }

  // 2) Profit
  if ((askProfit || askBest) && !askProjectOverview && role === 'owner') {
    addSource(sources, L.activeWorkshops);
    addSource(sources, L.expenses);

    const best = fin.rankedWorkshops[0];
    pushCard({ label: L.monthProfit, value: fmtMoney(fin.monthProfit, currency, lang), tone: fin.monthProfit >= 0 ? 'good' : 'bad' });
    pushCard({ label: mixTerm(lang, secondaryLang, 'income'), value: fmtMoney(fin.totalCollectedIncome, currency, lang), tone: 'default' });
    pushCard({ label: mixTerm(lang, secondaryLang, 'expenses'), value: fmtMoney(fin.totalExpenses, currency, lang), tone: 'bad' });
    if (best) {
      pushCard({ label: L.bestWorkshop, value: best.w.title, tone: 'good' });
    }

    const lines = [
      `${L.profitMonthHeader(fin.monthPrefix)} : ${fmtMoney(fin.monthProfit, currency, lang)}`,
      `- ${L.monthIncome} : ${fmtMoney(fin.monthCollectedIncome, currency, lang)}`,
      `- ${L.monthExpenses} : ${fmtMoney(fin.monthExpenses, currency, lang)} (${fin.monthExpensesList.length} ${L.opsUnit})`,
    ];
    if (fin.totalCollectedIncome !== fin.monthCollectedIncome || fin.totalExpenses !== fin.monthExpenses) {
      lines.push(`- ${L.totalAllProfitNote} : ${fmtMoney(fin.totalNetProfit, currency, lang)} (${fmtMoney(fin.totalCollectedIncome, currency, lang)} - ${fmtMoney(fin.totalExpenses, currency, lang)})`);
    }
    if (best) {
      lines.push(`- ${L.bestWorkshop} : ${best.w.title} (${fmtMoney(best.pf.realProfit, currency, lang)})`);
    }
    sections.push(lines.join('\n'));
  }

  // 3) Income
  if (askIncome && !askProfit && !askProjectOverview && role === 'owner') {
    addSource(sources, L.activeWorkshops);
    addSource(sources, L.invoicesTitle);

    if (askTodayOnly) {
      pushCard({ label: L.todayInvoiceIncome, value: fmtMoney(fin.todayInvoicesPaid, currency, lang), tone: fin.todayInvoicesPaid > 0 ? 'good' : 'warn' });
      pushCard({ label: mixTerm(lang, secondaryLang, 'income'), value: fmtMoney(fin.totalCollectedIncome, currency, lang), tone: 'default' });
      if (fin.todayInvoicesPaid > 0) {
        sections.push(`${L.todayInvoiceIncome} (${fin.todayStr}) : ${fmtMoney(fin.todayInvoicesPaid, currency, lang)}.`);
      } else {
        sections.push(
          `${L.todayNoInvoice}\n- ${L.totalIncome} : ${fmtMoney(fin.totalCollectedIncome, currency, lang)}\n` +
            fin.activeWorkshops.map((w) => `  • ${w.title}: ${fmtMoney(w.paidAmount, currency, lang)} (${L.ofTotal} ${fmtMoney(w.agreedPrice, currency, lang)})`).join('\n')
        );
      }
    } else {
      pushCard({ label: L.monthIncome, value: fmtMoney(fin.monthCollectedIncome, currency, lang), tone: 'good' });
      pushCard({ label: mixTerm(lang, secondaryLang, 'clientsOwe'), value: fmtMoney(fin.totalClientsOwe, currency, lang), tone: 'warn' });
      sections.push([
        `${L.incomeMonthHeader(fin.monthPrefix)} : ${fmtMoney(fin.monthCollectedIncome, currency, lang)}`,
        `- ${L.totalIncome} : ${fmtMoney(fin.totalCollectedIncome, currency, lang)}`,
        ...fin.activeWorkshops.map((w) => `  • ${w.title}: ${fmtMoney(w.paidAmount, currency, lang)} (${L.ofTotal} ${fmtMoney(w.agreedPrice, currency, lang)})`),
      ].join('\n'));
    }
  }

  // 4) Cashbox / Caisse
  if (askCaisse && !askProjectOverview && role === 'owner') {
    addSource(sources, L.caisse);
    addSource(sources, L.activeWorkshops);
    addSource(sources, L.expenses);

    pushCard({ label: mixTerm(lang, secondaryLang, 'caisse'), value: fmtMoney(fin.caisseBalance, currency, lang), tone: fin.caisseBalance >= 0 ? 'good' : 'bad' });
    pushCard({ label: mixTerm(lang, secondaryLang, 'income'), value: fmtMoney(fin.totalCollectedIncome, currency, lang), tone: 'good' });
    pushCard({ label: mixTerm(lang, secondaryLang, 'expenses'), value: fmtMoney(fin.boxExpenses + fin.totalCashSupplierOut, currency, lang), tone: 'bad' });

    sections.push([
      `${L.caisseHeader} : ${fmtMoney(fin.caisseBalance, currency, lang)}`,
      `- ${L.totalIncome} : +${fmtMoney(fin.totalCollectedIncome, currency, lang)}`,
      `- ${L.boxExpenses} : -${fmtMoney(fin.boxExpenses, currency, lang)}`,
      `- ${L.cashSuppliersOut} : -${fmtMoney(fin.totalCashSupplierOut, currency, lang)}`,
    ].join('\n'));
  }

  // 5) Site update / daily notes
  if ((askSiteUpdate || matchedWorkshops.length > 0) && !briefingsDone) {
    addSource(sources, L.activeWorkshops);
    addSource(sources, L.stockItems);
    addSource(sources, L.workersCount);

    const targets =
      matchedWorkshops.length > 0
        ? matchedWorkshops
        : fin.activeWorkshops.filter((w) => (w.dailyNotes || []).some((n) => n.date === fin.todayStr));

    const alsoAskedOther = askStock || askWhoWorking || askWorkersGeneral || askExpenses || askProfit;

    if (targets.length === 0 && askSiteUpdate) {
      if (!alsoAskedOther) {
        return buildMissingReply(
          lang,
          fin,
          currency,
          role,
          data,
          L.noNoteToday(fin.todayStr),
          secondaryLang,
          langInfo.label
        );
      }
      const inProg = fin.activeWorkshops.filter((w) => w.status === 'in_progress');
      (inProg.length > 0 ? inProg : fin.activeWorkshops.slice(0, 1)).forEach((w) => {
        sections.push(buildWorkshopBriefing(w, data, lang, currency, nowMs, fin.todayStr, role));
      });
      briefingsDone = true;
    } else if (targets.length > 0) {
      for (const w of targets) {
        const hasTodayNote = (w.dailyNotes || []).some((n) => n.date === fin.todayStr);
        if (askSiteUpdate && !hasTodayNote && !alsoAskedOther && matchedWorkshops.length === 1) {
          return attachMeta({
            reply: `${L.opening} ${L.noNoteWorkshop(w.title, fin.todayStr)}\n\n${L.closing}`,
            replyLang: lang,
            sourceLabel: formatSourceLine(sources, lang, fin.todayStr),
          });
        }
        sections.push(buildWorkshopBriefing(w, data, lang, currency, nowMs, fin.todayStr, role));
      }
      briefingsDone = true;
    }
  }

  // 6) Expenses
  if (askExpenses && !briefingsDone && !askProfit && !askProjectOverview && role === 'owner') {
    addSource(sources, L.expenses);
    const byCat = new Map<string, number>();
    for (const e of fin.activeExpenses) {
      byCat.set(e.category, (byCat.get(e.category) || 0) + e.amount);
    }
    const topCats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
    pushCard({ label: mixTerm(lang, secondaryLang, 'expenses'), value: fmtMoney(fin.totalExpenses, currency, lang), tone: 'bad' });
    pushCard({ label: L.monthExpenses, value: fmtMoney(fin.monthExpenses, currency, lang), tone: 'warn' });

    sections.push([
      `${L.expensesHeader} : ${fmtMoney(fin.totalExpenses, currency, lang)} (${fin.activeExpenses.length} ${L.opsUnit})`,
      ...topCats.map(([cat, amt]) => `- ${cat} : ${fmtMoney(amt, currency, lang)}`),
      L.details,
      ...fin.activeExpenses
        .slice(0, 10)
        .map((e) => `  • ${e.date} — ${e.note || e.category}: ${fmtMoney(e.amount, currency, lang)} (${wsTitleById.get(e.workshopId) || '-'})`),
    ].join('\n'));
  }

  // 7) Supplier debts
  if (askDebts && !askProjectOverview && role === 'owner') {
    addSource(sources, L.suppliersDebt);
    pushCard({ label: mixTerm(lang, secondaryLang, 'suppliersDebt'), value: fmtMoney(fin.totalSupplierDebt, currency, lang), tone: fin.totalSupplierDebt > 0 ? 'bad' : 'good' });
    pushCard({ label: L.suppliersCount, value: `${fin.droguerieRows.length}`, tone: 'default' });

    sections.push([
      `${L.debtsHeader} : ${fmtMoney(fin.totalSupplierDebt, currency, lang)}`,
      ...fin.droguerieRows.map(
        (r) =>
          `- ${r.d.name} : ${L.purchased} ${fmtMoney(r.bal.totalPurchased, currency, lang)} | ${L.paid} ${fmtMoney(r.bal.totalPaid, currency, lang)} | ${L.remaining}: ${fmtMoney(r.bal.balance, currency, lang)}`
      ),
    ].join('\n'));
  }

  // 8) Clients owe
  if (askClientsOwe && !askProjectOverview && role === 'owner') {
    addSource(sources, L.clientsTitle);
    addSource(sources, L.activeWorkshops);
    pushCard({ label: mixTerm(lang, secondaryLang, 'clientsOwe'), value: fmtMoney(fin.totalClientsOwe, currency, lang), tone: fin.totalClientsOwe > 0 ? 'warn' : 'good' });
    pushCard({ label: L.clientsTitle, value: `${fin.clientOwingWorkshops.length}`, tone: 'default' });

    if (fin.clientOwingWorkshops.length === 0) {
      sections.push(L.noClientsOwe);
    } else {
      sections.push([
        `${L.clientsOweHeader} : ${fmtMoney(fin.totalClientsOwe, currency, lang)}`,
        ...fin.clientOwingWorkshops.map(
          (x) => `- ${x.w.clientName} (${x.w.title}) : ${L.remaining} ${fmtMoney(x.pf.clientRemaining, currency, lang)} (${L.paid} ${fmtMoney(x.w.paidAmount, currency, lang)} ${L.ofTotal} ${fmtMoney(x.w.agreedPrice, currency, lang)})`
        ),
      ].join('\n'));
    }
  }

  // 9) Workers
  if (matchedWorkers.length > 0) {
    addSource(sources, L.workersCount);
    for (const wk of matchedWorkers) {
      const st = getWorkerStats(wk, data.timeEntries, data.advances, nowMs);
      const sites = getWorkerSites(wk.id, data, fin.activeWorkshops, wsTitleById).join(', ') || L.notSpecified;
      if (role === 'owner') {
        pushCard({ label: wk.name, value: st.remaining > 0 ? `${L.owes} ${fmtMoney(st.remaining, currency, lang)}` : L.paidOff, tone: st.remaining > 0 ? 'warn' : 'good' });
        sections.push([
          `${L.workerLabel} : ${wk.name}${wk.phone ? ` (${wk.phone})` : ''}`,
          `- ${L.worked} : ${st.totalHours} ${L.hours} (${st.totalDays} ${L.days})`,
          `- ${L.earned} : ${fmtMoney(st.earned, currency, lang)} | ${L.paid} : ${fmtMoney(st.totalPaid, currency, lang)}`,
          `- ${L.remaining} : ${st.remaining > 0 ? `${L.owes} ${fmtMoney(st.remaining, currency, lang)}` : L.paidOff}`,
          `- ${L.location} : ${sites}`,
        ].join('\n'));
      } else {
        sections.push([
          `${L.workerLabel} : ${wk.name}`,
          `- ${L.worked} : ${st.totalHours} ${L.hours} (${st.totalDays} ${L.days})`,
          `- ${L.location} : ${sites}`,
        ].join('\n'));
      }
    }
  } else if (askWorkersOwed && role === 'owner') {
    addSource(sources, L.workersCount);
    pushCard({ label: mixTerm(lang, secondaryLang, 'workersOwed'), value: fmtMoney(fin.totalWorkersOwed, currency, lang), tone: fin.totalWorkersOwed > 0 ? 'warn' : 'good' });
    pushCard({ label: L.workersCount, value: `${fin.workersRows.length}`, tone: 'default' });

    if (fin.workersRows.length === 0) {
      sections.push(L.noWorkers);
    } else {
      sections.push([
        `${L.workersOwedHeader} : ${fmtMoney(fin.totalWorkersOwed, currency, lang)}`,
        ...fin.workersRows.map((r) => {
          const sites = getWorkerSites(r.worker.id, data, fin.activeWorkshops, wsTitleById).join(', ') || '-';
          const bal =
            r.stats.remaining > 0
              ? `${L.owes} ${fmtMoney(r.stats.remaining, currency, lang)}`
              : `${L.paidOff} (${fmtMoney(r.stats.remaining, currency, lang)})`;
          return `- ${r.worker.name} : ${bal} | ${r.stats.totalHours} ${L.hours} | ${sites}`;
        }),
      ].join('\n'));
    }
  } else if ((askWhoWorking || askWorkersGeneral) && !briefingsDone) {
    addSource(sources, L.workersCount);
    const running = data.timeEntries.filter((te) => te.status === 'running');
    if (askWhoWorking && !askWorkersGeneral) {
      sections.push(
        running.length > 0
          ? [`${L.runningWorkers} (${running.length}):`, ...running.map((te) => `- ${te.personName} — ${wsTitleById.get(te.workshopId) || '-'}`)].join('\n')
          : L.noRunningWorkers
      );
    } else {
      sections.push([
        L.workersActiveHeader(fin.workersRows.length),
        ...fin.workersRows.map((r) => {
          const sites = getWorkerSites(r.worker.id, data, fin.activeWorkshops, wsTitleById).join(', ') || '-';
          const isRun = running.some((te) => te.personId === r.worker.id) ? ` (${L.workingNow})` : '';
          if (role !== 'owner') {
            return `- ${r.worker.name}${isRun} : ${r.stats.totalHours} ${L.hours} | ${sites}`;
          }
          return `- ${r.worker.name}${isRun} : ${r.stats.remaining > 0 ? `${L.owes} ${fmtMoney(r.stats.remaining, currency, lang)}` : L.paidOff} | ${r.stats.totalHours} ${L.hours} | ${sites}`;
        }),
      ].join('\n'));
    }
  }

  // 10) Stock / Materials (always return full list when not already included by full site report)
  if (askStock && !isFullSiteReport) {
    addSource(sources, L.stockItems);
    const lowCount = data.stockItems.filter((s) => s.quantity <= s.minThreshold).length;
    pushCard({ label: mixTerm(lang, secondaryLang, 'stockItems'), value: `${data.stockItems.length}`, tone: 'default' });
    pushCard({ label: L.lowStock, value: `${lowCount}`, tone: lowCount > 0 ? 'warn' : 'good' });
    sections.push(buildStockBlock(data, lang, currency, role, false));
  }

  // 11) Workshops list / count
  if (askWorkshopsList && !briefingsDone) {
    addSource(sources, L.activeWorkshops);
    pushCard({ label: mixTerm(lang, secondaryLang, 'workshops'), value: `${fin.activeWorkshops.length}`, tone: 'default' });
    sections.push([
      L.workshopsActiveHeader(fin.activeWorkshops.length),
      ...fin.activeWorkshops.map((w) => {
        const pf = getWorkshopProfit(w, fin.activeExpenses);
        const prog = getWorkshopProgress(w.checklist).overall;
        if (role !== 'owner') {
          return `- ${w.title} — ${statusLabel(w.status, lang)} (${prog}%)`;
        }
        return `- ${w.title} — ${statusLabel(w.status, lang)} (${prog}% | ${L.profit} ${fmtMoney(pf.realProfit, currency, lang)})`;
      }),
    ].join('\n'));
  }

  // 12) Clients list
  if (askClientsList) {
    addSource(sources, L.clientsTitle);
    sections.push([
      `${L.clientsTitle} (${data.clients.length}) :`,
      ...data.clients.map((c) => `- ${c.name}${c.phone ? ` (${c.phone})` : ''}${c.city ? ` — ${c.city}` : ''}`),
    ].join('\n'));
  }

  // 13) Invoices / Quotes
  if (askInvoices && role === 'owner') {
    addSource(sources, L.invoicesTitle);
    sections.push([
      `${L.invoicesTitle} (${data.invoices.length}) :`,
      ...data.invoices.map(
        (i) => `- ${i.number} — ${i.clientName}: ${fmtMoney(i.totalAmount, currency, lang)} (${L.remaining} ${fmtMoney(i.remainingAmount, currency, lang)})`
      ),
    ].join('\n'));
  }

  // 14) Timers
  if (askTimers && !briefingsDone) {
    addSource(sources, L.runningTimers);
    const running = data.timeEntries.filter((te) => te.status !== 'stopped');
    sections.push(
      running.length > 0
        ? [`${L.runningTimers} (${running.length}):`, ...running.map((te) => `- ${te.personName} — ${wsTitleById.get(te.workshopId) || '-'}`)].join('\n')
        : L.noRunningTimers
    );
  }

  // 15) Reminders
  if (askReminders) {
    addSource(sources, L.remindersTitle);
    const pending = data.reminders.filter((r) => !r.done);
    sections.push(
      pending.length > 0
        ? [`${L.remindersTitle} (${pending.length}):`, ...pending.map((r) => `- ${r.date} — ${r.text}`)].join('\n')
        : L.noReminders
    );
  }

  // 16) Calendar conflicts
  if (askCalendar) {
    addSource(sources, L.conflictsTitle);
    const conflicts = findCalendarConflicts(fin.activeWorkshops);
    sections.push(
      conflicts.length === 0
        ? `${L.noConflicts} (${fin.activeWorkshops.length} ${L.workshops}).`
        : [`${L.conflictsTitle} (${conflicts.length}):`, ...conflicts.map((c) => `- ${c.date}: ${c.workshops.map((w) => w.title).join(' / ')}`)].join('\n')
    );
  }

  const uniqueSections = [...new Set(sections.map((s) => s.trim()).filter(Boolean))];
  if (uniqueSections.length === 0) {
    return buildMissingReply(lang, fin, currency, role, data, undefined, secondaryLang, langInfo.label);
  }

  return attachMeta({
    reply: `${L.opening}\n\n${uniqueSections.join('\n\n')}\n\n${L.closing}`,
    replyLang: lang,
    cards: cards.length > 0 ? cards : undefined,
    sourceLabel: formatSourceLine(sources, lang, fin.todayStr),
  });
}
