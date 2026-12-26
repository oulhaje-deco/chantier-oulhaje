import React, { useState, useMemo } from 'react';
import { Plus, Search, Archive, RotateCcw, Trash2, X } from 'lucide-react';
import { useApp } from '../store/useAppStore';
import { Workshop, WorkshopStatus, WorkshopType, WorkshopConditions } from '../types';
import { tLabel } from '../i18n';
import {
  buildSmartChecklist,
  formatMoney,
  getWorkshopProfit,
  getWorkshopProgress,
  todayISO,
  uid,
} from '../utils/calculations';

export const WorkshopsView: React.FC = () => {
  const {
    data,
    t,
    currency,
    hideNumbers,
    openWorkshop,
    upsertWorkshop,
    archiveWorkshop,
    deleteWorkshop,
    requestConfirm,
    showToast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | WorkshopStatus>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientAddress, setClientAddress] = useState(data.settings.city);
  const [serviceType, setServiceType] = useState(data.settings.customServiceTypes[0] || '');
  const [serviceDescription, setServiceDescription] = useState('');
  const [workshopType, setWorkshopType] = useState<WorkshopType>('labor_materials');
  const [agreedPrice, setAgreedPrice] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [expectedMargin, setExpectedMargin] = useState(String(data.rates.defaultProfitPercent));
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState(todayISO());
  const [conditions, setConditions] = useState<WorkshopConditions>({
    surfaceState: 'new',
    hasHumidity: false,
    hasHoles: false,
    hasCracks: false,
    hasOldPaint: false,
    workTier: 'jotun_clean',
    rooms: [t.roomKind.salon, t.roomKind.bedroom],
  });
  const [roomsInput, setRoomsInput] = useState(`${t.roomKind.salon}, ${t.roomKind.bedroom}`);

  const filtered = useMemo(() => {
    return data.workshops.filter((w) => {
      if (Boolean(w.archived) !== showArchived) return false;
      if (statusFilter !== 'all' && w.status !== statusFilter) return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        w.title.toLowerCase().includes(q) ||
        w.clientName.toLowerCase().includes(q) ||
        w.clientPhone.includes(q) ||
        w.serviceType.toLowerCase().includes(q)
      );
    });
  }, [data.workshops, showArchived, statusFilter, query]);

  const effectiveServiceType = data.settings.customServiceTypes.includes(serviceType)
    ? serviceType
    : data.settings.customServiceTypes[0] || serviceType;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !clientName.trim()) return;
    if (startDate && endDate && endDate < startDate) {
      showToast(`${t.workshops.endDateLabel} ≥ ${t.workshops.startDateLabel}`);
      return;
    }
    const safePrice = Math.max(0, Number(agreedPrice) || 0);
    const safePaid = Math.max(0, Number(paidAmount) || 0);
    const safeMargin = Math.max(0, Math.min(100, Number(expectedMargin) || 0));
    const rooms = roomsInput
      .split(/[،,]/)
      .map((r) => r.trim())
      .filter(Boolean);
    const finalConditions: WorkshopConditions = { ...conditions, rooms: rooms.length ? rooms : [t.roomKind.salon] };

    const ws: Workshop = {
      id: uid('ws'),
      title: title.trim(),
      clientId: uid('cli'),
      clientName: clientName.trim(),
      clientPhone: clientPhone.trim(),
      clientAddress: clientAddress.trim(),
      serviceType: effectiveServiceType,
      serviceDescription: serviceDescription.trim(),
      workshopType,
      agreedPrice: safePrice,
      paidAmount: safePaid,
      expectedProfitMargin: safeMargin || 35,
      startDate,
      endDate,
      status: 'new',
      partnersLocked: false,
      partners: [],
      conditions: finalConditions,
      checklist: buildSmartChecklist(finalConditions, { ...t.checklistTemplates, general: t.general }),
      assignedWorkerIds: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    upsertWorkshop(ws);
    setModalOpen(false);
    setTitle('');
    setClientName('');
    setClientPhone('');
    setServiceDescription('');
    setAgreedPrice('');
    setPaidAmount('');
    openWorkshop(ws.id);
  };

  const statusColor = (st: WorkshopStatus) => {
    switch (st) {
      case 'in_progress':
        return 'text-sky-700 dark:text-sky-400';
      case 'completed':
      case 'paid':
      case 'settled':
        return 'text-emerald-700 dark:text-emerald-400';
      case 'cancelled':
        return 'text-red-600 dark:text-red-400';
      default:
        return 'text-slate-600 dark:text-slate-400';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.workshops}</h1>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {filtered.length} {showArchived ? t.archived : t.active}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className={`min-h-[40px] px-3.5 rounded-lg border text-[13px] font-medium flex items-center gap-1.5 whitespace-nowrap ${
              showArchived
                ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Archive className="w-4 h-4" />
            <span>{showArchived ? t.active : t.archived}</span>
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="min-h-[40px] px-4 rounded-lg bg-[#0F4C5C] hover:bg-[#0c3d4a] dark:bg-cyan-600 text-white text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t.add}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.search}
            className="w-full min-h-[42px] ps-9 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F4C5C]/30"
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 overflow-x-auto">
          {(['all', 'new', 'in_progress', 'completed', 'paid', 'settled', 'cancelled'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {st === 'all' ? t.all : t.status[st]}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
          {t.empty}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((ws) => {
            const pf = getWorkshopProfit(ws, data.expenses);
            const prog = getWorkshopProgress(ws.checklist).overall;
            return (
              <div
                key={ws.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-3 hover:border-[#0F4C5C]/50 dark:hover:border-cyan-500/50 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openWorkshop(ws.id)}
                    className="text-start min-w-0 flex-1"
                  >
                    <p className={`text-xs font-medium ${statusColor(ws.status)}`}>
                      {t.status[ws.status]} · {t.workshopType[ws.workshopType]}
                    </p>
                    <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white truncate mt-0.5 leading-snug">
                      {ws.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                      {ws.clientName} · {ws.startDate}
                    </p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {ws.archived ? (
                      <button
                        type="button"
                        onClick={() => archiveWorkshop(ws.id, false)}
                        title={t.restore}
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          requestConfirm({
                            title: t.delete,
                            message: t.workshops.confirmDelete.replace('{name}', ws.title),
                            requirePin: data.settings.pinEnabled,
                            onConfirm: () => deleteWorkshop(ws.id),
                          })
                        }
                        title={t.delete}
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                    <span>{tLabel(ws.serviceType, t)}</span>
                    <span className="tabular-nums font-medium">{prog}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full bg-[#0F4C5C] dark:bg-cyan-400 rounded-full"
                      style={{ width: `${prog}%` }}
                    />
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t.total}</p>
                    <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {formatMoney(ws.agreedPrice, currency, hideNumbers)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t.expenses}</p>
                    <p className="text-sm font-semibold tabular-nums text-red-600 dark:text-red-400 mt-0.5">
                      {formatMoney(pf.totalExpenses, currency, hideNumbers)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t.profit}</p>
                    <p
                      className={`text-sm font-semibold tabular-nums mt-0.5 ${
                        pf.realProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {formatMoney(pf.realProfit, currency, hideNumbers)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openWorkshop(ws.id)}
                  className="min-h-[38px] w-full rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[13px] font-medium text-slate-800 dark:text-slate-200 transition-colors"
                >
                  {t.workshops.openDetails}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 my-8 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t.workshops.newWorkshop}</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="sm:col-span-2 block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t.workshops.titleLabel}</span>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </label>

              <label>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t.workshops.clientNameLabel}</span>
                <input
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </label>

              <label>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t.workshops.phoneLabel}</span>
                <input
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </label>

              <label className="sm:col-span-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t.workshops.addressLabel}</span>
                <input
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </label>

              <label className="sm:col-span-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t.workshops.typeLabel}</span>
                <select
                  value={workshopType}
                  onChange={(e) => setWorkshopType(e.target.value as WorkshopType)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  <option value="labor_only">{t.workshopType.labor_only} — {t.workshopTypeHint.labor_only}</option>
                  <option value="labor_materials">{t.workshopType.labor_materials} — {t.workshopTypeHint.labor_materials}</option>
                  <option value="materials_only">{t.workshopType.materials_only} — {t.workshopTypeHint.materials_only}</option>
                </select>
              </label>

              <label>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t.workshops.serviceTypeLabel}</span>
                <select
                  value={effectiveServiceType}
                  onChange={(e) => setServiceType(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  {data.settings.customServiceTypes.map((st) => (
                    <option key={st} value={st}>{tLabel(st, t)}</option>
                  ))}
                </select>
              </label>

              <label>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t.workshops.expectedMarginLabel}</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={expectedMargin}
                  onChange={(e) => setExpectedMargin(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
                />
              </label>

              <label>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t.workshops.agreedPriceLabel}</span>
                <input
                  type="number"
                  min="0"
                  value={agreedPrice}
                  onChange={(e) => setAgreedPrice(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
                />
              </label>

              <label>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t.workshops.depositLabel}</span>
                <input
                  type="number"
                  min="0"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
                />
              </label>

              <label>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t.workshops.startDateLabel}</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
                />
              </label>

              <label>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t.workshops.endDateLabel}</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
                />
              </label>

              <label className="sm:col-span-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t.workshops.roomsLabel}</span>
                <input
                  value={roomsInput}
                  onChange={(e) => setRoomsInput(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </label>

              <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  {t.workshops.conditionsTitle}
                </p>
                <div className="grid grid-cols-2 gap-2 mb-2">
                  <select
                    value={conditions.surfaceState}
                    onChange={(e) => setConditions((c) => ({ ...c, surfaceState: e.target.value as 'new' | 'old' }))}
                    className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  >
                    <option value="new">{t.workshops.surfaceNew}</option>
                    <option value="old">{t.workshops.surfaceOld}</option>
                  </select>
                  <select
                    value={conditions.workTier}
                    onChange={(e) =>
                      setConditions((c) => ({
                        ...c,
                        workTier: e.target.value as 'simple' | 'jotun_clean' | 'decor',
                      }))
                    }
                    className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  >
                    <option value="simple">{t.workshops.tierSimple}</option>
                    <option value="jotun_clean">{t.workshops.tierJotun}</option>
                    <option value="decor">{t.workshops.tierDecor}</option>
                  </select>
                </div>
                <div className="flex flex-wrap gap-3 text-[13px] text-slate-700 dark:text-slate-300">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={conditions.hasHumidity}
                      onChange={(e) => setConditions((c) => ({ ...c, hasHumidity: e.target.checked }))}
                    />
                    <span>{t.workshops.humidity}</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={conditions.hasHoles}
                      onChange={(e) => setConditions((c) => ({ ...c, hasHoles: e.target.checked }))}
                    />
                    <span>{t.workshops.holes}</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={conditions.hasCracks}
                      onChange={(e) => setConditions((c) => ({ ...c, hasCracks: e.target.checked }))}
                    />
                    <span>{t.workshops.cracks}</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={conditions.hasOldPaint}
                      onChange={(e) => setConditions((c) => ({ ...c, hasOldPaint: e.target.checked }))}
                    />
                    <span>{t.workshops.oldPaint}</span>
                  </label>
                </div>
              </div>

              <label className="sm:col-span-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t.workshops.descriptionLabel}</span>
                <textarea
                  rows={2}
                  value={serviceDescription}
                  onChange={(e) => setServiceDescription(e.target.value)}
                  className="mt-1 w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[40px] px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-5 rounded-lg bg-[#0F4C5C] text-white text-sm font-semibold"
              >
                {t.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
