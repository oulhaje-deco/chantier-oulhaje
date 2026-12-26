import React from 'react';
import {
  Plus,
  ArrowUpRight,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Receipt,
  Calculator,
  Timer,
  Briefcase,
} from 'lucide-react';
import { useApp } from '../store/useAppStore';
import {
  formatMoney,
  getPartnershipSettlement,
  getWorkerStats,
  getWorkshopProfit,
  getWorkshopProgress,
} from '../utils/calculations';

export const DashboardView: React.FC = () => {
  const { data, t, currency, hideNumbers, setActiveTab, openWorkshop, alerts, nowMs } = useApp();

  const activeWorkshops = data.workshops.filter((w) => !w.archived && w.status !== 'cancelled');
  const activeWsIds = new Set(activeWorkshops.map((w) => w.id));
  const activeExpenses = data.expenses.filter((e) => activeWsIds.has(e.workshopId));
  const runningCount = activeWorkshops.filter((w) => w.status === 'in_progress' || w.status === 'new').length;

  const monthIncome = activeWorkshops.reduce((s, w) => s + w.paidAmount, 0);
  const monthExpenses = activeExpenses.reduce((s, e) => s + e.amount, 0);
  const netProfit = monthIncome - monthExpenses;
  const clientsOwe = activeWorkshops.reduce((s, w) => s + Math.max(0, w.agreedPrice - w.paidAmount), 0);

  const owedToWorkers = data.workers
    .filter((w) => !w.archived)
    .reduce((s, w) => s + Math.max(0, getWorkerStats(w, data.timeEntries, data.advances, nowMs).remaining), 0);

  const owedToPartners = activeWorkshops.reduce((sum, ws) => {
    const st = getPartnershipSettlement(ws, activeExpenses, data.advances);
    return sum + st.rows.reduce((ps, r) => ps + Math.max(0, r.balance), 0);
  }, 0);

  const ranked = activeWorkshops
    .map((ws) => ({ ws, profit: getWorkshopProfit(ws, activeExpenses).realProfit }))
    .sort((a, b) => b.profit - a.profit);
  const best = ranked[0];
  const worst = ranked.length > 1 ? ranked[ranked.length - 1] : undefined;

  const liveTimers = data.timeEntries.filter((te) => te.status === 'running').length;

  return (
    <div className="space-y-6">
      {/* Page Title & Quick Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[13px] text-slate-500 dark:text-slate-400">
            {data.settings.companyName} · {data.settings.city}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug mt-0.5">
            {t.nav.dashboard}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('workshops')}
            className="min-h-[40px] px-3.5 rounded-lg bg-[#0F4C5C] hover:bg-[#0c3d4a] dark:bg-cyan-600 dark:hover:bg-cyan-500 text-white text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t.nav.workshops}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('expenses')}
            className="min-h-[40px] px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-[13px] font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Receipt className="w-4 h-4" />
            <span>{t.nav.expenses}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('quotes')}
            className="min-h-[40px] px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-[13px] font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Calculator className="w-4 h-4" />
            <span>{t.nav.quotes}</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.dashboard.activeWorkshops}</p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-1.5 tabular-nums leading-tight">{runningCount}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {liveTimers} {t.nav.timers}
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.dashboard.monthIncome}</p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-1.5 tabular-nums leading-tight">
            {formatMoney(monthIncome, currency, hideNumbers)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.paid}</p>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.dashboard.monthExpenses}</p>
          <p className="text-xl sm:text-2xl font-bold text-red-600 dark:text-red-400 mt-1.5 tabular-nums leading-tight">
            {formatMoney(monthExpenses, currency, hideNumbers)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">{activeExpenses.length} {t.expenses}</p>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.dashboard.netProfit}</p>
          <p
            className={`text-xl sm:text-2xl font-bold mt-1.5 tabular-nums leading-tight ${
              netProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatMoney(netProfit, currency, hideNumbers)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {netProfit >= 0 ? t.profit : t.loss}
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.dashboard.clientsOwe}</p>
          <p className="text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1.5 tabular-nums leading-tight">
            {formatMoney(clientsOwe, currency, hideNumbers)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.nav.clients}</p>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.dashboard.owedToTeam}</p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-1.5 tabular-nums leading-tight">
            {formatMoney(owedToWorkers + owedToPartners, currency, hideNumbers)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {t.nav.workers}: {formatMoney(owedToWorkers, currency, hideNumbers)}
          </p>
        </div>
      </div>

      {/* Best & Worst Workshop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {best && (
          <button
            type="button"
            onClick={() => openWorkshop(best.ws.id)}
            className="text-start rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 hover:border-emerald-400 dark:hover:border-emerald-600 transition-colors flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4" />
                <span>{t.dashboard.bestWorkshop}</span>
              </p>
              <p className="text-[15px] font-semibold text-slate-900 dark:text-white truncate mt-1">{best.ws.title}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{best.ws.clientName}</p>
            </div>
            <div className="text-end shrink-0">
              <p className="text-lg font-bold tabular-nums leading-tight text-emerald-600 dark:text-emerald-400">
                {formatMoney(best.profit, currency, hideNumbers)}
              </p>
              <ArrowUpRight className="w-4 h-4 text-slate-400 inline mt-1" />
            </div>
          </button>
        )}

        {worst && (
          <button
            type="button"
            onClick={() => openWorkshop(worst.ws.id)}
            className="text-start rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 hover:border-amber-400 dark:hover:border-amber-600 transition-colors flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs text-slate-600 dark:text-slate-400 font-medium flex items-center gap-1.5">
                <TrendingDown className="w-4 h-4" />
                <span>{t.dashboard.worstWorkshop}</span>
              </p>
              <p className="text-[15px] font-semibold text-slate-900 dark:text-white truncate mt-1">{worst.ws.title}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{worst.ws.clientName}</p>
            </div>
            <div className="text-end shrink-0">
              <p
                className={`text-lg font-bold tabular-nums leading-tight ${
                  worst.profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                }`}
              >
                {formatMoney(worst.profit, currency, hideNumbers)}
              </p>
              <ArrowUpRight className="w-4 h-4 text-slate-400 inline mt-1" />
            </div>
          </button>
        )}
      </div>

      {/* Main Split: Active Workshops List & Important Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-[#0F4C5C] dark:text-cyan-400" />
              <span>{t.nav.workshops}</span>
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('workshops')}
              className="text-[13px] font-medium text-[#0F4C5C] dark:text-cyan-400 hover:underline"
            >
              {t.all}
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {activeWorkshops.length === 0 ? (
              <p className="p-6 text-center text-[13px] text-slate-500 dark:text-slate-400">{t.empty}</p>
            ) : (
              activeWorkshops.slice(0, 5).map((ws) => {
                const pf = getWorkshopProfit(ws, activeExpenses);
                const prog = getWorkshopProgress(ws.checklist).overall;
                return (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => openWorkshop(ws.id)}
                  className="w-full px-4 py-3.5 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{ws.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {ws.clientName} · {t.status[ws.status]} · {t.workshopType[ws.workshopType]}
                    </p>
                    <div className="mt-2 flex items-center gap-2 max-w-xs">
                      <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full bg-[#0F4C5C] dark:bg-cyan-400 rounded-full"
                          style={{ width: `${prog}%` }}
                        />
                      </div>
                      <span className="text-xs tabular-nums text-slate-500">{prog}%</span>
                    </div>
                  </div>
                  <div className="sm:text-end shrink-0">
                    <p
                      className={`text-sm font-semibold tabular-nums ${
                        pf.realProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {formatMoney(pf.realProfit, currency, hideNumbers)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      {t.total}: {formatMoney(ws.agreedPrice, currency, hideNumbers)}
                    </p>
                  </div>
                </button>
              );
              })
            )}
          </div>
        </div>

        {/* Alerts & Reminders */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>{t.dashboard.recentAlerts}</span>
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('alerts')}
              className="text-[13px] font-medium text-[#0F4C5C] dark:text-cyan-400 hover:underline"
            >
              {t.all}
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {alerts.length === 0 ? (
              <p className="p-4 text-[13px] text-slate-500">{t.empty}</p>
            ) : (
              alerts.slice(0, 6).map((al) => (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => {
                    if (al.workshopId) openWorkshop(al.workshopId);
                    else if (al.targetTab) setActiveTab(al.targetTab);
                  }}
                  className="w-full px-4 py-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <p
                    className={`text-xs font-semibold ${
                      al.level === 'danger'
                        ? 'text-red-600 dark:text-red-400'
                        : al.level === 'warning'
                          ? 'text-amber-600 dark:text-amber-400'
                          : al.level === 'success'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#0F4C5C] dark:text-cyan-400'
                    }`}
                  >
                    {al.category}
                  </p>
                  <p className="text-[13px] text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">{al.message}</p>
                </button>
              ))
            )}
          </div>
          <div className="p-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('timers')}
              className="w-full min-h-[40px] rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[13px] font-medium text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 tabular-nums"
            >
              <Timer className="w-4 h-4" />
              <span>{t.nav.timers} ({liveTimers})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
