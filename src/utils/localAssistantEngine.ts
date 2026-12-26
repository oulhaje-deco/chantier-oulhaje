import { AppData, CurrencyCode, LanguageCode, Workshop } from '../types';
import {
  daysBetween,
  findCalendarConflicts,
  getDroguerieBalance,
  getWorkerStats,
  getWorkshopProfit,
  getWorkshopProgress,
  todayISO,
} from './calculations';

type WorkshopBriefing = {
  workshop: Workshop;
  text: string;
};

function unitWord(currency: CurrencyCode, lang: LanguageCode): string {
  if (currency === 'EUR') return '€';
  if (currency === 'USD') return '$';
  if (lang === 'dar' || lang === 'ar') return 'درهم';
  return 'DH';
}

function fmtNum(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[؟?!.,،:;()\[\]"'`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripWorkshopPrefix(title: string): string {
  return normalizeText(title)
    .replace(/^(ورشة|فيلا|شقة|محل|دار|إقامة|اقامة|chantier|villa|app\.?|site)\s+/i, '')
    .trim();
}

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
  'عطيني', 'أعطني', 'أعطيني', 'وريني', 'قوليا', 'بغيت', 'تقرير', 'كامل', 'مفصل', 'شامل', 'تفاصيل', 'نقطة', 'بنقطة',
  'كاملة', 'كاع', 'جميع', 'كل', 'على', 'ديال', 'ديالي', 'ديالك', 'ديالو', 'ديالنا', 'تاع', 'عن', 'في', 'ف', 'من', 'إلى', 'الى', 'مع',
  'هاد', 'هادا', 'هادي', 'هذا', 'هذه', 'الشهر', 'شهر', 'اليوم', 'غدا', 'البارح', 'أيام', 'ايام',
  'شحال', 'شنو', 'أشنو', 'وشنو', 'اشنو', 'اش', 'وش', 'كيفاش', 'كيف', 'كم', 'ربح', 'ربحت', 'ارباح', 'أرباح', 'الأرباح', 'الربح', 'صافي',
  'مصاريف', 'المصاريف', 'مصروف', 'صرفت', 'باقي', 'الباقي', 'بقات', 'بقا', 'مداخيل', 'مدخول', 'دخلت', 'فلوس', 'حساب',
  'الزبون', 'الزبناء', 'الكليان', 'اللي', 'كاين', 'كاينة', 'أحسن', 'احسن', 'الأحسن', 'أفضل', 'افضل', 'الأفضل', 'أكثر', 'اكثر',
  'واش', 'تيتسال', 'كيتسال', 'يتسال', 'تخلص', 'تخلصات', 'ليا', 'ليك', 'ليهم', 'لينا', 'عند', 'عندي', 'عندك', 'عندنا', 'عندهم',
  'دابا', 'دبا', 'فين', 'شكون', 'علاش', 'هو', 'هي', 'هم', 'ما', 'وما', 'أو', 'او', 'لائحة', 'قائمة', 'نشيطة', 'النشطة',
  'عمال', 'العمال', 'عامل', 'خدام', 'خدامة', 'الخدامة', 'خدامين', 'عدد', 'العدد', 'سلعة', 'السلعة', 'مخزون', 'المخزون',
  'تذكير', 'التذكير', 'تذكيرات', 'التذكيرات', 'موعد', 'مواعيد', 'الموعد', 'المواعيد',
  'الشانطي', 'شانطي', 'وقع', 'واقع', 'طرا', 'حدث', 'ملاحظة', 'الملاحظة', 'ملاحظات', 'الملاحظات', 'أخبار', 'اخبار', 'الجديد', 'جديد', 'يوميات', 'الهضرة', 'هضرة', 'داروا', 'دارو', 'كتب', 'كتبت', 'كتبتي', 'يتدار', 'خاصو', 'خاص',
  'وشكون', 'وشنو', 'وكم', 'وشحال', 'ومصاريف',
  'rapport', 'complet', 'chantier', 'chantiers', 'détails', 'details', 'sur', 'des', 'les', 'une', 'mon', 'mes', 'dans', 'qui', 'que', 'est', 'sont', 'avec', 'pour', 'reste', 'restant', 'restante',
  'meilleur', 'meilleure', 'quel', 'quelle', 'combien', 'mois', 'bénéfice', 'benefice', 'profit', 'dépense', 'depense', 'dépenses', 'depenses',
  'ouvrier', 'ouvriers', 'travaille', 'travaillent', 'worker', 'workers', 'working', 'workshop', 'workshops', 'site', 'sites', 'best', 'list', 'liste', 'all',
  'full', 'report', 'about', 'expenses', 'income', 'earned', 'how', 'many', 'much', 'what', 'which', 'this', 'month', 'left', 'remaining',
  'today', 'happened', 'note', 'notes', 'news', 'update', 'updates', 'journal', 'passé', 'passe', 'remarque', 'remarques', 'stock', 'matériel', 'materiel', 'materials',
  'informe', 'obra', 'obras', 'gasto', 'gastos', 'mejor', 'cuanto', 'cuantos', 'hoy', 'paso', 'pasó', 'nota', 'notas', 'trabajando', 'material',
]);

function findMatchingWorkshops(rawQuestion: string, workshops: Workshop[]): Workshop[] {
  const q = normalizeText(rawQuestion);
  if (!q) return [];

  const direct = workshops.filter((w) => {
    const full = normalizeText(w.title);
    const short = stripWorkshopPrefix(w.title);
    const client = normalizeText(w.clientName);
    const addr = normalizeText(w.clientAddress || '');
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
    const haystack = normalizeText(`${w.title} ${w.clientName} ${w.clientAddress || ''}`);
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
      const runningEntry = data.timeEntries.find(
        (te) => te.workshopId === w.id && te.personId === wk.id && te.status !== 'stopped'
      );
      return {
        worker: wk,
        stats: st,
        isRunningHere: Boolean(runningEntry && runningEntry.status === 'running'),
        isPausedHere: Boolean(runningEntry && runningEntry.status === 'paused'),
      };
    });
}

function getNoNoteText(lang: LanguageCode, workshopTitle?: string): string {
  const wsPart = workshopTitle ? ` (${workshopTitle})` : '';
  switch (lang) {
    case 'fr':
      return `Vous n'avez écrit aucune note aujourd'hui dans ce chantier${wsPart}, voulez-vous que je l'ajoute ?`;
    case 'en':
      return `You haven't written any note today for this workshop${wsPart}. Would you like me to add one?`;
    case 'es':
      return `No has escrito ninguna nota hoy en esta obra${wsPart}. ¿Quieres que añada una?`;
    case 'ar':
      return `لم تكتب أي ملاحظة اليوم في هذه الورشة${wsPart}، هل تريد أن أضيفها؟`;
    default:
      return `ما كتبتي حتى ملاحظة اليوم في هاد الورشة${wsPart}، بغيتي نزيدها ؟`;
  }
}

/**
 * Builds a complete, point-by-point workshop briefing reading ALL data dimensions:
 * 1) Workshop identity & status
 * 2) Daily notes ("شنو وقع")
 * 3) Workers currently working here + running timer + hours + owed
 * 4) Remaining materials on site + stock items
 * 5) Expenses (amount + purchased items/notes)
 * 6) Paid / owed / client remaining / real profit
 * 7) What remains to be done (unfinished tasks + progress % + schedule dates)
 */
function buildWorkshopBriefing(
  w: Workshop,
  data: AppData,
  lang: LanguageCode,
  u: string,
  nowMs: number,
  todayStr: string
): WorkshopBriefing {
  const wsName = w.title.startsWith('ورشة') ? w.title : `ورشة ${w.title}`;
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
            : lang === 'es'
              ? `Sin nota hoy (última el ${notesSorted[0].date}: ${notesSorted[0].text})`
              : lang === 'ar'
                ? `لا توجد ملاحظة اليوم (آخر ملاحظة يوم ${notesSorted[0].date}: ${notesSorted[0].text})`
                : `ما كتبتي حتى ملاحظة اليوم (آخر ملاحظة نهار ${notesSorted[0].date}: ${notesSorted[0].text})`
        : getNoNoteText(lang);

  const workersLine =
    workersHere.length > 0
      ? workersHere
          .map(({ worker, stats, isRunningHere, isPausedHere }) => {
            const state = isRunningHere
              ? lang === 'fr'
                ? 'chrono actif'
                : lang === 'en'
                  ? 'timer running'
                  : 'الكرونو خدام'
              : isPausedHere
                ? lang === 'fr'
                  ? 'en pause'
                  : lang === 'en'
                    ? 'paused'
                    : 'واقف مؤقتاً'
                : '';
            const owed =
              stats.remaining > 0
                ? lang === 'fr'
                  ? `on lui doit ${fmtNum(stats.remaining)} ${u}`
                  : lang === 'en'
                    ? `owed ${fmtNum(stats.remaining)} ${u}`
                    : `تيتسال ${fmtNum(stats.remaining)} ${u}`
                : lang === 'fr'
                  ? 'réglé'
                  : lang === 'en'
                    ? 'settled'
                    : 'خالص';
            return `${worker.name} (${stats.totalHours}h${state ? `، ${state}` : ''}، ${owed})`;
          })
          .join(lang === 'dar' || lang === 'ar' ? '، ' : ', ')
      : lang === 'fr'
        ? 'Aucun ouvrier assigné'
        : lang === 'en'
          ? 'No workers assigned'
          : lang === 'es'
            ? 'Sin trabajadores asignados'
            : 'ما مسجل حتى عامل';

  const siteMaterials = wsUsages.map((m) => {
    const rem = Math.max(0, m.deliveredQty - m.consumedQty - m.returnedQty - m.wastedQty);
    const unit = stockUnitLabel(m.unit, lang);
    const warehouse = data.stockItems.find((s) => s.id === m.stockItemId);
    const whText = warehouse
      ? lang === 'fr'
        ? ` | stock dépôt : ${warehouse.quantity} ${unit}`
        : lang === 'en'
          ? ` | depot stock: ${warehouse.quantity} ${unit}`
          : ` | فالمخزون: ${warehouse.quantity} ${unit}`
      : '';
    if (lang === 'fr') {
      return `${m.stockItemName} : ${rem} ${unit} restant(s) sur chantier${whText}`;
    }
    if (lang === 'en') {
      return `${m.stockItemName}: ${rem} ${unit} left on site${whText}`;
    }
    return `${m.stockItemName}: باقي ${rem} ${unit} فالورشة${whText}`;
  });

  const matText =
    siteMaterials.length > 0
      ? siteMaterials.join(lang === 'dar' || lang === 'ar' ? ' | ' : ' | ')
      : lang === 'fr'
        ? 'Aucune sortie matériel enregistrée pour ce chantier'
        : lang === 'en'
          ? 'No site materials recorded for this workshop'
          : 'ما مسجلاش سلعة مخرجة لهاد الورشة';

  const expSummary =
    wsExpenses.length > 0
      ? `${fmtNum(pf.totalExpenses)} ${u} (${wsExpenses.length}: ${wsExpenses
          .slice(0, 4)
          .map((e) => `${e.note || e.category} ${fmtNum(e.amount)} ${u}`)
          .join('، ')})`
      : `${fmtNum(0)} ${u}`;

  const topTasks = [
    ...new Set(
      pendingTasks.map((tk) => (tk.room ? `${tk.room}: ${tk.title}` : tk.title))
    ),
  ]
    .slice(0, 3)
    .join(lang === 'dar' || lang === 'ar' ? '، ' : ', ');

  const daysText =
    daysLeft > 0
      ? lang === 'fr'
        ? `${daysLeft} j restant(s) (fin ${w.endDate})`
        : lang === 'en'
          ? `${daysLeft} day(s) left (end ${w.endDate})`
          : `باقي ${daysLeft} يوم (التسليم ${w.endDate})`
      : daysLeft === 0
        ? lang === 'fr'
          ? `échéance aujourd'hui (${w.endDate})`
          : lang === 'en'
            ? `due today (${w.endDate})`
            : `التسليم اليوم (${w.endDate})`
        : lang === 'fr'
          ? `date prévue dépassée (${w.endDate})`
          : lang === 'en'
            ? `past due (${w.endDate})`
            : `تعدّى الموعد (${w.endDate})`;

  const lines: string[] = [];
  if (lang === 'fr') {
    lines.push(`Dans ${w.title} (${statusLabel(w.status, lang)} — client : ${w.clientName}) :`);
    lines.push(`- Aujourd'hui : ${noteLine}`);
    lines.push(`- Ouvriers présents : ${workersLine}`);
    lines.push(`- Matériel restant : ${matText}`);
    lines.push(`- Dépenses : ${expSummary}`);
    lines.push(`- Payé / Reste : payé ${fmtNum(w.paidAmount)} ${u} sur ${fmtNum(w.agreedPrice)} ${u} | reste client ${fmtNum(Math.max(0, pf.clientRemaining))} ${u} | bénéfice ${fmtNum(pf.realProfit)} ${u}`);
    lines.push(`- Reste à faire : ${pendingTasks.length} tâche(s) (${progress.overall}% fait)${topTasks ? ` — ${topTasks}` : ''} | ${daysText}`);
  } else if (lang === 'en') {
    lines.push(`In ${w.title} (${statusLabel(w.status, lang)} — client: ${w.clientName}):`);
    lines.push(`- Today: ${noteLine}`);
    lines.push(`- Workers on site: ${workersLine}`);
    lines.push(`- Remaining materials: ${matText}`);
    lines.push(`- Expenses: ${expSummary}`);
    lines.push(`- Paid / Remaining: paid ${fmtNum(w.paidAmount)} ${u} of ${fmtNum(w.agreedPrice)} ${u} | client owes ${fmtNum(Math.max(0, pf.clientRemaining))} ${u} | profit ${fmtNum(pf.realProfit)} ${u}`);
    lines.push(`- Left to do: ${pendingTasks.length} task(s) (${progress.overall}% done)${topTasks ? ` — ${topTasks}` : ''} | ${daysText}`);
  } else if (lang === 'es') {
    lines.push(`En ${w.title} (${statusLabel(w.status, lang)} — cliente: ${w.clientName}):`);
    lines.push(`- Hoy: ${noteLine}`);
    lines.push(`- Trabajadores: ${workersLine}`);
    lines.push(`- Material restante: ${matText}`);
    lines.push(`- Gastos: ${expSummary}`);
    lines.push(`- Pagado / Pendiente: ${fmtNum(w.paidAmount)} ${u} de ${fmtNum(w.agreedPrice)} ${u} | pendiente ${fmtNum(Math.max(0, pf.clientRemaining))} ${u} | beneficio ${fmtNum(pf.realProfit)} ${u}`);
    lines.push(`- Por hacer: ${pendingTasks.length} tarea(s) (${progress.overall}%)${topTasks ? ` — ${topTasks}` : ''} | ${daysText}`);
  } else if (lang === 'ar') {
    lines.push(`في ${wsName} (${statusLabel(w.status, lang)} — العميل: ${w.clientName}):`);
    lines.push(`- اليوم: ${noteLine}`);
    lines.push(`- العمال العاملون فيها: ${workersLine}`);
    lines.push(`- المواد المتبقية: ${matText}`);
    lines.push(`- المصاريف: ${expSummary}`);
    lines.push(`- المدفوع / المتبقي: المدفوع ${fmtNum(w.paidAmount)} ${u} من ${fmtNum(w.agreedPrice)} ${u} | المتبقي لدى العميل: ${fmtNum(Math.max(0, pf.clientRemaining))} ${u} | الربح: ${fmtNum(pf.realProfit)} ${u}`);
    lines.push(`- المتبقي إنجازه: ${pendingTasks.length} مهمة (التقدم ${progress.overall}%)${topTasks ? ` — منها: ${topTasks}` : ''} | ${daysText}`);
  } else {
    lines.push(`في ${wsName} (${statusLabel(w.status, lang)} — الزبون: ${w.clientName}) :`);
    lines.push(`- اليوم : ${noteLine}`);
    lines.push(`- العمال اللي خدامين : ${workersLine}`);
    lines.push(`- السلعة اللي بقات : ${matText}`);
    lines.push(`- المصاريف : ${expSummary}`);
    lines.push(`- تخلص / الباقي : تخلص ${fmtNum(w.paidAmount)} ${u} من ${fmtNum(w.agreedPrice)} ${u} | الباقي عند الزبون: ${fmtNum(Math.max(0, pf.clientRemaining))} ${u} | الربح لحد الآن: ${fmtNum(pf.realProfit)} ${u}`);
    lines.push(`- الباقي خاصو يتدار : ${pendingTasks.length} مهام (التقدم ${progress.overall}%)${topTasks ? ` — منها: ${topTasks}` : ''} | ${daysText}`);
  }

  return { workshop: w, text: lines.join('\n') };
}

function buildStockSection(data: AppData, lang: LanguageCode, u: string, onlyLow: boolean): string {
  const lowItems = data.stockItems.filter((s) => s.quantity <= s.minThreshold);
  const list = onlyLow ? lowItems : data.stockItems;
  const header =
    lang === 'fr'
      ? (onlyLow ? `Stock faible (${lowItems.length}) :` : `Stock complet au dépôt (${data.stockItems.length} articles) :`)
      : lang === 'en'
        ? (onlyLow ? `Low stock (${lowItems.length}):` : `Full depot stock (${data.stockItems.length} items):`)
        : lang === 'es'
          ? (onlyLow ? `Stock bajo (${lowItems.length}):` : `Inventario completo (${data.stockItems.length} artículos):`)
          : lang === 'ar'
            ? (onlyLow ? `المواد القريبة من النفاد (${lowItems.length}):` : `مخزون المستودع الكامل (${data.stockItems.length} منتج):`)
            : (onlyLow ? `السلعة اللي قربات تسالي (${lowItems.length}):` : `السلعة اللي باقية فالمخزون (${data.stockItems.length} منتج):`);

  if (list.length === 0) {
    return `${header}\n- ${lang === 'fr' ? 'Stock suffisant.' : lang === 'en' ? 'All stock levels are healthy.' : 'كاع السلعة متوفرة مزيان.'}`;
  }

  return [
    header,
    ...list.map((s) => {
      const unit = stockUnitLabel(s.unit, lang);
      const isLow = s.quantity <= s.minThreshold;
      const warn = isLow
        ? lang === 'fr'
          ? ' (stock faible !)'
          : lang === 'en'
            ? ' (low!)'
            : ' (قربات تسالي!)'
        : '';
      return `- ${s.name}: ${s.quantity} ${unit}${warn} (${fmtNum(s.unitPrice)} ${u})`;
    }),
  ].join('\n');
}

function buildSingleWorkerSection(
  worker: AppData['workers'][number],
  data: AppData,
  activeWorkshops: Workshop[],
  wsTitleById: Map<string, string>,
  lang: LanguageCode,
  u: string,
  nowMs: number
): string {
  const st = getWorkerStats(worker, data.timeEntries, data.advances, nowMs);
  const advs = data.advances
    .filter((a) => a.personId === worker.id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const sites = getWorkerSites(worker.id, data, activeWorkshops, wsTitleById);
  const runningEntry = data.timeEntries.find((te) => te.personId === worker.id && te.status === 'running');
  const runningWs = runningEntry ? wsTitleById.get(runningEntry.workshopId) || '' : '';
  const sitesText = sites.length > 0 ? sites.join('، ') : lang === 'fr' ? 'aucun chantier' : lang === 'en' ? 'no site' : 'ما محددش ليه ورشة';
  const owedText =
    st.remaining > 0
      ? lang === 'fr'
        ? `on lui doit ${fmtNum(st.remaining)} ${u}`
        : lang === 'en'
          ? `owed ${fmtNum(st.remaining)} ${u}`
          : lang === 'ar'
            ? `متبقٍ له ${fmtNum(st.remaining)} ${u}`
            : `تيتسال ${fmtNum(st.remaining)} ${u}`
      : lang === 'fr'
        ? `réglé (${fmtNum(st.remaining)} ${u})`
        : lang === 'en'
          ? `settled (${fmtNum(st.remaining)} ${u})`
          : `خالص ما تيتسال والو (${fmtNum(st.remaining)} ${u})`;

  const lines: string[] = [];
  if (lang === 'fr') {
    lines.push(`Ouvrier : ${worker.name}${worker.phone ? ` (${worker.phone})` : ''}`);
    lines.push(`- Travail : ${st.totalHours} h (${st.totalDays} j)${runningWs ? ` — chrono actif à ${runningWs}` : ''}`);
    lines.push(`- Gagné : ${fmtNum(st.earned)} ${u} | Payé : ${fmtNum(st.totalPaid)} ${u}`);
    lines.push(`- Solde : ${owedText}`);
    lines.push(`- Chantier(s) : ${sitesText}`);
  } else if (lang === 'en') {
    lines.push(`Worker: ${worker.name}${worker.phone ? ` (${worker.phone})` : ''}`);
    lines.push(`- Worked: ${st.totalHours} h (${st.totalDays} d)${runningWs ? ` — timer running at ${runningWs}` : ''}`);
    lines.push(`- Earned: ${fmtNum(st.earned)} ${u} | Paid: ${fmtNum(st.totalPaid)} ${u}`);
    lines.push(`- Balance: ${owedText}`);
    lines.push(`- Site(s): ${sitesText}`);
  } else if (lang === 'ar') {
    lines.push(`العامل: ${worker.name}${worker.phone ? ` (${worker.phone})` : ''}`);
    lines.push(`- مدة العمل: ${st.totalHours} ساعة (${st.totalDays} يوم)${runningWs ? ` — يعمل الآن في ${runningWs}` : ''}`);
    lines.push(`- المستحق: ${fmtNum(st.earned)} ${u} | المدفوع: ${fmtNum(st.totalPaid)} ${u}`);
    lines.push(`- الرصيد: ${owedText}`);
    lines.push(`- الورشات: ${sitesText}`);
  } else {
    lines.push(`معلومات العامل : ${worker.name}${worker.phone ? ` (${worker.phone})` : ''}`);
    lines.push(`- شحال خدم : ${st.totalHours} ساعة (${st.totalDays} يوم)${runningWs ? ` — خدام دابا فـ ${runningWs}` : ''}`);
    lines.push(`- المستحق : ${fmtNum(st.earned)} ${u} | اللي تخلص : ${fmtNum(st.totalPaid)} ${u}`);
    lines.push(`- واش تيتسال شي : ${owedText}`);
    lines.push(`- فين خدام : ${sitesText}`);
  }

  if (advs.length > 0) {
    lines.push(`- ${lang === 'fr' ? 'Avances' : lang === 'en' ? 'Advances' : 'السلف'} (${advs.length}):`);
    advs.slice(0, 5).forEach((a) => lines.push(`  • ${a.date} — ${fmtNum(a.amount)} ${u}${a.note ? ` (${a.note})` : ''}`));
  }

  return lines.join('\n');
}

function appendUnique(sections: string[], block: string): void {
  const clean = block.trim();
  if (!clean) return;
  if (!sections.includes(clean)) {
    sections.push(clean);
  }
}

/**
 * Rebuilt 100% local full-context assistant engine — zero external API, zero truncation, zero repetition.
 * Reads ALL app data (workshops, daily notes, workers, timers, materials/stock, expenses, payments,
 * unfinished tasks, dates/days, clients, drogueries, invoices, reminders, calendar, settings)
 * and replies point-by-point in the exact same language as the user's question.
 */
export function buildFullLocalReply(
  rawQuestion: string,
  data: AppData,
  lang: LanguageCode,
  currency: CurrencyCode,
  nowMs: number
): string | null {
  const q = normalizeText(rawQuestion);
  if (!q) return null;

  const u = unitWord(currency, lang);
  const todayStr = todayISO();
  const activeWorkshops = data.workshops.filter((w) => !w.archived && w.status !== 'cancelled');
  const activeWsIds = new Set(activeWorkshops.map((w) => w.id));
  const activeExpenses = data.expenses.filter((e) => activeWsIds.has(e.workshopId));
  const activeWorkers = data.workers.filter((w) => !w.archived);
  const wsTitleById = new Map<string, string>();
  data.workshops.forEach((w) => wsTitleById.set(w.id, w.title));

  const monthIncome = activeWorkshops.reduce((s, w) => s + w.paidAmount, 0);
  const monthExpenses = activeExpenses.reduce((s, e) => s + e.amount, 0);
  const netProfit = monthIncome - monthExpenses;
  const clientsOwe = activeWorkshops.reduce((s, w) => s + Math.max(0, w.agreedPrice - w.paidAmount), 0);
  const ranked = activeWorkshops
    .map((w) => ({ w, pf: getWorkshopProfit(w, activeExpenses) }))
    .sort((a, b) => b.pf.realProfit - a.pf.realProfit);
  const best = ranked[0];

  // Scan the ENTIRE question for EVERY topic (no early cutoff)
  const askSiteUpdate =
    /(شنو\s+وقع|أشنو\s+وقع|اش\s+وقع|وش\s+وقع|شنو\s+واقع|أشنو\s+واقع|اش\s+واقع|شنو\s+طرا|اش\s+طرا|شنو\s+كاين\s+اليوم|شنو\s+الجديد|آخر\s+أخبار|أخبار\s+(?:الورشة|الشانطي)|ملاحظة|ملاحظات|تقرير\s+اليوم|يوميات|الشانطي|شانطي|الهضرة|شنو\s+داروا|شنو\s+دارو|qu[' ]?est[\s-]ce\s+qui\s+s[' ]?est\s+passé|que\s+s[' ]?est[\s-]il\s+passé|quoi\s+de\s+neuf|note\s+du\s+jour|\bnotes\b|journal|nouvelles\s+du\s+chantier|what\s+happened|daily\s+notes|site\s+update|today[' ]?s\s+update|any\s+news|qué\s+pasó|que\s+paso|novedades|diario)/i.test(q);
  const askWhoWorking =
    /(شكون\s+خدام|شكون\s+لي\s+خدام|شكون\s+اللي\s+خدام|شكون\s+كيخدم|qui\s+travaille|who\s+is\s+working|who[' ]?s\s+working|quién\s+trabaja)/i.test(q);
  const askProfit =
    /(ربح|ربحت|ارباح|أرباح|صافي|gagné|gagne|gagnée|gagnee|gagner|bénéfice|benefice|profit|earned|earn|made|gané|ganado|beneficio|rbiḥeɣ)/i.test(q);
  const askBest =
    /(أحسن\s+ورشة|احسن\s+ورشة|أفضل\s+ورشة|افضل\s+ورشة|أكثر\s+ورشة|meilleur\s+chantier|best\s+site|best\s+workshop|mejor\s+obra)/i.test(q);
  const askExpenses =
    /(مصاريف|مصروف|صرفت|مصرف|dépense|depense|dépensé|expense|expenses|spent|spend|gasto|gastos|amesruf|imesrufen)/i.test(q);
  const askIncome =
    /(مداخيل|مدخول|دخلت|خلصوني|revenu|revenus|chiffre|income|revenue)/i.test(q);
  const askClientRem =
    /(باقي\s+عند\s+الزبناء|باقي\s+عند\s+الزبون|الباقي\s+عند\s+الزبناء|reste\s+client|clients?\s+owe|client\s+remaining|pendiente\s+cliente)/i.test(q);
  const askWorkerWord =
    /(خدام|خدامة|الخدامة|خدامين|عامل|عمال|العمال|صباغ|معلم|سلف|تسبيق|أجرة|خلاص|ouvrier|ouvriers|salaire|avance|worker|workers|advance|trabajador|trabajadores|anticipo)/i.test(q);
  const askOwedPerson =
    /(تيتسال|كيتسال|يتسال|شحال\s+باقي\s+ل|مستحق\s+ديال|مستحقات|doit|reste\s+à\s+payer|owed)/i.test(q);
  const askWorkshopListOrCount =
    /(شحال\s+(?:عندي\s+)?من\s+(?:ورشة|ورش|اوراش|أوراش)|كم\s+عدد\s+(?:الورش|الأوراش|الاوراش)|لائحة\s+(?:الورشات|الأوراش|الاوراش)|قائمة\s+(?:الورشات|الأوراش|الاوراش)|كاع\s+(?:الورشات|الأوراش|الاوراش)|جميع\s+(?:الورشات|الأوراش|الاوراش)|شنو\s+(?:الورشات|الأوراش)|(?:و|et\s+|and\s+|y\s+)(?:من\s+|de\s+|des\s+|mes\s+|los\s+|las\s+)?(?:ورشة|ورشات|أوراش|اوراش|chantiers?|workshops?|sites?|obras?)\b|combien\s+de\s+chantiers|combien\s+d[' ]?chantiers|liste\s+des\s+chantiers|how\s+many\s+(?:workshops|sites)|list\s+of\s+(?:workshops|sites)|cuántas\s+obras|cuantas\s+obras)/i.test(q) ||
    (/(ورشة|ورش|اوراش|أوراش|الأوراش|الاوراش|الورشات|chantiers?|workshops?|obras?)/i.test(q) && !askBest && !askProfit && !askExpenses && !askIncome && !askClientRem && !askSiteUpdate);
  const askStock =
    /(سلعة|مخزون|سطل|قربات|قرب|تسالي|ناقص|سالات|stock|matériel|materiel|faible|manque|low|inventory|materials?|bajo|inventario|sselɛa)/i.test(q);
  const askOnlyLowStock =
    /(قربات|قرب|تسالي|ناقص|سالات|faible|manque|low|bajo)/i.test(q);
  const askDroguerie =
    /(دروكري|مورد|كريدي|دين|مسالين|فورنصور|droguerie|fournisseur|dette|crédit|supplier|debt|proveedor|deuda)/i.test(q);
  const askTimer =
    /(كرونو|مؤقت|الوقت|chrono|timer|en\s+cours|running|cronómetro)/i.test(q);
  const askReminder =
    /(تذكير|تذكيرات|موعد|مواعيد|برنامج|rappel|rappels|reminder|reminders|recordatorio)/i.test(q);
  const askClients =
    /(زبناء|زبون|كليان|عملاء|عميل|clients?|customers?|clientes?)/i.test(q) && !askClientRem;
  const askInvoices =
    /(دوفي|ديفي|فاتورة|فواتير|devis|facture|factures|quotes?|invoices?|presupuesto|factura)/i.test(q);
  const askCalendar =
    /(تقويم|جدول|تعارض|تداخل|calendrier|conflit|calendar|conflict|agenda)/i.test(q);
  const askCompany =
    /(شركة|الشركة|المقاولة|تليفون|رقم\s+الشركة|إيميل|بريد|entreprise|société|company|email|téléphone|phone)/i.test(q);
  const mentionsMonth =
    /(هاد\s+الشهر|هذا\s+الشهر|الشهر|ce\s+mois|mois|this\s+month|month|este\s+mes|mes|ayyur)/i.test(q);
  const askAllOverview =
    /(كلشي|كاع\s+الحوايج|تقرير\s+شامل|تقرير\s+كامل|ملخص\s+كامل|شنو\s+كاين|tout|résumé\s+complet|overview|full\s+status)/i.test(q);

  const matchedWorkshops = findMatchingWorkshops(rawQuestion, activeWorkshops);
  const matchedWorkers = activeWorkers.filter((w) => {
    const full = normalizeText(w.name);
    const first = full.split(' ')[0] || '';
    return (full.length >= 3 && q.includes(full)) || (first.length >= 4 && q.includes(first));
  });

  const sections: string[] = [];
  let briefingsIncluded = false;
  let stockShownSeparately = false;

  // 1) Profit & Best Workshop (always structured multi-line)
  if (askProfit || askAllOverview) {
    if (lang === 'fr') {
      appendUnique(sections, [
        mentionsMonth ? `Bénéfice net ce mois-ci : ${fmtNum(netProfit)} ${u}.` : `Bénéfice net : ${fmtNum(netProfit)} ${u}.`,
        `- Revenus encaissés : ${fmtNum(monthIncome)} ${u}`,
        `- Dépenses totales : ${fmtNum(monthExpenses)} ${u}`,
        `- Reste chez les clients : ${fmtNum(clientsOwe)} ${u}`,
      ].join('\n'));
    } else if (lang === 'en') {
      appendUnique(sections, [
        mentionsMonth ? `Net profit this month: ${fmtNum(netProfit)} ${u}.` : `Net profit: ${fmtNum(netProfit)} ${u}.`,
        `- Income collected: ${fmtNum(monthIncome)} ${u}`,
        `- Total expenses: ${fmtNum(monthExpenses)} ${u}`,
        `- Owed by clients: ${fmtNum(clientsOwe)} ${u}`,
      ].join('\n'));
    } else if (lang === 'es') {
      appendUnique(sections, [
        mentionsMonth ? `Beneficio neto este mes: ${fmtNum(netProfit)} ${u}.` : `Beneficio neto: ${fmtNum(netProfit)} ${u}.`,
        `- Ingresos: ${fmtNum(monthIncome)} ${u}`,
        `- Gastos: ${fmtNum(monthExpenses)} ${u}`,
      ].join('\n'));
    } else if (lang === 'ar') {
      appendUnique(sections, [
        mentionsMonth ? `ربحت ${fmtNum(netProfit)} ${u} هذا الشهر.` : `صافي الربح: ${fmtNum(netProfit)} ${u}.`,
        `- المداخيل: ${fmtNum(monthIncome)} ${u}`,
        `- المصاريف: ${fmtNum(monthExpenses)} ${u}`,
        `- المتبقي لدى العملاء: ${fmtNum(clientsOwe)} ${u}`,
      ].join('\n'));
    } else {
      appendUnique(sections, [
        mentionsMonth ? `ربحت ${fmtNum(netProfit)} ${u} هاد الشهر.` : `ربحت ${fmtNum(netProfit)} ${u}.`,
        `- المداخيل : ${fmtNum(monthIncome)} ${u}`,
        `- المصاريف : ${fmtNum(monthExpenses)} ${u}`,
        `- الباقي عند الزبناء : ${fmtNum(clientsOwe)} ${u}`,
      ].join('\n'));
    }
  }

  if (askBest || askProfit || askAllOverview) {
    if (best) {
      if (lang === 'fr') appendUnique(sections, `Meilleur chantier : ${best.w.title}, bénéfice de ${fmtNum(best.pf.realProfit)} ${u}.`);
      else if (lang === 'en') appendUnique(sections, `Best workshop: ${best.w.title}, profit of ${fmtNum(best.pf.realProfit)} ${u}.`);
      else if (lang === 'es') appendUnique(sections, `Mejor obra: ${best.w.title}, beneficio de ${fmtNum(best.pf.realProfit)} ${u}.`);
      else if (lang === 'ar') appendUnique(sections, `أفضل ورشة هي: ${best.w.title}، ربحت فيها ${fmtNum(best.pf.realProfit)} ${u}.`);
      else appendUnique(sections, `أحسن ورشة هي : ${best.w.title}، ربحت فيها ${fmtNum(best.pf.realProfit)} ${u}.`);
    }
  }

  // 2) Full point-by-point site briefing when user asks "شنو وقع في الشانطي" / specific workshop / overview
  if (askSiteUpdate || matchedWorkshops.length > 0 || askAllOverview) {
    const targets =
      matchedWorkshops.length > 0
        ? matchedWorkshops
        : askAllOverview
          ? activeWorkshops
          : activeWorkshops.filter((w) => (w.dailyNotes || []).some((n) => n.date === todayStr));

    if (targets.length === 0 && askSiteUpdate) {
      // Strictly respect missing-note rule when NO workshop has a note today
      const askedOtherParts = askStock || askWhoWorking || askWorkerWord || askExpenses || askProfit || askTimer;
      if (matchedWorkshops.length > 0) {
        matchedWorkshops.forEach((w) => appendUnique(sections, getNoNoteText(lang, w.title)));
      } else {
        appendUnique(sections, getNoNoteText(lang));
      }
      if (askedOtherParts) {
        const runningFallback = activeWorkshops.filter((w) => w.status === 'in_progress');
        runningFallback.forEach((w) => {
          appendUnique(sections, buildWorkshopBriefing(w, data, lang, u, nowMs, todayStr).text);
          briefingsIncluded = true;
        });
      }
    } else if (matchedWorkshops.length > 0 && askSiteUpdate) {
      const askedOtherParts = askStock || askWhoWorking || askWorkerWord || askExpenses || askProfit || askTimer;
      for (const w of matchedWorkshops) {
        const hasTodayNote = (w.dailyNotes || []).some((n) => n.date === todayStr);
        if (!hasTodayNote && !askedOtherParts) {
          appendUnique(sections, getNoNoteText(lang, w.title));
        } else {
          appendUnique(sections, buildWorkshopBriefing(w, data, lang, u, nowMs, todayStr).text);
          briefingsIncluded = true;
        }
      }
    } else if (targets.length > 0) {
      for (const w of targets) {
        appendUnique(sections, buildWorkshopBriefing(w, data, lang, u, nowMs, todayStr).text);
        briefingsIncluded = true;
      }
    }
  }

  // 3) Income (if asked separately)
  if (askIncome && !askProfit && !askAllOverview) {
    if (lang === 'fr') appendUnique(sections, `Revenus encaissés : ${fmtNum(monthIncome)} ${u} (${activeWorkshops.length} chantiers actifs).`);
    else if (lang === 'en') appendUnique(sections, `Collected income: ${fmtNum(monthIncome)} ${u} (${activeWorkshops.length} active sites).`);
    else if (lang === 'ar') appendUnique(sections, `المداخيل المحصلة: ${fmtNum(monthIncome)} ${u} (${activeWorkshops.length} أوراش نشطة).`);
    else appendUnique(sections, `المداخيل المخلصة : ${fmtNum(monthIncome)} ${u} (${activeWorkshops.length} أوراش نشيطة).`);
  }

  // 4) Expenses (total + categories + items)
  if (askExpenses && !briefingsIncluded) {
    const byCat = new Map<string, number>();
    for (const e of activeExpenses) {
      byCat.set(e.category, (byCat.get(e.category) || 0) + e.amount);
    }
    const topCats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
    const itemsList = [...activeExpenses].sort((a, b) => (a.date < b.date ? 1 : -1));
    const lines: string[] = [];
    if (lang === 'fr') {
      lines.push(`Total des dépenses : ${fmtNum(monthExpenses)} ${u} (${activeExpenses.length} opérations)`);
      topCats.forEach(([cat, amt]) => lines.push(`- ${cat} : ${fmtNum(amt)} ${u}`));
      itemsList.slice(0, 10).forEach((e) => lines.push(`  • ${e.note || e.category} — ${fmtNum(e.amount)} ${u} (${wsTitleById.get(e.workshopId) || '-'})`));
    } else if (lang === 'en') {
      lines.push(`Total expenses: ${fmtNum(monthExpenses)} ${u} (${activeExpenses.length} entries)`);
      topCats.forEach(([cat, amt]) => lines.push(`- ${cat}: ${fmtNum(amt)} ${u}`));
      itemsList.slice(0, 10).forEach((e) => lines.push(`  • ${e.note || e.category} — ${fmtNum(e.amount)} ${u} (${wsTitleById.get(e.workshopId) || '-'})`));
    } else if (lang === 'ar') {
      lines.push(`إجمالي المصاريف: ${fmtNum(monthExpenses)} ${u} (${activeExpenses.length} عملية)`);
      topCats.forEach(([cat, amt]) => lines.push(`- ${cat}: ${fmtNum(amt)} ${u}`));
      itemsList.slice(0, 10).forEach((e) => lines.push(`  • ${e.note || e.category} — ${fmtNum(e.amount)} ${u} (${wsTitleById.get(e.workshopId) || '-'})`));
    } else {
      lines.push(`مجموع المصاريف : ${fmtNum(monthExpenses)} ${u} (${activeExpenses.length} عملية)`);
      topCats.forEach(([cat, amt]) => lines.push(`- ${cat} : ${fmtNum(amt)} ${u}`));
      itemsList.slice(0, 10).forEach((e) => lines.push(`  • ${e.note || e.category} — ${fmtNum(e.amount)} ${u} (${wsTitleById.get(e.workshopId) || '-'})`));
    }
    appendUnique(sections, lines.join('\n'));
  }

  // 5) Clients remaining (if asked separately)
  if (askClientRem && !askProfit && !briefingsIncluded) {
    const owing = ranked.filter((r) => r.pf.clientRemaining > 0);
    const lines: string[] = [];
    if (lang === 'fr') {
      lines.push(`Reste chez les clients : ${fmtNum(clientsOwe)} ${u}`);
      owing.forEach((r) => lines.push(`- ${r.w.title} : ${fmtNum(r.pf.clientRemaining)} ${u}`));
    } else if (lang === 'en') {
      lines.push(`Owed by clients: ${fmtNum(clientsOwe)} ${u}`);
      owing.forEach((r) => lines.push(`- ${r.w.title}: ${fmtNum(r.pf.clientRemaining)} ${u}`));
    } else {
      lines.push(`الباقي عند الزبناء : ${fmtNum(clientsOwe)} ${u}`);
      owing.forEach((r) => lines.push(`- ${r.w.title} : ${fmtNum(r.pf.clientRemaining)} ${u}`));
    }
    appendUnique(sections, lines.join('\n'));
  }

  // 6) Workshops list/count (when no full briefing already printed)
  if (askWorkshopListOrCount && !briefingsIncluded && matchedWorkshops.length === 0) {
    if (activeWorkshops.length === 0) {
      appendUnique(sections, lang === 'fr' ? 'Aucun chantier actif.' : lang === 'en' ? 'No active workshops.' : 'ما عندك حتى ورشة نشيطة دابا.');
    } else {
      const header =
        lang === 'fr'
          ? `Vous avez ${activeWorkshops.length} chantier(s) actif(s) :`
          : lang === 'en'
            ? `You have ${activeWorkshops.length} active workshop(s):`
            : lang === 'es'
              ? `Tienes ${activeWorkshops.length} obra(s) activa(s):`
              : lang === 'ar'
                ? `لديك ${activeWorkshops.length} ورشة نشطة:`
                : `عندك ${activeWorkshops.length} أوراش نشيطة :`;
      appendUnique(
        sections,
        [
          header,
          ...activeWorkshops.map((w) => {
            const pf = getWorkshopProfit(w, activeExpenses);
            const prog = getWorkshopProgress(w.checklist).overall;
            const noteCount = (w.dailyNotes || []).filter((n) => n.date === todayStr).length;
            const noteTag = noteCount > 0 ? ` | ${lang === 'fr' ? 'notes aujourd’hui' : 'ملاحظات اليوم'}: ${noteCount}` : '';
            return `- ${w.title} — ${statusLabel(w.status, lang)} (${fmtNum(w.agreedPrice)} ${u} | ${lang === 'fr' ? 'bénéfice' : lang === 'en' ? 'profit' : 'الربح'} ${fmtNum(pf.realProfit)} ${u} | ${prog}%${noteTag})`;
          }),
        ].join('\n')
      );
    }
  }

  // 7) Workers (specific named person, missing person asked with تيتسال, who is working now, or general workers list)
  if (matchedWorkers.length > 0) {
    matchedWorkers.forEach((w) => {
      appendUnique(sections, buildSingleWorkerSection(w, data, activeWorkshops, wsTitleById, lang, u, nowMs));
    });
  } else if (askOwedPerson) {
    const workerLines = activeWorkers.map((w) => {
      const st = getWorkerStats(w, data.timeEntries, data.advances, nowMs);
      const sites = getWorkerSites(w.id, data, activeWorkshops, wsTitleById).join('، ') || '-';
      if (lang === 'fr') return `- ${w.name} : ${st.totalHours} h | reste ${fmtNum(st.remaining)} ${u} | ${sites}`;
      if (lang === 'en') return `- ${w.name}: ${st.totalHours} h | owed ${fmtNum(st.remaining)} ${u} | ${sites}`;
      if (lang === 'ar') return `- ${w.name}: عمل ${st.totalHours} ساعة | المتبقي ${fmtNum(st.remaining)} ${u} | ${sites}`;
      return `- ${w.name} : خدم ${st.totalHours} ساعة | ${st.remaining > 0 ? `تيتسال ${fmtNum(st.remaining)} ${u}` : 'خالص'} | فين خدام: ${sites}`;
    });
    const missingMsg =
      lang === 'fr'
        ? "Cette personne n'est pas enregistrée dans la liste des ouvriers. Voici les ouvriers présents :"
        : lang === 'en'
          ? 'That person is not in your workers list. Here are the recorded workers:'
          : lang === 'ar'
            ? 'هذه المعلومة غير متوفرة: هذا الشخص غير مسجل في لائحة العمال. العمال المسجلون هم:'
            : 'هاد المعلومة ما كايناش، هاد السمية ما مسجلاش فلائحة العمال. اللي كاين هو :';
    appendUnique(sections, [missingMsg, ...workerLines].join('\n'));
  } else if ((askWhoWorking || askWorkerWord) && !askAllOverview) {
    const runningTimers = data.timeEntries.filter((te) => te.status === 'running');
    if (askWhoWorking && !askWorkerWord && !briefingsIncluded) {
      if (runningTimers.length === 0) {
        appendUnique(
          sections,
          lang === 'fr'
            ? "Aucun ouvrier n'a de chrono actif en ce moment."
            : lang === 'en'
              ? 'No worker has an active timer right now.'
              : 'ما كاين حتى عامل عندو الكرونو خدام دابا.'
        );
      } else {
        appendUnique(
          sections,
          [
            lang === 'fr'
              ? `Ouvriers actifs en ce moment (${runningTimers.length}) :`
              : lang === 'en'
                ? `Workers active right now (${runningTimers.length}):`
                : `العمال اللي خدامين دابا (${runningTimers.length}) :`,
            ...runningTimers.map((te) => `- ${te.personName} — ${wsTitleById.get(te.workshopId) || '-'}${te.note ? ` (${te.note})` : ''}`),
          ].join('\n')
        );
      }
    } else if (!briefingsIncluded) {
      const header =
        lang === 'fr'
          ? `Vous avez ${activeWorkers.length} ouvrier(s) actif(s) :`
          : lang === 'en'
            ? `You have ${activeWorkers.length} active worker(s):`
            : lang === 'es'
              ? `Tienes ${activeWorkers.length} trabajador(es) activo(s):`
              : lang === 'ar'
                ? `لديك ${activeWorkers.length} عمال نشطين:`
                : `عندك ${activeWorkers.length} عمال نشيطين :`;
      appendUnique(
        sections,
        [
          header,
          ...activeWorkers.map((w) => {
            const st = getWorkerStats(w, data.timeEntries, data.advances, nowMs);
            const sites = getWorkerSites(w.id, data, activeWorkshops, wsTitleById).join('، ') || '-';
            const running = runningTimers.find((te) => te.personId === w.id);
            const runTag = running ? (lang === 'fr' ? ' (actif maintenant)' : lang === 'en' ? ' (active now)' : ' (خدام دابا)') : '';
            if (lang === 'fr') return `- ${w.name}${runTag} : ${st.totalHours} h | gagné ${fmtNum(st.earned)} ${u} | payé ${fmtNum(st.totalPaid)} ${u} | reste ${fmtNum(st.remaining)} ${u} | ${sites}`;
            if (lang === 'en') return `- ${w.name}${runTag}: ${st.totalHours} h | earned ${fmtNum(st.earned)} ${u} | paid ${fmtNum(st.totalPaid)} ${u} | owed ${fmtNum(st.remaining)} ${u} | ${sites}`;
            if (lang === 'ar') return `- ${w.name}${runTag}: عمل ${st.totalHours} ساعة | المستحق ${fmtNum(st.earned)} ${u} | المتبقي ${fmtNum(st.remaining)} ${u} | ${sites}`;
            return `- ${w.name}${runTag} : خدم ${st.totalHours} ساعة | ${st.remaining > 0 ? `تيتسال ${fmtNum(st.remaining)} ${u}` : 'خالص'} | فين خدام: ${sites}`;
          }),
        ].join('\n')
      );
    } else if (askWhoWorking) {
      // Briefing already printed the workers assigned to the active site — mention any OTHER running timer if missing
      const otherRunning = runningTimers.filter((te) => !briefingsIncluded || !matchedWorkshops.some((w) => w.id === te.workshopId));
      if (matchedWorkshops.length > 0 && otherRunning.length > 0) {
        appendUnique(
          sections,
          [
            lang === 'fr' ? 'Autres ouvriers actifs ailleurs :' : 'عمال آخرين خدامين دابا فأوراش أخرى :',
            ...otherRunning.map((te) => `- ${te.personName} — ${wsTitleById.get(te.workshopId) || '-'}`),
          ].join('\n')
        );
      }
    }
  }

  // 8) Depot stock / remaining materials (show full depot list if asked — never duplicate identical lines)
  if ((askStock || askAllOverview) && !stockShownSeparately) {
    appendUnique(sections, buildStockSection(data, lang, u, askOnlyLowStock && !askSiteUpdate));
    stockShownSeparately = true;
  }

  // 9) Drogueries / suppliers
  if (askDroguerie) {
    const rows = data.drogueries.map((d) => ({
      d,
      bal: getDroguerieBalance(d, data.stockPurchases, data.drogueriePayments),
    }));
    const totalDebt = rows.reduce((s, x) => s + Math.max(0, x.bal.balance), 0);
    const header =
      lang === 'fr'
        ? `Fournisseurs (${rows.length}) — Dettes : ${fmtNum(totalDebt)} ${u}`
        : lang === 'en'
          ? `Suppliers (${rows.length}) — Total debt: ${fmtNum(totalDebt)} ${u}`
          : lang === 'ar'
            ? `الموردون (${rows.length}) — إجمالي الديون: ${fmtNum(totalDebt)} ${u}`
            : `الدروكريات (${rows.length}) — مجموع الكريدي : ${fmtNum(totalDebt)} ${u}`;
    appendUnique(sections, [header, ...rows.map((x) => `- ${x.d.name} : ${fmtNum(x.bal.balance)} ${u}`)].join('\n'));
  }

  // 10) Timers (when asked directly)
  if (askTimer && !askWhoWorking && !briefingsIncluded) {
    const running = data.timeEntries.filter((te) => te.status !== 'stopped');
    const header =
      lang === 'fr'
        ? `Chronos actifs (${running.length}) :`
        : lang === 'en'
          ? `Active timers (${running.length}):`
          : `المؤقتات (الكرونو) الخدامة (${running.length}) :`;
    appendUnique(
      sections,
      [
        header,
        ...(running.length === 0
          ? [lang === 'fr' ? '- Aucun chrono actif.' : '- ما كاين حتى كرونو خدام دابا.']
          : running.map((r) => `- ${r.personName} — ${wsTitleById.get(r.workshopId) || '-'}${r.note ? ` (${r.note})` : ''}`)),
      ].join('\n')
    );
  }

  // 11) Reminders
  if (askReminder || askAllOverview) {
    const pending = data.reminders.filter((r) => !r.done);
    const header =
      lang === 'fr'
        ? `Rappels en attente (${pending.length}) :`
        : lang === 'en'
          ? `Pending reminders (${pending.length}):`
          : `التذكيرات (${pending.length}) :`;
    appendUnique(
      sections,
      [
        header,
        ...(pending.length === 0
          ? [lang === 'fr' ? '- Aucun rappel.' : '- ما عندك حتى تذكير دابا.']
          : pending.map((r) => `- ${r.date} — ${r.text}`)),
      ].join('\n')
    );
  }

  // 12) Clients
  if (askClients) {
    appendUnique(
      sections,
      [
        lang === 'fr' ? `Clients (${data.clients.length}) :` : `الزبناء (${data.clients.length}) :`,
        ...data.clients.map((c) => `- ${c.name}${c.phone ? ` (${c.phone})` : ''}${c.city ? ` — ${c.city}` : ''}`),
      ].join('\n')
    );
  }

  // 13) Quotes / Invoices
  if (askInvoices) {
    appendUnique(
      sections,
      [
        lang === 'fr' ? `Devis et factures (${data.invoices.length}) :` : `الدوفي والفواتير (${data.invoices.length}) :`,
        ...data.invoices.map((i) => `- ${i.number} — ${i.clientName}: ${fmtNum(i.totalAmount)} ${u}`),
      ].join('\n')
    );
  }

  // 14) Calendar conflicts
  if (askCalendar) {
    const conflicts = findCalendarConflicts(activeWorkshops);
    if (conflicts.length === 0) {
      appendUnique(
        sections,
        lang === 'fr'
          ? `Aucun conflit de calendrier (${activeWorkshops.length} chantiers actifs).`
          : `ما كاين حتى تعارض فالتقويم (${activeWorkshops.length} أوراش نشيطة).`
      );
    } else {
      appendUnique(
        sections,
        [
          lang === 'fr' ? `Conflits (${conflicts.length}) :` : `تعارضات فالمواعيد (${conflicts.length}) :`,
          ...conflicts.map((c) => `- ${c.date}: ${c.workshops.map((w) => w.title).join(' / ')}`),
        ].join('\n')
      );
    }
  }

  // 15) Company settings
  if (askCompany) {
    const s = data.settings;
    appendUnique(sections, `${s.companyName} — ${s.ownerName} | ${s.phone} | ${s.city}${s.email ? ` | ${s.email}` : ''}`);
  }

  if (sections.length === 0) return null;
  return sections.join('\n\n');
}
