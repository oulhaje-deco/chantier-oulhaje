import {
  ChecklistTask,
  CurrencyCode,
  Droguerie,
  DrogueriePayment,
  Expense,
  StockPurchase,
  TimeEntry,
  Worker,
  Workshop,
  WorkshopConditions,
  Advance,
} from '../types';

export const CURRENCY_SYMBOL: Record<CurrencyCode, string> = {
  MAD: 'DH',
  EUR: '€',
  USD: '$',
};

export function formatMoney(
  amount: number,
  currency: CurrencyCode = 'MAD',
  hidden = false
): string {
  if (hidden) return '****';
  const rounded = Math.round(amount * 100) / 100;
  const formatted = new Intl.NumberFormat('fr-MA', {
    maximumFractionDigits: 0,
  }).format(rounded);
  return `${formatted} ${CURRENCY_SYMBOL[currency]}`;
}

export function getWorkshopExpenses(workshopId: string, expenses: Expense[]): number {
  return expenses
    .filter((e) => e.workshopId === workshopId)
    .reduce((sum, e) => sum + e.amount, 0);
}

export function getWorkshopProfit(workshop: Workshop, expenses: Expense[]) {
  const totalExpenses = getWorkshopExpenses(workshop.id, expenses);
  const realProfit = workshop.agreedPrice - totalExpenses;
  const expectedProfit = (workshop.agreedPrice * workshop.expectedProfitMargin) / 100;
  const collectedProfit = workshop.paidAmount - totalExpenses;
  const clientRemaining = Math.max(0, workshop.agreedPrice - workshop.paidAmount);
  return { totalExpenses, realProfit, expectedProfit, collectedProfit, clientRemaining };
}

export function getWorkshopProgress(checklist: ChecklistTask[]) {
  if (!checklist.length) return { overall: 0, byRoom: {} as Record<string, number>, byPhase: {} as Record<number, number> };
  const totalWeight = checklist.reduce((s, t) => s + t.weight, 0) || 1;
  const doneWeight = checklist.filter((t) => t.done).reduce((s, t) => s + t.weight, 0);
  const overall = Math.round((doneWeight / totalWeight) * 100);

  const byRoom: Record<string, number> = {};
  const roomMap = new Map<string, { total: number; done: number }>();
  checklist.forEach((t) => {
    const r = t.room || 'عام';
    const cur = roomMap.get(r) || { total: 0, done: 0 };
    cur.total += t.weight;
    if (t.done) cur.done += t.weight;
    roomMap.set(r, cur);
  });
  roomMap.forEach((v, k) => {
    byRoom[k] = v.total ? Math.round((v.done / v.total) * 100) : 0;
  });

  const byPhase: Record<number, number> = {};
  for (let p = 1; p <= 6; p++) {
    const tasks = checklist.filter((t) => t.phase === p);
    if (!tasks.length) {
      byPhase[p] = 0;
      continue;
    }
    const done = tasks.filter((t) => t.done).length;
    byPhase[p] = Math.round((done / tasks.length) * 100);
  }

  return { overall, byRoom, byPhase };
}

export function getEntryDurationMs(entry: TimeEntry, nowMs = Date.now()): number {
  if (entry.status === 'running') {
    const currentRun = nowMs - new Date(entry.startTime).getTime();
    return Math.max(0, entry.accumulatedMs + (entry.pausedAt ? 0 : currentRun));
  }
  return Math.max(0, entry.accumulatedMs);
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getWorkerStats(
  worker: Worker,
  timeEntries: TimeEntry[],
  advances: Advance[],
  nowMs = Date.now()
) {
  const entries = timeEntries.filter((t) => t.personType === 'worker' && t.personId === worker.id);
  const timerMs = entries.reduce((s, e) => s + getEntryDurationMs(e, nowMs), 0);
  const timerHours = timerMs / 3600000;

  const manual = worker.attendanceRecords || [];
  const manualWorkDays = manual
    .filter((r) => r.type === 'work')
    .reduce((s, r) => s + (r.days || 0), 0);
  const manualWorkHours = manual
    .filter((r) => r.type === 'work')
    .reduce((s, r) => s + (r.hours ?? (r.days || 0) * 8), 0);
  const overtimeHours = manual
    .filter((r) => r.type === 'overtime')
    .reduce((s, r) => s + (r.hours || 0), 0);

  const totalHours = timerHours + manualWorkHours + overtimeHours;
  const totalDays = timerHours / 8 + manualWorkDays;
  const payBasis = worker.payBasis || worker.payMode;

  let earned = 0;
  if (payBasis === 'hour') {
    earned = totalHours * worker.hourlyRate;
  } else if (payBasis === 'month' && worker.monthlyRate) {
    earned = (totalDays / 26) * worker.monthlyRate + overtimeHours * (worker.hourlyRate || Math.round(worker.monthlyRate / 208));
  } else {
    earned = totalDays * worker.dailyRate + overtimeHours * (worker.hourlyRate || Math.round(worker.dailyRate / 8));
  }

  const workerAdvances = advances.filter((a) => a.personType === 'worker' && a.personId === worker.id);
  const totalAdvances = workerAdvances.reduce((s, a) => s + a.amount, 0);
  const totalPaid = totalAdvances + (worker.totalPaidManual || 0);
  const remaining = earned - totalPaid;

  return {
    entriesCount: entries.length + manual.filter((r) => r.type === 'work').length,
    totalHours: Math.round(totalHours * 100) / 100,
    totalDays: Math.round(totalDays * 100) / 100,
    earned: Math.round(earned),
    totalAdvances,
    totalPaid,
    remaining: Math.round(remaining),
  };
}

export function getWorkerDetailedStats(
  worker: Worker,
  timeEntries: TimeEntry[],
  advances: Advance[],
  nowMs = Date.now()
) {
  const base = getWorkerStats(worker, timeEntries, advances, nowMs);
  const nowDate = new Date(nowMs);
  const monthPrefix = nowDate.toISOString().slice(0, 7); // YYYY-MM

  // Start of current week (Monday)
  const weekStart = new Date(nowDate);
  const dayOfWeek = (weekStart.getDay() + 6) % 7;
  weekStart.setDate(weekStart.getDate() - dayOfWeek);
  weekStart.setHours(0, 0, 0, 0);
  const weekStartMs = weekStart.getTime();

  const entries = timeEntries.filter((t) => t.personType === 'worker' && t.personId === worker.id);
  const manual = worker.attendanceRecords || [];

  let monthHours = 0;
  let monthDays = 0;
  let weekHours = 0;
  let weekDays = 0;

  for (const e of entries) {
    const durH = getEntryDurationMs(e, nowMs) / 3600000;
    const eMs = new Date(e.startTime).getTime();
    if (e.startTime.startsWith(monthPrefix)) {
      monthHours += durH;
      monthDays += durH / 8;
    }
    if (!Number.isNaN(eMs) && eMs >= weekStartMs) {
      weekHours += durH;
      weekDays += durH / 8;
    }
  }

  for (const r of manual) {
    if (r.type !== 'work') continue;
    const rDays = r.days || 0;
    const rHours = r.hours ?? rDays * 8;
    const rMs = new Date(`${r.date}T12:00:00`).getTime();
    if (r.date.startsWith(monthPrefix)) {
      monthDays += rDays;
      monthHours += rHours;
    }
    if (!Number.isNaN(rMs) && rMs >= weekStartMs) {
      weekDays += rDays;
      weekHours += rHours;
    }
  }

  const absences = manual
    .filter((r) => r.type === 'absence')
    .sort((a, b) => b.date.localeCompare(a.date));
  const absenceDays = absences.reduce((s, r) => s + (r.days || 1), 0);
  const monthAbsenceDays = absences
    .filter((r) => r.date.startsWith(monthPrefix))
    .reduce((s, r) => s + (r.days || 1), 0);

  const overtimeRecords = manual
    .filter((r) => r.type === 'overtime')
    .sort((a, b) => b.date.localeCompare(a.date));
  const overtimeHours = overtimeRecords.reduce((s, r) => s + (r.hours || 0), 0);
  const monthOvertimeHours = overtimeRecords
    .filter((r) => r.date.startsWith(monthPrefix))
    .reduce((s, r) => s + (r.hours || 0), 0);

  const workerAdvances = advances
    .filter((a) => a.personType === 'worker' && a.personId === worker.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const paidThisMonth = workerAdvances
    .filter((a) => a.date.startsWith(monthPrefix))
    .reduce((s, a) => s + a.amount, 0);

  const latestAdvanceDate = workerAdvances[0]?.date || '';
  const lastPaymentDate =
    worker.lastPaymentDate && worker.lastPaymentDate > latestAdvanceDate
      ? worker.lastPaymentDate
      : latestAdvanceDate || worker.lastPaymentDate || '';

  return {
    ...base,
    monthDays: Math.round(monthDays * 100) / 100,
    monthHours: Math.round(monthHours * 100) / 100,
    weekDays: Math.round(weekDays * 100) / 100,
    weekHours: Math.round(weekHours * 100) / 100,
    absences,
    absenceDays: Math.round(absenceDays * 100) / 100,
    monthAbsenceDays: Math.round(monthAbsenceDays * 100) / 100,
    overtimeRecords,
    overtimeHours: Math.round(overtimeHours * 100) / 100,
    monthOvertimeHours: Math.round(monthOvertimeHours * 100) / 100,
    workerAdvances,
    paidThisMonth,
    lastPaymentDate,
  };
}

/**
 * Exact partnership settlement formula per user spec:
 * 1. Paid by client
 * 2. Minus total workshop expenses
 * 3. Minus partner out-of-pocket contributions (returned to them first)
 * 4. Remaining = net profit split by sharePercent
 */
export function getPartnershipSettlement(
  workshop: Workshop,
  expenses: Expense[],
  advances: Advance[]
) {
  const wsExpenses = expenses.filter((e) => e.workshopId === workshop.id);
  const totalExpenses = wsExpenses.reduce((s, e) => s + e.amount, 0);
  const partnerOutOfPocketFromExpenses = wsExpenses
    .filter((e) => e.source === 'partner_pocket' && e.partnerId)
    .reduce((acc, e) => {
      acc[e.partnerId!] = (acc[e.partnerId!] || 0) + e.amount;
      return acc;
    }, {} as Record<string, number>);

  const partners = workshop.partners;
  const manualOutOfPocketTotal = partners.reduce(
    (s, p) => s + (p.outOfPocket || 0),
    0
  );
  const partnerOutOfPocketTotal = partners.reduce(
    (s, p) => s + (p.outOfPocket || 0) + (partnerOutOfPocketFromExpenses[p.id] || 0),
    0
  );

  // totalExpenses already includes partner_pocket expense lines, so only subtract manualOutOfPocketTotal
  const distributableProfit = workshop.agreedPrice - totalExpenses - manualOutOfPocketTotal;

  const rows = partners.map((p) => {
    const outOfPocket = (p.outOfPocket || 0) + (partnerOutOfPocketFromExpenses[p.id] || 0);
    const profitShare = (distributableProfit * p.sharePercent) / 100;
    const pAdvances = advances
      .filter((a) => a.workshopId === workshop.id && a.personType === 'partner' && a.personId === p.id)
      .reduce((s, a) => s + a.amount, 0);
    const totalEntitled = profitShare + outOfPocket;
    const balance = totalEntitled - pAdvances; // positive = owed to partner, negative = must return
    return {
      partner: p,
      outOfPocket: Math.round(outOfPocket),
      profitShare: Math.round(profitShare),
      advances: Math.round(pAdvances),
      totalEntitled: Math.round(totalEntitled),
      balance: Math.round(balance),
    };
  });

  // Compute simple who-owes-whom instructions
  const creditors = rows.filter((r) => r.balance > 0).map((r) => ({ name: r.partner.name, amt: r.balance }));
  const debtors = rows.filter((r) => r.balance < 0).map((r) => ({ name: r.partner.name, amt: -r.balance }));
  const transfers: Array<{ from: string; to: string; amount: number }> = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const transferAmt = Math.min(debtors[i].amt, creditors[j].amt);
    if (transferAmt > 0) {
      transfers.push({ from: debtors[i].name, to: creditors[j].name, amount: Math.round(transferAmt) });
    }
    debtors[i].amt -= transferAmt;
    creditors[j].amt -= transferAmt;
    if (debtors[i].amt <= 0) i++;
    if (creditors[j].amt <= 0) j++;
  }

  return {
    agreedPrice: workshop.agreedPrice,
    paidAmount: workshop.paidAmount,
    totalExpenses,
    partnerOutOfPocketTotal,
    distributableProfit: Math.round(distributableProfit),
    rows,
    transfers,
  };
}

export function getDroguerieBalance(
  droguerie: Droguerie,
  purchases: StockPurchase[],
  payments: DrogueriePayment[]
) {
  const totalPurchased = purchases
    .filter((p) => p.droguerieId === droguerie.id)
    .reduce((s, p) => s + p.totalCost, 0);
  const paidOnPurchase = purchases
    .filter((p) => p.droguerieId === droguerie.id && p.paidNow)
    .reduce((s, p) => s + p.totalCost, 0);
  const manualPaid = payments
    .filter((p) => p.droguerieId === droguerie.id)
    .reduce((s, p) => s + p.amount, 0);
  const totalPaid = paidOnPurchase + manualPaid;
  const balance = totalPurchased - totalPaid; // > 0 means we owe droguerie; < 0 means droguerie owes us
  return { totalPurchased, totalPaid, balance };
}

export function findCalendarConflicts(workshops: Workshop[]): Array<{
  date: string;
  workshops: Workshop[];
}> {
  const active = workshops.filter(
    (w) => !w.archived && (w.status === 'new' || w.status === 'in_progress') && w.startDate && w.endDate
  );
  const dateMap = new Map<string, Workshop[]>();

  active.forEach((ws) => {
    const start = new Date(ws.startDate + 'T00:00:00');
    const end = new Date(ws.endDate + 'T00:00:00');
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return;
    let cur = new Date(start);
    let safety = 0;
    while (cur <= end && safety < 180) {
      const key = cur.toISOString().slice(0, 10);
      const list = dateMap.get(key) || [];
      list.push(ws);
      dateMap.set(key, list);
      cur.setDate(cur.getDate() + 1);
      safety++;
    }
  });

  const conflicts: Array<{ date: string; workshops: Workshop[] }> = [];
  dateMap.forEach((list, date) => {
    if (list.length > 1) {
      conflicts.push({ date, workshops: list });
    }
  });
  return conflicts.sort((a, b) => a.date.localeCompare(b.date));
}

export interface ChecklistTemplatesInput {
  general?: string;
  p1: string[];
  p2: string[];
  p3Old: string;
  p3Holes: string;
  p3Humidity: string;
  p3Putty: string;
  p3Primer: string;
  p4WallsSimple: string;
  p4WallsJotun: string;
  p4WallsDecor: string;
  p4Ceiling: string;
  p4Wood: string;
  p4Iron: string;
  p5: string[];
  p6: string[];
}

const DEFAULT_CHECKLIST_TEMPLATES: ChecklistTemplatesInput = {
  general: 'عام',
  p1: ['معاينة وقياس الورشة', 'تحديد حالة الأسطح ونوع العمل', 'الاتفاق مع الزبون وتقدير الثمن', 'الاتفاق مع الشركاء وتثبيت النسب', 'أخذ العربون وتحديد تاريخ البداية'],
  p2: ['شراء السلعة وتجهيز الماتريال', 'توزيع الخدامة والسلعة', 'حماية الدار (تغطية + سكوتش)'],
  p3Old: 'كراطاج وحك الصباغة القديمة',
  p3Holes: 'ريبوشاج الثقوب والشقوق',
  p3Humidity: 'معالجة الرطوبة والملوحة',
  p3Putty: 'لاندوي كوش 1 و 2 + حك وتنظيف الغبرة',
  p3Primer: 'دوز البرايمر (أساس)',
  p4WallsSimple: 'الحيوط — كوش 1 و 2 (سامبل)',
  p4WallsJotun: 'الحيوط — كوش 1 و 2 و 3 (جوطون نقي)',
  p4WallsDecor: 'الحيوط — صباغة + ديكور خاص',
  p4Ceiling: 'البلافو',
  p4Wood: 'الخشب (أبواب، نوافذ، ورني/لاكي)',
  p4Iron: 'الحديد (ضد الصدا + صباغة)',
  p5: ['حيد السكوتش والتنظيف', 'إصلاح العيوب والمراجعة الأخيرة', 'تصوير بعد الخدمة'],
  p6: ['جولة مع الزبون وتسجيل الملاحظات', 'توقيع التسليم وطلب الخلاص', 'تصفية الحساب وإرجاع السلعة الباقية', 'قفل الورشة'],
};

export function buildSmartChecklist(
  conditions: WorkshopConditions,
  tpl: ChecklistTemplatesInput = DEFAULT_CHECKLIST_TEMPLATES
): ChecklistTask[] {
  const tasks: ChecklistTask[] = [];
  const mkId = (idx: number) => `task-${Date.now()}-${idx}`;
  const gen = tpl.general || 'عام';
  let idx = 1;

  tpl.p1.forEach((title) => {
    tasks.push({ id: mkId(idx++), phase: 1, room: gen, category: 'prep', title, weight: 2, done: false });
  });

  tpl.p2.forEach((title) => {
    tasks.push({ id: mkId(idx++), phase: 2, room: gen, category: 'prep', title, weight: 3, done: false });
  });

  if (conditions.surfaceState === 'old' || conditions.hasOldPaint) {
    tasks.push({ id: mkId(idx++), phase: 3, room: gen, category: 'prep', title: tpl.p3Old, weight: 4, done: false });
  }
  if (conditions.hasHoles || conditions.hasCracks) {
    tasks.push({ id: mkId(idx++), phase: 3, room: gen, category: 'prep', title: tpl.p3Holes, weight: 4, done: false });
  }
  if (conditions.hasHumidity) {
    tasks.push({ id: mkId(idx++), phase: 3, room: gen, category: 'prep', title: tpl.p3Humidity, weight: 5, done: false });
  }
  if (conditions.workTier === 'jotun_clean' || conditions.workTier === 'decor') {
    tasks.push({ id: mkId(idx++), phase: 3, room: gen, category: 'prep', title: tpl.p3Putty, weight: 6, done: false });
  }
  tasks.push({ id: mkId(idx++), phase: 3, room: gen, category: 'prep', title: tpl.p3Primer, weight: 4, done: false });

  const rooms = conditions.rooms.length ? conditions.rooms : [gen];
  rooms.forEach((room) => {
    const wallTitle =
      conditions.workTier === 'jotun_clean'
        ? tpl.p4WallsJotun
        : conditions.workTier === 'decor'
          ? tpl.p4WallsDecor
          : tpl.p4WallsSimple;
    tasks.push({ id: mkId(idx++), phase: 4, room, category: 'walls', title: wallTitle, weight: Math.round(40 / rooms.length), done: false });
    tasks.push({ id: mkId(idx++), phase: 4, room, category: 'ceiling', title: tpl.p4Ceiling, weight: Math.round(20 / rooms.length), done: false });
  });
  tasks.push({ id: mkId(idx++), phase: 4, room: gen, category: 'wood', title: tpl.p4Wood, weight: 20, done: false });
  tasks.push({ id: mkId(idx++), phase: 4, room: gen, category: 'iron', title: tpl.p4Iron, weight: 10, done: false });

  tpl.p5.forEach((title) => {
    tasks.push({ id: mkId(idx++), phase: 5, room: gen, category: 'finish', title, weight: 3.3, done: false });
  });

  tpl.p6.forEach((title) => {
    tasks.push({ id: mkId(idx++), phase: 6, room: gen, category: 'delivery', title, weight: 2, done: false });
  });

  return tasks;
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function daysBetween(aISO: string, bISO: string): number {
  const a = new Date(aISO).getTime();
  const b = new Date(bISO).getTime();
  if (isNaN(a) || isNaN(b)) return 0;
  return Math.floor((b - a) / 86400000);
}
