import React, { useState } from 'react';
import { Bell, RotateCcw } from 'lucide-react';
import { useApp } from '../store/useAppStore';
import { formatMoney, getWorkerStats, getWorkshopProfit } from '../utils/calculations';

/* ================= #11 RECORDS & AUDIT LOGS ================= */
export const LogsView: React.FC = () => {
  const { data, t, currency, hideNumbers, archiveWorkshop, nowMs } = useApp();
  const [tab, setTab] = useState<'audit' | 'workshops' | 'workers' | 'partners'>('audit');

  return (
    <div className="space-y-5">
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.logs}</h1>

      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 w-fit overflow-x-auto">
        {([
          { id: 'audit', lbl: t.logs.tabAudit },
          { id: 'workshops', lbl: t.logs.tabWorkshops },
          { id: 'workers', lbl: t.logs.tabWorkers },
          { id: 'partners', lbl: t.logs.tabPartners },
        ] as const).map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => setTab(x.id)}
            className={`px-3 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap ${
              tab === x.id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {x.lbl}
          </button>
        ))}
      </div>

      {tab === 'audit' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {data.logs.map((lg) => (
            <div key={lg.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">{lg.summary}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{lg.entity} · {lg.action}</p>
              </div>
              <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400 shrink-0">{lg.timestamp.slice(0, 16).replace('T', ' ')}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'workshops' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {data.workshops.map((ws) => {
            const pf = getWorkshopProfit(ws, data.expenses);
            return (
              <div key={ws.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {ws.title} {ws.archived ? `(${t.archived})` : ''}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{ws.clientName} · {t.status[ws.status]}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className={`text-sm font-semibold tabular-nums ${pf.realProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                    {formatMoney(pf.realProfit, currency, hideNumbers)}
                  </span>
                  {ws.archived && (
                    <button
                      type="button"
                      onClick={() => archiveWorkshop(ws.id, false)}
                      className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 text-[13px] font-medium"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t.restore}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'workers' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {data.workers.map((w) => {
            const st = getWorkerStats(w, data.timeEntries, data.advances, nowMs);
            return (
              <div key={w.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{w.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">{st.totalDays} {t.ops.daysUnit} · {st.totalHours}h</p>
                </div>
                <div className="text-end tabular-nums">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.paid}: {formatMoney(st.totalPaid, currency, hideNumbers)}</p>
                  <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">{t.remaining}: {formatMoney(st.remaining, currency, hideNumbers)}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'partners' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {data.workshops.flatMap((ws) =>
            ws.partners.map((p) => (
              <div key={p.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{p.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">{ws.title} · {p.sharePercent}%</p>
                </div>
                <span className="text-[13px] font-medium tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                  {t.workshops.outOfPocket}: {formatMoney(p.outOfPocket, currency, hideNumbers)}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

/* ================= #14 ALERTS & NOTIFICATION PREFS ================= */
export const AlertsView: React.FC = () => {
  const { alerts, data, setData, t, openWorkshop, setActiveTab } = useApp();
  const prefs = data.alertPrefs;

  const updatePref = <K extends keyof typeof prefs>(key: K, val: (typeof prefs)[K]) => {
    setData((prev) => ({ ...prev, alertPrefs: { ...prev.alertPrefs, [key]: val } }));
  };

  return (
    <div className="space-y-5">
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.alerts}</h1>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
        {alerts.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">{t.logs.allGood}</p>
        ) : (
          alerts.map((al) => (
            <button
              key={al.id}
              type="button"
              onClick={() => {
                if (al.workshopId) openWorkshop(al.workshopId);
                else if (al.targetTab) setActiveTab(al.targetTab);
              }}
              className="w-full px-4 py-3.5 text-start flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50"
            >
              <Bell
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  al.level === 'danger' ? 'text-red-600' : al.level === 'warning' ? 'text-amber-600' : 'text-[#0F4C5C] dark:text-cyan-400'
                }`}
              />
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">{al.category}</p>
                <p className="text-[13px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">{al.message}</p>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Preferences */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">{t.logs.prefsTitle}</h2>
        <div className="flex flex-wrap gap-4 text-[13px]">
          <label className="flex items-center gap-2"><input type="checkbox" checked={prefs.inApp} onChange={(e) => updatePref('inApp', e.target.checked)} /><span>{t.logs.inApp}</span></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={prefs.whatsapp} onChange={(e) => updatePref('whatsapp', e.target.checked)} /><span>{t.whatsapp}</span></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={prefs.email} onChange={(e) => updatePref('email', e.target.checked)} /><span>{t.email}</span></label>
        </div>
        <div className="flex items-center gap-3 text-[13px] pt-2">
          <span>{t.logs.fromHour}</span>
          <input type="number" min={0} max={23} value={prefs.fromHour} onChange={(e) => updatePref('fromHour', Number(e.target.value))} className="w-16 min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" />
          <span>{t.logs.toHour}</span>
          <input type="number" min={0} max={23} value={prefs.toHour} onChange={(e) => updatePref('toHour', Number(e.target.value))} className="w-16 min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" />
        </div>
      </div>
    </div>
  );
};
