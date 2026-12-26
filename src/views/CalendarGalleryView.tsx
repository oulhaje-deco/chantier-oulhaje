import React, { useState, useMemo } from 'react';
import { AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { useApp } from '../store/useAppStore';
import { findCalendarConflicts, todayISO } from '../utils/calculations';

/* ================= #20 CALENDAR & CONFLICT DETECTION ================= */
export const CalendarView: React.FC = () => {
  const { data, t, openWorkshop } = useApp();
  const [range, setRange] = useState<'today' | 'week' | 'month'>('week');
  const conflicts = useMemo(() => findCalendarConflicts(data.workshops), [data.workshops]);

  const activeWorkshops = data.workshops.filter((w) => !w.archived && w.status !== 'cancelled');
  const today = todayISO();

  const daysToShow = range === 'today' ? 1 : range === 'week' ? 7 : 14;
  const dateList = Array.from({ length: daysToShow }).map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d.toISOString().slice(0, 10);
  });

  const morningToday = activeWorkshops.filter((w) => w.startDate <= today && w.endDate >= today);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.calendar}</h1>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
          {(['today', 'week', 'month'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 rounded-lg text-[13px] font-medium ${
                range === r ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {r === 'today' ? t.calendar.today : r === 'week' ? t.calendar.week : t.calendar.month}
            </button>
          ))}
        </div>
      </div>

      {/* Morning Alert */}
      {morningToday.length > 0 && (
        <div className="rounded-xl bg-[#0F4C5C]/5 dark:bg-cyan-950/30 border border-[#0F4C5C]/20 dark:border-cyan-800 p-4 text-sm text-[#0F4C5C] dark:text-cyan-200">
          {t.calendar.morningPrefix} {morningToday.length}: <strong>{morningToday.map((w) => w.title).join(', ')}</strong> — {t.calendar.morningSuffix}
        </div>
      )}

      {/* Conflict Warnings */}
      {conflicts.length > 0 && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-4 space-y-1.5">
          <p className="text-[13px] font-semibold text-red-700 dark:text-red-300 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            <span>{t.alerts.conflict} ({conflicts.length})</span>
          </p>
          {conflicts.slice(0, 5).map((cf) => (
            <p key={cf.date} className="text-[13px] text-red-800 dark:text-red-200 tabular-nums">
              {cf.date}: {cf.workshops.map((w) => w.title).join('  ⇄  ')}
            </p>
          ))}
        </div>
      )}

      {/* Schedule Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {dateList.map((dt) => {
          const daySites = activeWorkshops.filter((w) => w.startDate <= dt && w.endDate >= dt);
          const isConflict = daySites.length > 1;
          return (
            <div
              key={dt}
              className={`rounded-xl border p-3.5 space-y-2 ${
                isConflict
                  ? 'bg-red-50/40 dark:bg-red-950/20 border-red-300 dark:border-red-900'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold tabular-nums text-slate-900 dark:text-white">{dt}</span>
                {dt === today && <span className="text-xs font-medium text-[#0F4C5C] dark:text-cyan-400">{t.calendar.today}</span>}
              </div>
              {daySites.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.calendar.availableDay}</p>
              ) : (
                <div className="space-y-1.5">
                  {daySites.map((ws) => (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => openWorkshop(ws.id)}
                      className="w-full text-start p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                    >
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">{ws.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {t.status[ws.status]} · {ws.assignedWorkerIds.length} {t.calendar.workersCount}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ================= #18 PUBLIC PORTFOLIO GALLERY ================= */
export const GalleryView: React.FC = () => {
  const { data, t, togglePhotoPrivacy } = useApp();
  const [cat, setCat] = useState<'all' | 'painting' | 'decor' | 'marble' | 'wood' | 'iron'>('all');
  const [clientMode, setClientMode] = useState(true); // hide private photos when showing clients

  const photos = data.photos.filter((p) => {
    if (clientMode && p.isPrivate) return false;
    if (cat !== 'all' && p.category !== cat) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.gallery}</h1>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">{t.gallery.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setClientMode((v) => !v)}
          className="min-h-[40px] px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[13px] font-medium flex items-center gap-1.5"
        >
          {clientMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          <span>{clientMode ? t.gallery.clientMode : t.gallery.showAllMode}</span>
        </button>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 overflow-x-auto w-fit">
        {(['all', 'painting', 'decor', 'marble', 'wood', 'iron'] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={`px-3 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap ${
              cat === c ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.photoCat[c]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {photos.map((ph) => (
          <div key={ph.id} className="rounded-xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <img src={ph.url} alt={ph.caption} referrerPolicy="no-referrer" className="w-full h-56 object-cover" />
            <div className="p-3.5 flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{ph.caption}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {ph.workshopTitle} · {ph.room} · {ph.takenAt}
                </p>
              </div>
              {!clientMode && (
                <button
                  type="button"
                  onClick={() => togglePhotoPrivacy(ph.id)}
                  className="text-xs font-medium px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0"
                >
                  {ph.isPrivate ? t.workshops.privateLabel : t.workshops.publicLabel}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
