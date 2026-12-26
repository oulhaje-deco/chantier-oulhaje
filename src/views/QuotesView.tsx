import React, { useState, useMemo } from 'react';
import { Plus, Trash2, Printer, Send, Mail, FileCheck2 } from 'lucide-react';
import { useApp } from '../store/useAppStore';
import {
  InvoiceDoc,
  QuoteIronItem,
  QuoteRoom,
  QuoteWoodItem,
  RoomKind,
  WallFinish,
  WoodFinish,
  IronFinish,
  SurfaceCondition,
} from '../types';
import { formatMoney, todayISO, uid } from '../utils/calculations';
import { tLabel } from '../i18n';

export const QuotesView: React.FC = () => {
  const { data, t, currency, hideNumbers, saveQuote, saveInvoice, setActiveTab } = useApp();
  const rates = data.rates;

  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [workshopType, setWorkshopType] = useState<'labor_only' | 'labor_materials'>('labor_materials');
  const [estimatedDays, setEstimatedDays] = useState(7);

  const [rooms, setRooms] = useState<QuoteRoom[]>([
    {
      id: uid('rm'),
      name: '',
      kind: 'salon',
      wallArea: 55,
      ceilingArea: 25,
      wallFinish: 'jotun_clean',
      ceilingFinish: 'jotun_clean',
      woodItems: [{ id: uid('w'), kind: 'room_door', count: 2, areaM2: 3.5, condition: 'old', finish: 'varnish', coats: 2 }],
      ironItems: [],
    },
  ]);

  const wallRate = (finish: WallFinish) => {
    switch (finish) {
      case 'simple': return rates.wallSimple;
      case 'jotun_clean': return rates.wallJotun;
      case 'decor_wood': return rates.wallDecorWood;
      case 'decor_marble': return rates.wallDecorMarble;
      case 'decor_stone': return rates.wallDecorStone;
      case 'stucco': return rates.wallStucco;
      case 'wallpaper': return rates.wallWallpaper;
    }
  };

  const totals = useMemo(() => {
    let walls = 0;
    let ceiling = 0;
    let wood = 0;
    let iron = 0;
    rooms.forEach((r) => {
      walls += r.wallArea * wallRate(r.wallFinish);
      ceiling += r.ceilingArea * (r.ceilingFinish === 'simple' ? rates.ceilingSimple : r.ceilingFinish === 'stucco' ? rates.wallStucco * 0.7 : rates.ceilingJotun);
      r.woodItems.forEach((w) => {
        const coatMult = w.coats === 2 ? 1.3 : 1;
        const finishMult = w.finish === 'faux_wood' ? 1.8 : w.finish === 'lacquer' ? 1.4 : w.finish === 'repair_paint' ? 1.35 : 1;
        wood += w.count * rates.woodUnit * coatMult * finishMult;
      });
      r.ironItems.forEach((i) => {
        const coatMult = i.coats === 2 ? 1.25 : 1;
        const condMult = i.condition === 'rusty' || i.condition === 'needs_repair' ? 1.3 : 1;
        iron += i.count * rates.ironUnit * coatMult * condMult;
      });
    });
    const baseWork = walls + ceiling + wood + iron;
    const materials = workshopType === 'labor_materials' ? Math.round(baseWork * rates.materialMultiplier) : 0;
    const labor = Math.round(baseWork * (workshopType === 'labor_materials' ? 0.55 : 1));
    const grandTotal = Math.round(baseWork + (workshopType === 'labor_materials' ? materials * 0.45 : 0));
    const profit = Math.round((grandTotal * rates.defaultProfitPercent) / 100);
    return {
      walls: Math.round(walls),
      ceiling: Math.round(ceiling),
      wood: Math.round(wood),
      iron: Math.round(iron),
      materials,
      labor,
      profit,
      grandTotal,
    };
  }, [rooms, workshopType, rates]);

  // Historical comparison
  const similarSite = useMemo(() => {
    return data.workshops.find((w) => w.workshopType === workshopType && w.agreedPrice > 0);
  }, [data.workshops, workshopType]);

  const addRoom = () => {
    setRooms((prev) => [
      ...prev,
      {
        id: uid('rm'),
        name: `${t.quotes.roomPlaceholder} ${prev.length + 1}`,
        kind: 'bedroom',
        wallArea: 40,
        ceilingArea: 14,
        wallFinish: 'simple',
        ceilingFinish: 'simple',
        woodItems: [],
        ironItems: [],
      },
    ]);
  };

  const handleGenerateOfficialQuote = () => {
    const qId = uid('qt');
    const resolvedTitle = title.trim() || t.quotes.quoteTitlePlaceholder;
    const resolvedClient = clientName.trim() || t.quotes.newClientDefault;
    saveQuote({
      id: qId,
      title: resolvedTitle,
      clientName: resolvedClient,
      clientPhone,
      workshopType,
      estimatedDays,
      rooms: rooms.map((r, idx) => ({ ...r, name: r.name.trim() || `${t.roomKind[r.kind]} ${idx + 1}` })),
      totals,
      createdAt: todayISO(),
    });
    const inv: InvoiceDoc = {
      id: uid('inv'),
      number: `DEV-${new Date().getFullYear()}-${String(data.invoices.length + 1).padStart(3, '0')}`,
      type: 'quote',
      quoteId: qId,
      clientName: resolvedClient,
      clientPhone,
      clientAddress: data.settings.city,
      workshopType,
      durationText: `${estimatedDays} ${t.quotes.daysWork}`,
      lines: rooms.map((r, idx) => ({
        label: r.name.trim() || `${t.roomKind[r.kind]} ${idx + 1}`,
        detail: `${t.wallFinish[r.wallFinish]} (${r.wallArea}m² ${t.quotes.walls} + ${r.ceilingArea}m² ${t.quotes.ceiling})`,
        amount: Math.round(r.wallArea * wallRate(r.wallFinish) + r.ceilingArea * (r.ceilingFinish === 'simple' ? rates.ceilingSimple : rates.ceilingJotun)),
      })),
      totalAmount: totals.grandTotal,
      paidAmount: 0,
      remainingAmount: totals.grandTotal,
      note: workshopType === 'labor_materials' ? t.quotes.materialsIncluded : t.quotes.materialsExcluded,
      createdAt: todayISO(),
    };
    saveInvoice(inv);
    setActiveTab('invoices');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.quotes}</h1>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">{t.quotes.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleGenerateOfficialQuote}
          className="min-h-[42px] px-4 rounded-lg bg-[#0F4C5C] hover:bg-[#0c3d4a] text-white text-[13px] font-semibold flex items-center gap-2"
        >
          <FileCheck2 className="w-4 h-4" />
          <span>{t.quotes.generateOfficial}</span>
        </button>
      </div>

      {/* Meta form */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t.quotes.quoteTitlePlaceholder}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        />
        <input
          value={clientName}
          onChange={(e) => setClientName(e.target.value)}
          placeholder={t.quotes.clientNamePlaceholder}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        />
        <input
          value={clientPhone}
          onChange={(e) => setClientPhone(e.target.value)}
          placeholder={t.quotes.clientPhonePlaceholder}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
        />
        <select
          value={workshopType}
          onChange={(e) => setWorkshopType(e.target.value as 'labor_only' | 'labor_materials')}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        >
          <option value="labor_materials">{t.workshopType.labor_materials}</option>
          <option value="labor_only">{t.workshopType.labor_only}</option>
        </select>
        <input
          type="number"
          min="1"
          value={estimatedDays}
          onChange={(e) => setEstimatedDays(Math.max(1, Number(e.target.value) || 1))}
          placeholder={t.quotes.daysPlaceholder}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
        />
      </div>

      {/* Rooms Builder */}
      <div className="space-y-4">
        {rooms.map((rm) => (
          <div
            key={rm.id}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={rm.name}
                  placeholder={t.roomKind[rm.kind]}
                  onChange={(e) => setRooms((p) => p.map((x) => (x.id === rm.id ? { ...x, name: e.target.value } : x)))}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold"
                />
                <select
                  value={rm.kind}
                  onChange={(e) => setRooms((p) => p.map((x) => (x.id === rm.id ? { ...x, kind: e.target.value as RoomKind } : x)))}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  <option value="salon">{t.roomKind.salon}</option>
                  <option value="bedroom">{t.roomKind.bedroom}</option>
                  <option value="kitchen">{t.roomKind.kitchen}</option>
                  <option value="corridor">{t.roomKind.corridor}</option>
                  <option value="bath">{t.roomKind.bath}</option>
                  <option value="custom">{t.roomKind.custom}</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => setRooms((p) => p.filter((x) => x.id !== rm.id))}
                className="text-slate-400 hover:text-red-600 p-1"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <label>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.quotes.wallArea}</span>
                <input
                  type="number"
                  min="0"
                  value={rm.wallArea}
                  onChange={(e) => setRooms((p) => p.map((x) => (x.id === rm.id ? { ...x, wallArea: Math.max(0, Number(e.target.value) || 0) } : x)))}
                  className="mt-1 w-full min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
                />
              </label>
              <label>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.quotes.wallService}</span>
                <select
                  value={rm.wallFinish}
                  onChange={(e) => setRooms((p) => p.map((x) => (x.id === rm.id ? { ...x, wallFinish: e.target.value as WallFinish } : x)))}
                  className="mt-1 w-full min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  {(Object.keys(t.wallFinish) as WallFinish[]).map((k) => (
                    <option key={k} value={k}>{t.wallFinish[k]}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.quotes.ceilingArea}</span>
                <input
                  type="number"
                  min="0"
                  value={rm.ceilingArea}
                  onChange={(e) => setRooms((p) => p.map((x) => (x.id === rm.id ? { ...x, ceilingArea: Math.max(0, Number(e.target.value) || 0) } : x)))}
                  className="mt-1 w-full min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
                />
              </label>
              <label>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.quotes.ceilingService}</span>
                <select
                  value={rm.ceilingFinish}
                  onChange={(e) => setRooms((p) => p.map((x) => (x.id === rm.id ? { ...x, ceilingFinish: e.target.value as 'simple' | 'jotun_clean' | 'stucco' } : x)))}
                  className="mt-1 w-full min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  <option value="simple">{t.wallFinish.simple}</option>
                  <option value="jotun_clean">{t.wallFinish.jotun_clean}</option>
                  <option value="stucco">{t.wallFinish.stucco}</option>
                </select>
              </label>
            </div>

            {/* Wood & Iron Items quick add */}
            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setRooms((p) =>
                    p.map((x) =>
                      x.id === rm.id
                        ? {
                            ...x,
                            woodItems: [
                              ...x.woodItems,
                              { id: uid('w'), kind: 'room_door', count: 1, areaM2: 3, condition: 'old', finish: 'normal', coats: 2 },
                            ],
                          }
                        : x
                    )
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[13px] font-medium"
              >
                {t.quotes.addWood}
              </button>
              <button
                type="button"
                onClick={() =>
                  setRooms((p) =>
                    p.map((x) =>
                      x.id === rm.id
                        ? {
                            ...x,
                            ironItems: [
                              ...x.ironItems,
                              { id: uid('i'), kind: 'window_grille', count: 1, areaM2: 2, condition: 'rusty', finish: 'anti_rust', coats: 2 },
                            ],
                          }
                        : x
                    )
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[13px] font-medium"
              >
                {t.quotes.addIron}
              </button>
            </div>

            {rm.woodItems.length > 0 && (
              <div className="space-y-1.5">
                {rm.woodItems.map((wi) => (
                  <div key={wi.id} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
                    <select
                      value={wi.kind}
                      onChange={(e) =>
                        setRooms((p) => p.map((x) => x.id === rm.id ? { ...x, woodItems: x.woodItems.map((y) => y.id === wi.id ? { ...y, kind: e.target.value as QuoteWoodItem['kind'] } : y) } : x))
                      }
                      className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    >
                      {(Object.keys(t.woodKind) as QuoteWoodItem['kind'][]).map((k) => <option key={k} value={k}>{t.woodKind[k]}</option>)}
                    </select>
                    <input
                      type="number"
                      value={wi.count}
                      onChange={(e) =>
                        setRooms((p) => p.map((x) => x.id === rm.id ? { ...x, woodItems: x.woodItems.map((y) => y.id === wi.id ? { ...y, count: Number(e.target.value) || 1 } : y) } : x))
                      }
                      className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
                    />
                    <select
                      value={wi.finish}
                      onChange={(e) =>
                        setRooms((p) => p.map((x) => x.id === rm.id ? { ...x, woodItems: x.woodItems.map((y) => y.id === wi.id ? { ...y, finish: e.target.value as WoodFinish } : y) } : x))
                      }
                      className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    >
                      {(Object.keys(t.woodFinish) as WoodFinish[]).map((k) => (
                        <option key={k} value={k}>{t.woodFinish[k]}</option>
                      ))}
                    </select>
                    <select
                      value={wi.coats}
                      onChange={(e) =>
                        setRooms((p) => p.map((x) => x.id === rm.id ? { ...x, woodItems: x.woodItems.map((y) => y.id === wi.id ? { ...y, coats: Number(e.target.value) as 1 | 2 } : y) } : x))
                      }
                      className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    >
                      <option value={1}>{t.quotes.coat1}</option>
                      <option value={2}>{t.quotes.coat2}</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setRooms((p) => p.map((x) => x.id === rm.id ? { ...x, woodItems: x.woodItems.filter((y) => y.id !== wi.id) } : x))}
                      className="text-red-500 justify-self-end px-2 text-[13px] font-medium"
                    >
                      {t.delete}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {rm.ironItems.length > 0 && (
              <div className="space-y-1.5">
                {rm.ironItems.map((ii) => (
                  <div key={ii.id} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
                    <select
                      value={ii.kind}
                      onChange={(e) =>
                        setRooms((p) => p.map((x) => x.id === rm.id ? { ...x, ironItems: x.ironItems.map((y) => y.id === ii.id ? { ...y, kind: e.target.value as QuoteIronItem['kind'] } : y) } : x))
                      }
                      className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    >
                      {(Object.keys(t.ironKind) as QuoteIronItem['kind'][]).map((k) => <option key={k} value={k}>{t.ironKind[k]}</option>)}
                    </select>
                    <input
                      type="number"
                      value={ii.count}
                      onChange={(e) =>
                        setRooms((p) => p.map((x) => x.id === rm.id ? { ...x, ironItems: x.ironItems.map((y) => y.id === ii.id ? { ...y, count: Number(e.target.value) || 1 } : y) } : x))
                      }
                      className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
                    />
                    <select
                      value={ii.condition}
                      onChange={(e) =>
                        setRooms((p) => p.map((x) => x.id === rm.id ? { ...x, ironItems: x.ironItems.map((y) => y.id === ii.id ? { ...y, condition: e.target.value as SurfaceCondition } : y) } : x))
                      }
                      className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    >
                      {(Object.keys(t.surfaceCond) as SurfaceCondition[]).map((k) => (
                        <option key={k} value={k}>{t.surfaceCond[k]}</option>
                      ))}
                    </select>
                    <select
                      value={ii.finish}
                      onChange={(e) =>
                        setRooms((p) => p.map((x) => x.id === rm.id ? { ...x, ironItems: x.ironItems.map((y) => y.id === ii.id ? { ...y, finish: e.target.value as IronFinish } : y) } : x))
                      }
                      className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    >
                      {(Object.keys(t.ironFinish) as IronFinish[]).map((k) => (
                        <option key={k} value={k}>{t.ironFinish[k]}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setRooms((p) => p.map((x) => x.id === rm.id ? { ...x, ironItems: x.ironItems.filter((y) => y.id !== ii.id) } : x))}
                      className="text-red-500 justify-self-end px-2 text-[13px] font-medium"
                    >
                      {t.delete}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={addRoom}
          className="min-h-[42px] px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-[13px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>{t.quotes.addRoom}</span>
        </button>
      </div>

      {/* Live Totals Breakdown */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div><span className="text-xs text-slate-500 dark:text-slate-400">{t.quotes.walls}</span><p className="font-semibold tabular-nums text-sm mt-0.5">{formatMoney(totals.walls, currency, hideNumbers)}</p></div>
        <div><span className="text-xs text-slate-500 dark:text-slate-400">{t.quotes.ceiling}</span><p className="font-semibold tabular-nums text-sm mt-0.5">{formatMoney(totals.ceiling, currency, hideNumbers)}</p></div>
        <div><span className="text-xs text-slate-500 dark:text-slate-400">{t.quotes.wood}</span><p className="font-semibold tabular-nums text-sm mt-0.5">{formatMoney(totals.wood, currency, hideNumbers)}</p></div>
        <div><span className="text-xs text-slate-500 dark:text-slate-400">{t.quotes.iron}</span><p className="font-semibold tabular-nums text-sm mt-0.5">{formatMoney(totals.iron, currency, hideNumbers)}</p></div>
        <div><span className="text-xs text-slate-500 dark:text-slate-400">{t.quotes.materials}</span><p className="font-semibold tabular-nums text-sm mt-0.5">{formatMoney(totals.materials, currency, hideNumbers)}</p></div>
        <div><span className="text-xs text-slate-500 dark:text-slate-400">{t.quotes.labor}</span><p className="font-semibold tabular-nums text-sm mt-0.5">{formatMoney(totals.labor, currency, hideNumbers)}</p></div>
        <div><span className="text-xs text-slate-500 dark:text-slate-400">{t.quotes.estimatedProfit}</span><p className="font-semibold tabular-nums text-sm text-emerald-600 dark:text-emerald-400 mt-0.5">{formatMoney(totals.profit, currency, hideNumbers)}</p></div>
        <div><span className="text-xs text-slate-500 dark:text-slate-400">{t.quotes.grandTotal}</span><p className="font-bold tabular-nums text-lg leading-tight text-[#0F4C5C] dark:text-cyan-400 mt-0.5">{formatMoney(totals.grandTotal, currency, hideNumbers)}</p></div>
      </div>

      {/* Historical comparison */}
      {similarSite && (
        <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
          {t.quotes.comparePrefix} (<strong>{similarSite.title}</strong> — {t.workshopType[similarSite.workshopType]}) {t.quotes.compareAt}{' '}
          <strong className="font-semibold tabular-nums">{formatMoney(similarSite.agreedPrice, currency, hideNumbers)}</strong>.
        </div>
      )}
    </div>
  );
};

/* ================= #16 OFFICIAL QUOTES & INVOICES ================= */
export const InvoicesView: React.FC = () => {
  const { data, t, currency, hideNumbers, saveInvoice } = useApp();
  const [selectedId, setSelectedId] = useState(data.invoices[0]?.id || '');

  const selected = data.invoices.find((i) => i.id === selectedId) || data.invoices[0];

  const handleConvertFromWorkshop = (wsId: string) => {
    const ws = data.workshops.find((w) => w.id === wsId);
    if (!ws) return;
    const inv: InvoiceDoc = {
      id: uid('inv'),
      number: `FAC-${new Date().getFullYear()}-${String(data.invoices.length + 1).padStart(3, '0')}`,
      type: 'invoice',
      workshopId: ws.id,
      clientId: ws.clientId,
      clientName: ws.clientName,
      clientPhone: ws.clientPhone,
      clientAddress: ws.clientAddress,
      workshopType: ws.workshopType,
      durationText: `${ws.startDate} → ${ws.endDate}`,
      lines: [{ label: ws.title, detail: ws.serviceDescription || tLabel(ws.serviceType, t), amount: ws.agreedPrice }],
      totalAmount: ws.agreedPrice,
      paidAmount: ws.paidAmount,
      remainingAmount: Math.max(0, ws.agreedPrice - ws.paidAmount),
      paymentDate: todayISO(),
      note: ws.workshopType === 'labor_only' ? t.quotes.materialsExcluded : t.quotes.materialsIncluded,
      createdAt: todayISO(),
    };
    saveInvoice(inv);
    setSelectedId(inv.id);
  };

  const curSym = currency === 'EUR' ? '€' : currency === 'USD' ? '$' : 'DH';
  const waMessage = selected
    ? encodeURIComponent(
        `${t.quotes.whatsappGreeting} ${selected.clientName},\n${selected.type === 'quote' ? t.quotes.whatsappDocQuote : t.quotes.whatsappDocInvoice} ${selected.number} — ${data.settings.companyName} (${data.settings.city}).\n${t.total}: ${selected.totalAmount} ${curSym}\n${t.paid}: ${selected.paidAmount} ${curSym}\n${t.remaining}: ${selected.remainingAmount} ${curSym}\n${t.quotes.whatsappThanks}`
      )
    : '';

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.invoices}</h1>
        <select
          defaultValue=""
          onChange={(e) => {
            if (e.target.value) handleConvertFromWorkshop(e.target.value);
            e.target.value = '';
          }}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium"
        >
          <option value="">{t.quotes.createFromWorkshop}</option>
          {data.workshops.filter((w) => !w.archived).map((w) => (
            <option key={w.id} value={w.id}>{w.title}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Saved list */}
        <div className="no-print rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 h-fit">
          {data.invoices.length === 0 && (
            <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.empty}
            </div>
          )}
          {data.invoices.map((inv) => (
            <button
              key={inv.id}
              type="button"
              onClick={() => setSelectedId(inv.id)}
              className={`w-full p-3.5 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                selected?.id === inv.id ? 'bg-[#0F4C5C]/5 dark:bg-cyan-500/10' : ''
              }`}
            >
              <p className="text-xs font-semibold tabular-nums text-[#0F4C5C] dark:text-cyan-400">
                {inv.number} · {inv.type === 'quote' ? t.quotes.quoteDoc : t.quotes.invoiceDoc}
              </p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">{inv.clientName}</p>
              <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                {inv.createdAt} · {formatMoney(inv.totalAmount, currency, hideNumbers)}
              </p>
            </button>
          ))}
        </div>

        {/* Printable Official Document */}
        {selected && (
          <div className="lg:col-span-2 space-y-3">
            <div className="no-print flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[40px] px-4 rounded-lg bg-[#0F4C5C] text-white text-[13px] font-semibold flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>{t.printPdf}</span>
              </button>
              <a
                href={`https://wa.me/${selected.clientPhone.replace(/[^0-9]/g, '')}?text=${waMessage}`}
                target="_blank"
                rel="noreferrer"
                className="min-h-[40px] px-4 rounded-lg bg-emerald-600 text-white text-[13px] font-semibold flex items-center gap-1.5"
              >
                <Send className="w-4 h-4" />
                <span>{t.whatsapp}</span>
              </a>
              <a
                href={`mailto:${data.settings.email}?subject=${encodeURIComponent(selected.number)}&body=${waMessage}`}
                className="min-h-[40px] px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[13px] font-medium flex items-center gap-1.5"
              >
                <Mail className="w-4 h-4" />
                <span>{t.email}</span>
              </a>
            </div>

            <div className="print-sheet rounded-xl bg-white text-slate-900 border border-slate-200 p-6 sm:p-8 space-y-6">
              {/* Branded Header */}
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
                <div className="flex items-center gap-3">
                  <img
                    src={data.settings.logoUrl}
                    alt={data.settings.companyName}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-lg object-cover border border-slate-200"
                  />
                  <div>
                    <h2 className="text-xl font-bold text-[#0F4C5C] leading-snug">{data.settings.companyName}</h2>
                    <p className="text-[13px] text-slate-600">{data.settings.ownerName}</p>
                    <p className="text-xs text-slate-500 tabular-nums">{data.settings.phone} · {data.settings.city}</p>
                  </div>
                </div>
                <div className="text-end">
                  <p className="text-lg font-bold leading-snug">{selected.type === 'quote' ? t.quotes.quoteDocTitle : t.quotes.invoiceDocTitle}</p>
                  <p className="text-sm font-medium tabular-nums text-slate-600">{selected.number}</p>
                  <p className="text-xs tabular-nums text-slate-500 mt-1">{selected.createdAt}</p>
                </div>
              </div>

              {/* Client Info */}
              <div className="grid grid-cols-2 gap-4 text-[13px]">
                <div>
                  <p className="text-xs text-slate-500">{t.client}</p>
                  <p className="font-semibold text-sm mt-0.5">{selected.clientName}</p>
                  <p className="text-slate-600 tabular-nums">{selected.clientPhone}</p>
                  <p className="text-slate-600">{selected.clientAddress}</p>
                </div>
                <div className="text-end">
                  <p className="text-xs text-slate-500">{t.quotes.typeAndDuration}</p>
                  <p className="font-semibold mt-0.5">{t.workshopType[selected.workshopType]}</p>
                  <p className="text-slate-600 mt-0.5 tabular-nums">{selected.durationText}</p>
                </div>
              </div>

              {/* Line Items */}
              <table className="w-full text-sm border-t border-b border-slate-200">
                <thead>
                  <tr className="text-xs font-medium text-slate-500 border-b border-slate-200">
                    <th className="py-2.5 text-start font-medium">{t.quotes.lineCol}</th>
                    <th className="py-2.5 text-start font-medium">{t.quotes.detailCol}</th>
                    <th className="py-2.5 text-end font-medium">{t.amount}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selected.lines.map((ln, idx) => (
                    <tr key={idx}>
                      <td className="py-3 font-semibold">{ln.label}</td>
                      <td className="py-3 text-[13px] text-slate-600">{ln.detail}</td>
                      <td className="py-3 text-end tabular-nums font-semibold whitespace-nowrap">
                        {formatMoney(ln.amount, currency, hideNumbers)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Totals */}
              <div className="flex flex-col items-end gap-1.5 text-sm">
                <div className="w-64 flex justify-between">
                  <span className="text-slate-500">{t.total}:</span>
                  <span className="font-semibold tabular-nums">{formatMoney(selected.totalAmount, currency, hideNumbers)}</span>
                </div>
                <div className="w-64 flex justify-between">
                  <span className="text-slate-500">{t.paid}:</span>
                  <span className="font-semibold text-emerald-700 tabular-nums">{formatMoney(selected.paidAmount, currency, hideNumbers)}</span>
                </div>
                <div className="w-64 flex justify-between pt-2 border-t border-slate-200 font-bold text-base">
                  <span>{t.remaining}:</span>
                  <span className="tabular-nums">{formatMoney(selected.remainingAmount, currency, hideNumbers)}</span>
                </div>
              </div>

              {selected.note && (
                <p className="text-[13px] text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100 leading-relaxed">
                  {selected.note}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
