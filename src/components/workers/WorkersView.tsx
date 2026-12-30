import React, { useMemo, useState } from 'react';
import { Plus, Search, RotateCcw } from 'lucide-react';
import { useApp } from '../../store/useAppStore';
import { Worker } from '../../types';
import { formatMoney, getWorkerDetailedStats } from '../../utils/calculations';
import { ALL_WORKER_TRADES, getWorkerInitials } from './workerLabels';
import { WorkerFormModal } from './WorkerFormModal';
import { WorkerProfilePage } from './WorkerProfilePage';

export const WorkersView: React.FC = () => {
  const { data, t, currency, hideNumbers, upsertWorker, deleteWorker, nowMs } = useApp();

  const [query, setQuery] = useState('');
  const [tradeFilter, setTradeFilter] = useState<string>('all');
  const [workshopFilter, setWorkshopFilter] = useState<string>('all');
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null);

  const activeWorkers = useMemo(
    () => data.workers.filter((w) => !w.archived),
    [data.workers]
  );

  const workshops = useMemo(
    () => data.workshops.filter((w) => !w.archived),
    [data.workshops]
  );

  const filteredWorkers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeWorkers.filter((w) => {
      if (tradeFilter !== 'all' && w.trade !== tradeFilter) return false;
      if (workshopFilter !== 'all' && w.currentWorkshopId !== workshopFilter) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        (w.nameAr || '').toLowerCase().includes(q) ||
        w.phone.toLowerCase().includes(q) ||
        (w.cin || '').toLowerCase().includes(q) ||
        (w.specialty || '').toLowerCase().includes(q)
      );
    });
  }, [activeWorkers, query, tradeFilter, workshopFilter]);

  const summary = useMemo(() => {
    let totalRemaining = 0;
    let totalMonthDays = 0;
    for (const w of activeWorkers) {
      const st = getWorkerDetailedStats(w, data.timeEntries, data.advances, nowMs);
      totalRemaining += Math.max(0, st.remaining);
      totalMonthDays += st.monthDays;
    }
    return {
      count: activeWorkers.length,
      totalRemaining: Math.round(totalRemaining),
      totalMonthDays: Math.round(totalMonthDays * 10) / 10,
    };
  }, [activeWorkers, data.timeEntries, data.advances, nowMs]);

  const selectedWorker = selectedWorkerId
    ? activeWorkers.find((w) => w.id === selectedWorkerId) || null
    : null;

  const hasFilters = Boolean(query.trim()) || tradeFilter !== 'all' || workshopFilter !== 'all';

  const handleOpenAdd = () => {
    setEditingWorker(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (worker: Worker) => {
    setEditingWorker(worker);
    setFormOpen(true);
  };

  const handleSaved = (worker: Worker) => {
    upsertWorker(worker);
    setFormOpen(false);
    setEditingWorker(null);
    if (selectedWorkerId === worker.id) {
      setSelectedWorkerId(worker.id);
    }
  };

  if (selectedWorker) {
    return (
      <>
        <WorkerProfilePage
          worker={selectedWorker}
          onBack={() => setSelectedWorkerId(null)}
          onEdit={() => handleOpenEdit(selectedWorker)}
          onDelete={() => {
            deleteWorker(selectedWorker.id);
            setSelectedWorkerId(null);
          }}
        />
        {formOpen && (
          <WorkerFormModal
            initialWorker={editingWorker}
            onClose={() => {
              setFormOpen(false);
              setEditingWorker(null);
            }}
            onSaved={handleSaved}
          />
        )}
      </>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
            Ouvriers / الخدامة
          </h1>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {summary.count} عامل · {summary.totalMonthDays} نهار هاد الشهر · باقي مستحق{' '}
            <strong className="font-semibold text-emerald-600 dark:text-emerald-400">
              {formatMoney(summary.totalRemaining, currency, hideNumbers)}
            </strong>
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="min-h-[42px] px-5 rounded-lg bg-[#0F4C5C] hover:bg-[#0c3d4a] dark:bg-cyan-600 dark:hover:bg-cyan-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter</span>
        </button>
      </div>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="قلب بالسمية، الرقم، أو CIN..."
            className="w-full min-h-[42px] ps-9 pe-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F4C5C]/25 focus:border-[#0F4C5C]"
          />
        </div>
        <select
          value={tradeFilter}
          onChange={(e) => setTradeFilter(e.target.value)}
          aria-label="فلتر بالمهنة"
          className="min-h-[42px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
        >
          <option value="all">كل المهن</option>
          {ALL_WORKER_TRADES.map((tr) => (
            <option key={tr} value={tr}>
              {t.trade[tr]}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <select
            value={workshopFilter}
            onChange={(e) => setWorkshopFilter(e.target.value)}
            aria-label="فلتر بالشانطي"
            className="flex-1 min-w-0 min-h-[42px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value="all">كل الشانطيات</option>
            {workshops.map((w) => (
              <option key={w.id} value={w.id}>
                {w.title}
              </option>
            ))}
          </select>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setTradeFilter('all');
                setWorkshopFilter('all');
              }}
              aria-label="إعادة ضبط الفلتر"
              title="إعادة ضبط الفلتر"
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Essential-Only Worker Cards Grid */}
      {filteredWorkers.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {hasFilters
              ? 'ما لقينا حتى عامل بهاد البحث أو الفلتر.'
              : 'باقي ما كاين حتى عامل مسجل دابا.'}
          </p>
          <button
            type="button"
            onClick={
              hasFilters
                ? () => {
                    setQuery('');
                    setTradeFilter('all');
                    setWorkshopFilter('all');
                  }
                : handleOpenAdd
            }
            className="min-h-[40px] px-4 rounded-lg bg-[#0F4C5C] text-white text-sm font-semibold inline-flex items-center gap-1.5"
          >
            {hasFilters ? <RotateCcw className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{hasFilters ? 'إلغاء الفلتر' : 'أضف أول عامل'}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredWorkers.map((w) => {
            const st = getWorkerDetailedStats(w, data.timeEntries, data.advances, nowMs);
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => setSelectedWorkerId(w.id)}
                className="text-start rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0F4C5C]/50 dark:hover:border-cyan-500/50 p-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C5C]/40"
              >
                {/* Photo + Name + Profession */}
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                    {w.photo ? (
                      <img
                        src={w.photo}
                        alt={w.nameAr || w.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-base font-bold text-[#0F4C5C] dark:text-cyan-400">
                        {getWorkerInitials(w.name, w.nameAr)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[15px] font-bold text-slate-900 dark:text-white truncate leading-snug">
                      {w.nameAr || w.name}
                    </h3>
                    <p className="text-xs font-medium text-[#0F4C5C] dark:text-cyan-400 mt-0.5 truncate">
                      {t.trade[w.trade]}
                    </p>
                  </div>
                </div>

                {/* Essential 3 Metrics: Daily Rate, Worked Days This Month, Remaining Owed */}
                <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2.5">
                  <div className="min-w-0">
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      الأجر/النهار
                    </span>
                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5 truncate">
                      {formatMoney(w.dailyRate, currency, hideNumbers)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      هاد الشهر
                    </span>
                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5 truncate">
                      {st.monthDays} نهار
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      باقي كيتسال
                    </span>
                    <span
                      className={`block text-sm font-semibold tabular-nums mt-0.5 truncate ${
                        st.remaining > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : st.remaining < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {formatMoney(st.remaining, currency, hideNumbers)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {formOpen && (
        <WorkerFormModal
          initialWorker={editingWorker}
          onClose={() => {
            setFormOpen(false);
            setEditingWorker(null);
          }}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
};
