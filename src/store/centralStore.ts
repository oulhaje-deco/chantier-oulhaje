import { AppData, Expense, Workshop } from '../types';
import {
  getDroguerieBalance,
  getPartnershipSettlement,
  getWorkerStats,
  getWorkshopProfit,
  todayISO,
} from '../utils/calculations';

export interface CentralWorkshopSummary {
  workshop: Workshop;
  id: string;
  title: string;
  status: Workshop['status'];
  clientName: string;
  income: number;
  expenses: number;
  profit: number;
  clientRemaining: number;
}

export interface CentralExpenseItem {
  id: string;
  workshopId: string;
  category: string;
  amount: number;
  date: string;
  source: Expense['source'];
}

export interface CentralDebtorRow {
  id: string;
  name: string;
  amount: number;
}

export interface CentralWorkerSummary {
  id: string;
  name: string;
  salary: number;
  paid: number;
  remaining: number;
}

export interface CentralDataSnapshot {
  todayStr: string;
  monthPrefix: string;
  activeWorkshops: Workshop[];
  activeExpenses: Expense[];
  workshops: CentralWorkshopSummary[];
  expenses: CentralExpenseItem[];
  workers: CentralWorkerSummary[];
  debts: {
    clientsOwe: number;
    suppliersOwe: number;
    workersOwe: number;
    partnersOwe: number;
    clientDebtors: CentralDebtorRow[];
    supplierDebtors: CentralDebtorRow[];
  };
  cashbox: {
    totalIncome: number;
    monthIncome: number;
    todayInvoicesPaid: number;
    totalExpenses: number;
    monthExpenses: number;
    boxExpenses: number;
    cashSupplierOut: number;
    netProfit: number;
    monthProfit: number;
    caisseBalance: number;
  };
  counts: {
    workshopsCount: number;
    runningWorkshopsCount: number;
    expensesCount: number;
    stockCount: number;
    workersCount: number;
    clientsCount: number;
    drogueriesCount: number;
    liveTimers: number;
  };
  rankedWorkshops: Array<{ ws: Workshop; pf: ReturnType<typeof getWorkshopProfit> }>;
  bestWorkshop?: { ws: Workshop; profit: number };
  worstWorkshop?: { ws: Workshop; profit: number };
}

/**
 * Single Central Data Store selector shared by Dashboard, Omni Assistant, and Diagnostics.
 * Guarantee: netProfit = totalIncome - totalExpenses, always computed live from AppData.
 */
export function computeCentralSnapshot(data: AppData, nowMs: number): CentralDataSnapshot {
  const todayStr = todayISO();
  const monthPrefix = todayStr.slice(0, 7);

  const activeWorkshops = data.workshops.filter((w) => !w.archived && w.status !== 'cancelled');
  const activeWsIds = new Set(activeWorkshops.map((w) => w.id));

  // Include expenses belonging to active workshops as well as any standalone expense not tied to a workshop
  const activeExpenses = data.expenses.filter(
    (e) => !e.workshopId || activeWsIds.has(e.workshopId)
  );

  const monthExpensesList = activeExpenses.filter((e) => e.date.startsWith(monthPrefix));

  // Cashbox (الكيس)
  const totalIncome = activeWorkshops.reduce((s, w) => s + w.paidAmount, 0);
  const monthIncome = activeWorkshops
    .filter(
      (w) =>
        w.updatedAt.startsWith(monthPrefix) ||
        w.startDate.startsWith(monthPrefix) ||
        w.createdAt.startsWith(monthPrefix)
    )
    .reduce((s, w) => s + w.paidAmount, 0);
  const todayInvoicesPaid = data.invoices
    .filter((inv) => (inv.paymentDate || '').startsWith(todayStr))
    .reduce((s, inv) => s + inv.paidAmount, 0);

  const totalExpenses = activeExpenses.reduce((s, e) => s + e.amount, 0);
  const monthExpenses = monthExpensesList.reduce((s, e) => s + e.amount, 0);
  const boxExpenses = activeExpenses
    .filter((e) => e.source === 'workshop_box')
    .reduce((s, e) => s + e.amount, 0);

  const cashSupplierOut =
    data.drogueriePayments.reduce((s, p) => s + p.amount, 0) +
    data.stockPurchases.filter((p) => p.paidNow).reduce((s, p) => s + p.totalCost, 0);

  const netProfit = totalIncome - totalExpenses;
  const monthProfit = monthIncome - monthExpenses;
  const caisseBalance = totalIncome - boxExpenses - cashSupplierOut;

  // Workshops summary + ranking
  const rankedWorkshops = activeWorkshops
    .map((ws) => ({ ws, pf: getWorkshopProfit(ws, activeExpenses) }))
    .sort((a, b) => b.pf.realProfit - a.pf.realProfit);

  const workshops: CentralWorkshopSummary[] = activeWorkshops.map((ws) => {
    const pf = getWorkshopProfit(ws, activeExpenses);
    return {
      workshop: ws,
      id: ws.id,
      title: ws.title,
      status: ws.status,
      clientName: ws.clientName,
      income: ws.paidAmount,
      expenses: pf.totalExpenses,
      profit: pf.realProfit,
      clientRemaining: pf.clientRemaining,
    };
  });

  const bestWorkshop = rankedWorkshops[0]
    ? { ws: rankedWorkshops[0].ws, profit: rankedWorkshops[0].pf.realProfit }
    : undefined;
  const worstWorkshop =
    rankedWorkshops.length > 1
      ? {
          ws: rankedWorkshops[rankedWorkshops.length - 1].ws,
          profit: rankedWorkshops[rankedWorkshops.length - 1].pf.realProfit,
        }
      : undefined;

  // Expenses list
  const expenses: CentralExpenseItem[] = activeExpenses.map((e) => ({
    id: e.id,
    workshopId: e.workshopId,
    category: e.category,
    amount: e.amount,
    date: e.date,
    source: e.source,
  }));

  // Workers summary
  const activeWorkers = data.workers.filter((w) => !w.archived);
  const workers: CentralWorkerSummary[] = activeWorkers.map((w) => {
    const stats = getWorkerStats(w, data.timeEntries, data.advances, nowMs);
    return {
      id: w.id,
      name: w.name,
      salary: stats.earned,
      paid: stats.totalPaid,
      remaining: stats.remaining,
    };
  });
  const workersOwe = workers.reduce((s, w) => s + Math.max(0, w.remaining), 0);

  // Partners settlement owed
  const partnersOwe = activeWorkshops.reduce((sum, ws) => {
    const st = getPartnershipSettlement(ws, activeExpenses, data.advances);
    return sum + st.rows.reduce((ps, r) => ps + Math.max(0, r.balance), 0);
  }, 0);

  // Client debts
  const clientDebtors: CentralDebtorRow[] = workshops
    .filter((w) => w.clientRemaining > 0)
    .sort((a, b) => b.clientRemaining - a.clientRemaining)
    .map((w) => ({
      id: w.id,
      name: w.clientName || w.title,
      amount: w.clientRemaining,
    }));
  const clientsOwe = clientDebtors.reduce((s, c) => s + c.amount, 0);

  // Supplier / Droguerie debts
  const supplierDebtors: CentralDebtorRow[] = data.drogueries
    .map((d) => ({
      id: d.id,
      name: d.name,
      amount: Math.max(0, getDroguerieBalance(d, data.stockPurchases, data.drogueriePayments).balance),
    }))
    .filter((r) => r.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const suppliersOwe = supplierDebtors.reduce((s, d) => s + d.amount, 0);

  const runningWorkshopsCount = activeWorkshops.filter(
    (w) => w.status === 'in_progress' || w.status === 'new'
  ).length;
  const liveTimers = data.timeEntries.filter((te) => te.status === 'running').length;

  return {
    todayStr,
    monthPrefix,
    activeWorkshops,
    activeExpenses,
    workshops,
    expenses,
    workers,
    debts: {
      clientsOwe,
      suppliersOwe,
      workersOwe,
      partnersOwe,
      clientDebtors,
      supplierDebtors,
    },
    cashbox: {
      totalIncome,
      monthIncome,
      todayInvoicesPaid,
      totalExpenses,
      monthExpenses,
      boxExpenses,
      cashSupplierOut,
      netProfit,
      monthProfit,
      caisseBalance,
    },
    counts: {
      workshopsCount: activeWorkshops.length,
      runningWorkshopsCount,
      expensesCount: activeExpenses.length,
      stockCount: data.stockItems.length,
      workersCount: activeWorkers.length,
      clientsCount: data.clients.length,
      drogueriesCount: data.drogueries.length,
      liveTimers,
    },
    rankedWorkshops,
    bestWorkshop,
    worstWorkshop,
  };
}
