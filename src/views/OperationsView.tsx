import React, { useState, useMemo } from 'react';
import { Plus, Search, Trash2, Play, Pause, StopCircle, Upload, Pencil, X } from 'lucide-react';
import { useApp } from '../store/useAppStore';
import { Worker, WorkerTrade, PayMode } from '../types';
import { tLabel } from '../i18n';
import {
  formatDuration,
  formatMoney,
  getEntryDurationMs,
  getPartnershipSettlement,
  getWorkerStats,
  todayISO,
  uid,
} from '../utils/calculations';

/* ================= #3 GLOBAL EXPENSES ================= */
export const ExpensesView: React.FC = () => {
  const { data, t, currency, hideNumbers, addExpense, updateExpense, deleteExpense, requestConfirm } = useApp();
  const [wsFilter, setWsFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [query, setQuery] = useState('');

  const activeWorkshops = data.workshops.filter((w) => !w.archived);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [wsId, setWsId] = useState(activeWorkshops[0]?.id || '');
  const [cat, setCat] = useState(data.settings.customExpenseCategories[0] || '');
  const [amt, setAmt] = useState('');
  const [source, setSource] = useState<'workshop_box' | 'partner_pocket'>('workshop_box');
  const [paidBy, setPaidBy] = useState(data.settings.ownerName);
  const [note, setNote] = useState('');
  const [receipt, setReceipt] = useState<string | undefined>();

  const effectiveWsId = activeWorkshops.some((w) => w.id === wsId) ? wsId : activeWorkshops[0]?.id || '';
  const effectiveCat = data.settings.customExpenseCategories.includes(cat)
    ? cat
    : data.settings.customExpenseCategories[0] || cat;

  const filtered = useMemo(() => {
    return data.expenses.filter((e) => {
      if (wsFilter !== 'all' && e.workshopId !== wsFilter) return false;
      if (catFilter !== 'all' && e.category !== catFilter) return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return e.note.toLowerCase().includes(q) || e.paidBy.toLowerCase().includes(q) || e.category.toLowerCase().includes(q);
    });
  }, [data.expenses, wsFilter, catFilter, query]);

  const totalFiltered = filtered.reduce((s, e) => s + e.amount, 0);

  const handleReceipt = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const f = ev.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' && setReceipt(reader.result);
    reader.readAsDataURL(f);
    ev.target.value = '';
  };

  const resetForm = () => {
    setEditingId(null);
    setAmt('');
    setNote('');
    setReceipt(undefined);
    setPaidBy(data.settings.ownerName);
    setSource('workshop_box');
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amt);
    if (!num || num <= 0 || !effectiveWsId) return;
    if (editingId) {
      const existing = data.expenses.find((x) => x.id === editingId);
      if (existing) {
        updateExpense({
          ...existing,
          workshopId: effectiveWsId,
          category: effectiveCat,
          amount: num,
          paidBy: paidBy.trim() || data.settings.ownerName,
          source,
          note: note.trim(),
          receiptImage: receipt,
        });
      }
    } else {
      addExpense({
        id: uid('exp'),
        workshopId: effectiveWsId,
        category: effectiveCat,
        amount: num,
        date: todayISO(),
        paidBy: paidBy.trim() || data.settings.ownerName,
        source,
        note: note.trim(),
        receiptImage: receipt,
        createdAt: new Date().toISOString(),
      });
    }
    resetForm();
  };

  const startEdit = (exp: (typeof data.expenses)[number]) => {
    setEditingId(exp.id);
    setWsId(exp.workshopId);
    setCat(exp.category);
    setAmt(String(exp.amount));
    setSource(exp.source);
    setPaidBy(exp.paidBy);
    setNote(exp.note);
    setReceipt(exp.receiptImage);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.expenses}</h1>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {t.total}: <strong className="font-semibold text-red-600 dark:text-red-400">{formatMoney(totalFiltered, currency, hideNumbers)}</strong>
          </p>
        </div>
      </div>

      <form
        onSubmit={handleAdd}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5"
      >
        <select
          value={effectiveWsId}
          onChange={(e) => setWsId(e.target.value)}
          className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        >
          {activeWorkshops.map((w) => (
            <option key={w.id} value={w.id}>{w.title}</option>
          ))}
        </select>
        <select
          value={effectiveCat}
          onChange={(e) => setCat(e.target.value)}
          className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        >
          {data.settings.customExpenseCategories.map((c) => (
            <option key={c} value={c}>{tLabel(c, t)}</option>
          ))}
        </select>
        <input
          required
          min="1"
          type="number"
          value={amt}
          onChange={(e) => setAmt(e.target.value)}
          placeholder={t.amount}
          className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
        />
        <select
          value={source}
          onChange={(e) => setSource(e.target.value as 'workshop_box' | 'partner_pocket')}
          className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        >
          <option value="workshop_box">{t.expenseSource.workshop_box}</option>
          <option value="partner_pocket">{t.expenseSource.partner_pocket}</option>
        </select>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t.note}
          className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        />
        <div className="flex gap-1.5">
          <label className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer text-[13px] text-slate-600 dark:text-slate-300" title={t.ops.attachReceipt}>
            <Upload className="w-4 h-4" />
            <input type="file" accept="image/*" onChange={handleReceipt} className="hidden" />
          </label>
          <button
            type="submit"
            disabled={!effectiveWsId}
            className="flex-1 min-h-[40px] rounded-lg bg-[#0F4C5C] disabled:opacity-50 text-white text-[13px] font-semibold flex items-center justify-center gap-1"
          >
            <Plus className="w-4 h-4" />
            <span>{editingId ? t.save : t.add}</span>
          </button>
          {editingId && (
            <button
              type="button"
              aria-label={t.cancel}
              title={t.cancel}
              onClick={resetForm}
              className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <input
          value={paidBy}
          onChange={(e) => setPaidBy(e.target.value)}
          placeholder={t.paidBy}
          className="sm:col-span-2 min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        />
        {receipt && (
          <div className="flex items-center gap-2 self-center">
            <span className="text-xs text-emerald-600">{t.ops.receiptAttached}</span>
            <button
              type="button"
              aria-label={t.delete}
              onClick={() => setReceipt(undefined)}
              className="text-xs text-slate-400 hover:text-red-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </form>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.search}
            className="w-full min-h-[40px] ps-9 pe-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <select
          value={wsFilter}
          onChange={(e) => setWsFilter(e.target.value)}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        >
          <option value="all">{t.ops.allWorkshops}</option>
          {data.workshops.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}
        </select>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        >
          <option value="all">{t.ops.allCategories}</option>
          {data.settings.customExpenseCategories.map((c) => <option key={c} value={c}>{tLabel(c, t)}</option>)}
        </select>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
              <th className="text-start p-3 font-medium">{t.ops.workshopCol}</th>
              <th className="text-start p-3 font-medium">{t.category}</th>
              <th className="text-start p-3 font-medium">{t.ops.sourceWhoCol}</th>
              <th className="text-start p-3 font-medium">{t.date}</th>
              <th className="text-start p-3 font-medium">{t.amount}</th>
              <th className="text-end p-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-[13px] text-slate-500 dark:text-slate-400">
                  {t.empty}
                </td>
              </tr>
            ) : (
              filtered.map((e) => {
                const ws = data.workshops.find((w) => w.id === e.workshopId);
                return (
                  <tr key={e.id}>
                    <td className="p-3 font-medium text-slate-900 dark:text-white">{ws?.title || '-'}</td>
                    <td className="p-3 text-slate-600 dark:text-slate-300">
                      {tLabel(e.category, t)}{e.note ? ` · ${e.note}` : ''}
                    </td>
                    <td className="p-3 text-slate-500 dark:text-slate-400">
                      {e.paidBy} · {t.expenseSource[e.source]}
                    </td>
                    <td className="p-3 tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">{e.date}</td>
                    <td className="p-3 font-semibold tabular-nums text-red-600 dark:text-red-400 whitespace-nowrap">
                      {formatMoney(e.amount, currency, hideNumbers)}
                    </td>
                    <td className="p-3 text-end whitespace-nowrap">
                      <button
                        type="button"
                        aria-label={t.edit}
                        title={t.edit}
                        onClick={() => startEdit(e)}
                        className="text-slate-400 hover:text-[#0F4C5C] dark:hover:text-cyan-400 p-1"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={t.delete}
                        title={t.delete}
                        onClick={() =>
                          requestConfirm({
                            title: t.delete,
                            message: t.workshops.confirmDeleteExpense,
                            onConfirm: () => deleteExpense(e.id),
                          })
                        }
                        className="text-slate-400 hover:text-red-600 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ================= #4 WORKERS ================= */
export const WorkersView: React.FC = () => {
  const { data, t, currency, hideNumbers, upsertWorker, deleteWorker, requestConfirm, nowMs } = useApp();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [trade, setTrade] = useState<WorkerTrade>('painter');
  const [payMode, setPayMode] = useState<PayMode>('day');
  const [dailyRate, setDailyRate] = useState(String(data.settings.defaultDailyRate));
  const [hourlyRate, setHourlyRate] = useState(String(data.settings.defaultHourlyRate));

  const workers = data.workers.filter((w) => {
    if (w.archived) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return w.name.toLowerCase().includes(q) || w.phone.includes(q);
  });

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPhone('');
    setTrade('painter');
    setPayMode('day');
    setDailyRate(String(data.settings.defaultDailyRate));
    setHourlyRate(String(data.settings.defaultHourlyRate));
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const safeDay = Math.max(1, Number(dailyRate) || data.settings.defaultDailyRate || 180);
    const safeHour = Math.max(1, Number(hourlyRate) || data.settings.defaultHourlyRate || 25);
    if (editingId) {
      const existing = data.workers.find((x) => x.id === editingId);
      if (existing) {
        upsertWorker({
          ...existing,
          name: name.trim(),
          phone: phone.trim(),
          trade,
          payMode,
          dailyRate: safeDay,
          hourlyRate: safeHour,
        });
      }
    } else {
      const w: Worker = {
        id: uid('wrk'),
        name: name.trim(),
        phone: phone.trim(),
        trade,
        payMode,
        dailyRate: safeDay,
        hourlyRate: safeHour,
        totalPaidManual: 0,
        createdAt: new Date().toISOString(),
      };
      upsertWorker(w);
    }
    resetForm();
  };

  const startEdit = (w: Worker) => {
    setEditingId(w.id);
    setName(w.name);
    setPhone(w.phone);
    setTrade(w.trade);
    setPayMode(w.payMode);
    setDailyRate(String(w.dailyRate));
    setHourlyRate(String(w.hourlyRate));
  };

  return (
    <div className="space-y-5">
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.workers}</h1>

      <form
        onSubmit={handleAdd}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5"
      >
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t.ops.workerName}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        />
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder={t.phone}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
        />
        <select
          value={trade}
          onChange={(e) => setTrade(e.target.value as WorkerTrade)}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        >
          <option value="painter">{t.trade.painter}</option>
          <option value="assistant">{t.trade.assistant}</option>
          <option value="master">{t.trade.master}</option>
          <option value="other">{t.trade.other}</option>
        </select>
        <select
          value={payMode}
          onChange={(e) => setPayMode(e.target.value as PayMode)}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        >
          <option value="day">{t.payMode.day}</option>
          <option value="hour">{t.payMode.hour}</option>
        </select>
        <input
          type="number"
          min="1"
          value={payMode === 'day' ? dailyRate : hourlyRate}
          onChange={(e) => (payMode === 'day' ? setDailyRate(e.target.value) : setHourlyRate(e.target.value))}
          placeholder={payMode === 'day' ? t.ops.dayRate : t.ops.hourRate}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
        />
        <div className="flex gap-1.5">
          <button
            type="submit"
            className="flex-1 min-h-[40px] rounded-lg bg-[#0F4C5C] text-white text-[13px] font-semibold flex items-center justify-center gap-1"
          >
            <Plus className="w-4 h-4" />
            <span>{editingId ? t.save : t.add}</span>
          </button>
          {editingId && (
            <button
              type="button"
              aria-label={t.cancel}
              title={t.cancel}
              onClick={resetForm}
              className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.search}
          className="w-full min-h-[40px] ps-9 pe-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        />
      </div>

      {workers.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
          {t.empty}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {workers.map((w) => {
            const st = getWorkerStats(w, data.timeEntries, data.advances, nowMs);
            return (
              <div
                key={w.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs text-[#0F4C5C] dark:text-cyan-400 font-medium">
                      {t.trade[w.trade]} · {t.payMode[w.payMode]}
                    </p>
                    <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white mt-0.5 leading-snug">{w.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">{w.phone}</p>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      aria-label={t.edit}
                      title={t.edit}
                      onClick={() => startEdit(w)}
                      className="text-slate-400 hover:text-[#0F4C5C] dark:hover:text-cyan-400 p-1"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={t.delete}
                      title={t.delete}
                      onClick={() =>
                        requestConfirm({
                          title: t.delete,
                          message: t.ops.confirmArchiveWorker.replace('{name}', w.name),
                          onConfirm: () => deleteWorker(w.id),
                        })
                      }
                      className="text-slate-400 hover:text-red-600 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{t.ops.workRate}</span>
                    <p className="text-sm font-semibold tabular-nums mt-0.5">
                      {formatMoney(w.payMode === 'day' ? w.dailyRate : w.hourlyRate, currency, hideNumbers)} / {w.payMode === 'day' ? t.payMode.perDay : t.payMode.perHour}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{t.ops.loggedDuration}</span>
                    <p className="text-sm font-semibold tabular-nums mt-0.5">
                      {st.totalDays} {t.ops.daysUnit} ({st.totalHours}h)
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{t.ops.advancesPaid}</span>
                    <p className="text-sm font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                      {formatMoney(st.totalPaid, currency, hideNumbers)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{t.ops.remainingForHim}</span>
                    <p
                      className={`text-sm font-semibold tabular-nums mt-0.5 ${
                        st.remaining >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {formatMoney(st.remaining, currency, hideNumbers)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ================= #5 GLOBAL TIMERS ================= */
export const TimersView: React.FC = () => {
  const { data, t, currency, hideNumbers, startTimer, togglePauseTimer, stopTimer, nowMs } = useApp();
  const eligibleWorkshops = data.workshops.filter((w) => !w.archived && w.workshopType !== 'materials_only');
  const activeWorkers = data.workers.filter((w) => !w.archived);
  const [wsId, setWsId] = useState(eligibleWorkshops[0]?.id || '');
  const [workerId, setWorkerId] = useState(activeWorkers[0]?.id || '');

  const effectiveWsId = eligibleWorkshops.some((w) => w.id === wsId) ? wsId : eligibleWorkshops[0]?.id || '';
  const effectiveWorkerId = activeWorkers.some((w) => w.id === workerId) ? workerId : activeWorkers[0]?.id || '';

  return (
    <div className="space-y-5">
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.timers}</h1>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row gap-2.5">
        <select
          value={effectiveWsId}
          onChange={(e) => setWsId(e.target.value)}
          className="flex-1 min-h-[42px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        >
          {eligibleWorkshops.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}
        </select>
        <select
          value={effectiveWorkerId}
          onChange={(e) => setWorkerId(e.target.value)}
          className="flex-1 min-h-[42px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        >
          {activeWorkers.map((w) => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={!effectiveWsId || !effectiveWorkerId}
          onClick={() => {
            const w = activeWorkers.find((x) => x.id === effectiveWorkerId);
            if (w && effectiveWsId) startTimer(effectiveWsId, 'worker', w.id, w.name);
          }}
          className="min-h-[42px] px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[13px] font-semibold flex items-center justify-center gap-2"
        >
          <Play className="w-4 h-4" />
          <span>{t.workshops.startTimerBtn}</span>
        </button>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
        {data.timeEntries.length === 0 ? (
          <p className="p-6 text-center text-[13px] text-slate-500 dark:text-slate-400">{t.empty}</p>
        ) : (
          data.timeEntries.map((te) => {
            const ws = data.workshops.find((w) => w.id === te.workshopId);
            const ms = getEntryDurationMs(te, nowMs);
            const hrs = ms / 3600000;
            const cost = te.payModeSnapshot === 'hour' ? hrs * te.rateSnapshot : (hrs / 8) * te.rateSnapshot;
            const stText =
              te.status === 'running'
                ? t.status.in_progress
                : te.status === 'paused'
                  ? '⏸'
                  : t.status.completed;
            return (
              <div key={te.id} className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {te.personName} · <span className="font-normal text-slate-500">{ws?.title || '-'}</span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    {te.startTime.slice(0, 16).replace('T', ' ')}
                    {te.endTime ? ` → ${te.endTime.slice(11, 16)}` : ` · ${stText}`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-end">
                    <p className="text-lg font-bold tabular-nums leading-tight text-[#0F4C5C] dark:text-cyan-400">
                      {formatDuration(ms)}
                    </p>
                    <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {formatMoney(cost, currency, hideNumbers)}
                    </p>
                  </div>
                  {te.status !== 'stopped' && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        aria-label={te.status === 'running' ? 'Pause' : 'Resume'}
                        title={te.status === 'running' ? 'Pause' : 'Resume'}
                        onClick={() => togglePauseTimer(te.id)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300"
                      >
                        {te.status === 'running' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        aria-label="Stop"
                        title="Stop"
                        onClick={() => stopTimer(te.id)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-300"
                      >
                        <StopCircle className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

/* ================= #6 ADVANCES & SETTLEMENTS ================= */
export const SettlementsView: React.FC = () => {
  const { data, t, currency, hideNumbers, addAdvance, deleteAdvance, openWorkshop, requestConfirm } = useApp();
  const activeWorkshops = data.workshops.filter((w) => !w.archived);
  const [wsId, setWsId] = useState(activeWorkshops[0]?.id || '');
  const [personType, setPersonType] = useState<'worker' | 'partner'>('worker');
  const [personId, setPersonId] = useState(data.workers.find((w) => !w.archived)?.id || '');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const effectiveWsId = activeWorkshops.some((w) => w.id === wsId) ? wsId : activeWorkshops[0]?.id || '';
  const selectedWs = activeWorkshops.find((w) => w.id === effectiveWsId);
  const peopleOptions =
    personType === 'worker'
      ? data.workers.filter((w) => !w.archived).map((w) => ({ id: w.id, name: w.name }))
      : (selectedWs?.partners || []).map((p) => ({ id: p.id, name: p.name }));
  const effectivePersonId = peopleOptions.some((p) => p.id === personId)
    ? personId
    : peopleOptions[0]?.id || '';

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    const chosen = peopleOptions.find((p) => p.id === effectivePersonId);
    if (!num || num <= 0 || !chosen || !effectiveWsId) return;
    addAdvance({
      id: uid('adv'),
      workshopId: effectiveWsId,
      personType,
      personId: chosen.id,
      personName: chosen.name,
      amount: num,
      date: todayISO(),
      note: note.trim(),
      createdAt: new Date().toISOString(),
    });
    setAmount('');
    setNote('');
  };

  return (
    <div className="space-y-5">
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.settlements}</h1>

      <form
        onSubmit={handleAdd}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5"
      >
        <select
          value={effectiveWsId}
          onChange={(e) => setWsId(e.target.value)}
          className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        >
          {activeWorkshops.map((w) => (
            <option key={w.id} value={w.id}>{w.title}</option>
          ))}
        </select>
        <select
          value={personType}
          onChange={(e) => setPersonType(e.target.value as 'worker' | 'partner')}
          className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        >
          <option value="worker">{t.worker}</option>
          <option value="partner">{t.partner}</option>
        </select>
        <select
          value={effectivePersonId}
          disabled={peopleOptions.length === 0}
          onChange={(e) => setPersonId(e.target.value)}
          className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm disabled:opacity-60"
        >
          {peopleOptions.length === 0 ? (
            <option value="">{personType === 'partner' ? t.workshops.soloWorkshop : t.empty}</option>
          ) : (
            peopleOptions.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))
          )}
        </select>
        <input
          required
          min="1"
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={t.ops.advanceAmount}
          className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
        />
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t.note}
          className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        />
        <button
          type="submit"
          disabled={!effectiveWsId || !effectivePersonId}
          className="min-h-[40px] rounded-lg bg-[#0F4C5C] disabled:opacity-50 text-white text-[13px] font-semibold"
        >
          {t.ops.recordAdvance}
        </button>
      </form>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
        {data.advances.length === 0 ? (
          <p className="p-6 text-center text-[13px] text-slate-500 dark:text-slate-400">{t.empty}</p>
        ) : (
          data.advances.map((a) => (
            <div key={a.id} className="px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {a.personName} · {a.personType === 'partner' ? t.partner : t.worker}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">{a.date} {a.note ? `· ${a.note}` : ''}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-sm font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {formatMoney(a.amount, currency, hideNumbers)}
                </span>
                <button
                  type="button"
                  aria-label={t.delete}
                  title={t.delete}
                  onClick={() =>
                    requestConfirm({
                      title: t.delete,
                      message: t.ops.confirmDeleteAdvance,
                      onConfirm: () => deleteAdvance(a.id),
                    })
                  }
                  className="text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.workshops
          .filter((w) => !w.archived && w.partners.length > 0)
          .map((ws) => {
            const st = getPartnershipSettlement(ws, data.expenses, data.advances);
            return (
              <div
                key={ws.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">{ws.title}</h3>
                  <button
                    type="button"
                    onClick={() => openWorkshop(ws.id)}
                    className="text-[13px] font-medium text-[#0F4C5C] dark:text-cyan-400 hover:underline"
                  >
                    {t.ops.settlementPage}
                  </button>
                </div>
                {st.rows.map((r) => (
                  <div key={r.partner.id} className="flex items-center justify-between text-[13px]">
                    <span className="tabular-nums">{r.partner.name} ({r.partner.sharePercent}%)</span>
                    <span className={`font-semibold tabular-nums ${r.balance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                      {formatMoney(r.balance, currency, hideNumbers)}
                    </span>
                  </div>
                ))}
              </div>
            );
          })}
      </div>
    </div>
  );
};
