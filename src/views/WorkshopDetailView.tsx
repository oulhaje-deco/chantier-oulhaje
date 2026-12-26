import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckSquare,
  Square,
  Plus,
  Trash2,
  Play,
  Pause,
  StopCircle,
  Lock,
  Unlock,
  Camera,
  CheckCircle2,
  AlertCircle,
  Users,
  Receipt,
  Package,
  Scale,
  Timer,
  Pencil,
  Check,
  X,
  MessageSquareText,
} from 'lucide-react';
import { useApp } from '../store/useAppStore';
import { Partner, WorkshopDailyNote, WorkshopStatus } from '../types';
import { tLabel } from '../i18n';
import {
  formatDuration,
  formatMoney,
  getEntryDurationMs,
  getPartnershipSettlement,
  getWorkerStats,
  getWorkshopProfit,
  getWorkshopProgress,
  todayISO,
  uid,
} from '../utils/calculations';

type WsTab = 'phases' | 'partners' | 'expenses' | 'timers' | 'settlement' | 'materials' | 'photos';

export const WorkshopDetailView: React.FC = () => {
  const {
    data,
    selectedWorkshopId,
    dir,
    lang,
    t,
    currency,
    hideNumbers,
    upsertWorkshop,
    settleWorkshop,
    addExpense,
    deleteExpense,
    startTimer,
    togglePauseTimer,
    stopTimer,
    distributeMaterialToWorkshop,
    addPhoto,
    togglePhotoPrivacy,
    deletePhoto,
    requestConfirm,
    nowMs,
    goBack,
  } = useApp();

  const ws = data.workshops.find((w) => w.id === selectedWorkshopId);
  const [tab, setTab] = useState<WsTab>('phases');

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPhase, setNewTaskPhase] = useState<1 | 2 | 3 | 4 | 5 | 6>(4);
  const [newTaskRoom, setNewTaskRoom] = useState('');

  const [expCat, setExpCat] = useState(data.settings.customExpenseCategories[0] || 'سلعة');
  const [expAmt, setExpAmt] = useState('');
  const [expSource, setExpSource] = useState<'workshop_box' | 'partner_pocket'>('workshop_box');
  const [expPartnerId, setExpPartnerId] = useState('');
  const [expNote, setExpNote] = useState('');

  const [ptName, setPtName] = useState('');
  const [ptPhone, setPtPhone] = useState('');
  const [ptShare, setPtShare] = useState('50');
  const [ptContrib, setPtContrib] = useState<Partner['contribution']>('labor');
  const [ptPocket, setPtPocket] = useState('0');

  const [timerWorkerId, setTimerWorkerId] = useState(data.workers[0]?.id || '');

  const [matItemId, setMatItemId] = useState(data.stockItems[0]?.id || '');
  const [matQty, setMatQty] = useState('1');
  const [matReturned, setMatReturned] = useState('0');
  const [matWasted, setMatWasted] = useState('0');

  const [editingFinance, setEditingFinance] = useState(false);
  const [editAgreed, setEditAgreed] = useState('');
  const [editPaid, setEditPaid] = useState('');

  const [photoRoom, setPhotoRoom] = useState('');
  const [photoStage, setPhotoStage] = useState<'before' | 'during' | 'after'>('after');
  const [photoCat, setPhotoCat] = useState<'painting' | 'decor' | 'marble' | 'wood' | 'iron' | 'other'>('painting');
  const [photoCaption, setPhotoCaption] = useState('');

  const [dailyNoteText, setDailyNoteText] = useState('');
  const [dailyNoteDate, setDailyNoteDate] = useState(todayISO());
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');

  if (!ws) {
    return (
      <div className="p-8 text-center">
        <p className="text-sm text-slate-500 mb-4">{t.empty}</p>
        <button
          type="button"
          onClick={() => goBack('workshops')}
          className="px-4 py-2 rounded-lg bg-[#0F4C5C] text-white text-sm"
        >
          {t.back}
        </button>
      </div>
    );
  }

  const pf = getWorkshopProfit(ws, data.expenses);
  const progress = getWorkshopProgress(ws.checklist);
  const settlement = getPartnershipSettlement(ws, data.expenses, data.advances);
  const wsExpenses = data.expenses.filter((e) => e.workshopId === ws.id);
  const wsTimers = data.timeEntries.filter((te) => te.workshopId === ws.id);
  const wsMaterials = data.materialUsages.filter((m) => m.workshopId === ws.id);
  const wsPhotos = data.photos.filter((p) => p.workshopId === ws.id);
  const wsDailyNotes: WorkshopDailyNote[] = [...(ws.dailyNotes || [])].sort((a, b) =>
    a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1
  );
  const todayStr = todayISO();
  const todayNotesCount = wsDailyNotes.filter((n) => n.date === todayStr).length;

  const activeWorkers = data.workers.filter((w) => !w.archived);
  const effectiveTimerWorkerId = activeWorkers.some((w) => w.id === timerWorkerId)
    ? timerWorkerId
    : activeWorkers[0]?.id || '';
  const effectiveMatItemId = data.stockItems.some((s) => s.id === matItemId)
    ? matItemId
    : data.stockItems[0]?.id || '';
  const effectiveExpCat = data.settings.customExpenseCategories.includes(expCat)
    ? expCat
    : data.settings.customExpenseCategories[0] || expCat;

  const shareTotal = ws.partners.reduce((s, p) => s + p.sharePercent, 0);
  const showMaterials = ws.workshopType !== 'labor_only';
  const showWorkersTimers = ws.workshopType !== 'materials_only';

  const handleToggleTask = (taskId: string) => {
    const next = ws.checklist.map((tk) =>
      tk.id === taskId ? { ...tk, done: !tk.done, updatedAt: todayISO(), doneBy: data.settings.ownerName } : tk
    );
    upsertWorkshop({ ...ws, checklist: next });
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    upsertWorkshop({
      ...ws,
      checklist: [
        ...ws.checklist,
        {
          id: uid('task'),
          phase: newTaskPhase,
          room: newTaskRoom.trim() || t.general,
          category: 'finish',
          title: newTaskTitle.trim(),
          weight: 5,
          done: false,
        },
      ],
    });
    setNewTaskTitle('');
  };

  const handleAddPartner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ptName.trim() || ws.partners.length >= 3) return;
    const p: Partner = {
      id: uid('pt'),
      name: ptName.trim(),
      phone: ptPhone.trim(),
      sharePercent: Number(ptShare) || 0,
      contribution: ptContrib,
      outOfPocket: Number(ptPocket) || 0,
      mode: 'percentage',
      confirmed: true,
    };
    upsertWorkshop({ ...ws, partners: [...ws.partners, p] });
    setPtName('');
    setPtPhone('');
    setPtPocket('0');
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmt);
    if (!amt || amt <= 0) return;
    addExpense({
      id: uid('exp'),
      workshopId: ws.id,
      category: effectiveExpCat,
      amount: amt,
      date: todayISO(),
      paidBy:
        expSource === 'partner_pocket'
          ? ws.partners.find((p) => p.id === expPartnerId)?.name || t.partner
          : data.settings.ownerName,
      source: expSource,
      partnerId: expSource === 'partner_pocket' ? expPartnerId : undefined,
      note: expNote.trim(),
      createdAt: new Date().toISOString(),
    });
    setExpAmt('');
    setExpNote('');
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const rm = photoRoom.trim() || t.roomKind.salon;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        addPhoto({
          workshopId: ws.id,
          workshopTitle: ws.title,
          room: rm,
          stage: photoStage,
          category: photoCat,
          url: reader.result,
          caption: photoCaption || `${rm} (${t.photoStage[photoStage]})`,
          isPrivate: false,
          takenAt: todayISO(),
        });
        setPhotoCaption('');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const tabs: Array<{ id: WsTab; label: string; icon: React.ComponentType<{ className?: string }>; hidden?: boolean }> = [
    { id: 'phases', label: t.workshops.tabPhases, icon: CheckSquare },
    { id: 'partners', label: t.workshops.tabPartners, icon: Users },
    { id: 'expenses', label: t.workshops.tabExpenses, icon: Receipt },
    { id: 'timers', label: t.workshops.tabTimers, icon: Timer, hidden: !showWorkersTimers },
    { id: 'settlement', label: t.workshops.tabSettlement, icon: Scale },
    { id: 'materials', label: t.workshops.tabMaterials, icon: Package, hidden: !showMaterials },
    { id: 'photos', label: t.workshops.tabPhotos, icon: Camera },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => goBack('workshops')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50"
          >
            <BackIcon className="w-4 h-4" />
          </button>
          <div>
            <p className="text-[13px] text-slate-500 dark:text-slate-400 tabular-nums">
              {t.workshopType[ws.workshopType]} · {ws.clientName} · {ws.clientPhone}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{ws.title}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={ws.status}
            disabled={ws.status === 'settled'}
            onChange={(e) => upsertWorkshop({ ...ws, status: e.target.value as WorkshopStatus })}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium"
          >
            {(['new', 'in_progress', 'completed', 'paid', 'settled', 'cancelled'] as WorkshopStatus[]).map((s) => (
              <option key={s} value={s}>{t.status[s]}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.workshops.agreedPrice}</p>
            {ws.status !== 'settled' && !editingFinance && (
              <button
                type="button"
                aria-label={t.edit}
                title={t.edit}
                onClick={() => {
                  setEditAgreed(String(ws.agreedPrice));
                  setEditPaid(String(ws.paidAmount));
                  setEditingFinance(true);
                }}
                className="p-1 rounded text-slate-400 hover:text-[#0F4C5C] dark:hover:text-cyan-400"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {editingFinance ? (
            <input
              type="number"
              min="0"
              value={editAgreed}
              onChange={(e) => setEditAgreed(e.target.value)}
              className="mt-1 w-full min-h-[34px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold tabular-nums"
            />
          ) : (
            <p className="text-lg font-bold tabular-nums leading-tight text-slate-900 dark:text-white mt-1">
              {formatMoney(ws.agreedPrice, currency, hideNumbers)}
            </p>
          )}
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.paid} / {t.remaining}</p>
            {editingFinance && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={t.save}
                  title={t.save}
                  onClick={() => {
                    upsertWorkshop({
                      ...ws,
                      agreedPrice: Math.max(0, Number(editAgreed) || 0),
                      paidAmount: Math.max(0, Number(editPaid) || 0),
                    });
                    setEditingFinance(false);
                  }}
                  className="p-1 rounded text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={t.cancel}
                  title={t.cancel}
                  onClick={() => setEditingFinance(false)}
                  className="p-1 rounded text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
          {editingFinance ? (
            <input
              type="number"
              min="0"
              value={editPaid}
              onChange={(e) => setEditPaid(e.target.value)}
              className="mt-1 w-full min-h-[34px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold tabular-nums"
            />
          ) : (
            <>
              <p className="text-lg font-bold tabular-nums leading-tight text-amber-600 dark:text-amber-400 mt-1">
                {formatMoney(ws.paidAmount, currency, hideNumbers)}
              </p>
              <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                {t.remaining}: {formatMoney(Math.max(0, pf.clientRemaining), currency, hideNumbers)}
              </p>
            </>
          )}
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.workshops.totalExpenses}</p>
          <p className="text-lg font-bold tabular-nums leading-tight text-red-600 dark:text-red-400 mt-1">
            {formatMoney(pf.totalExpenses, currency, hideNumbers)}
          </p>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.workshops.expectedProfit}</p>
          <p className="text-lg font-bold tabular-nums leading-tight text-slate-700 dark:text-slate-200 mt-1">
            {formatMoney(pf.expectedProfit, currency, hideNumbers)}
          </p>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 col-span-2 lg:col-span-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.workshops.realProfit}</p>
          <p
            className={`text-lg font-bold tabular-nums leading-tight mt-1 ${
              pf.realProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatMoney(pf.realProfit, currency, hideNumbers)}
          </p>
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-slate-900 dark:text-white">{t.workshops.progressLabel}</span>
          <span className="font-semibold tabular-nums text-[#0F4C5C] dark:text-cyan-400">
            {progress.overall}%
          </span>
        </div>
        <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              progress.overall >= 100 ? 'bg-emerald-600' : 'bg-[#0F4C5C] dark:bg-cyan-400'
            }`}
            style={{ width: `${Math.min(100, progress.overall)}%` }}
          />
        </div>
        <div className="flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
          {Object.entries(progress.byRoom).map(([room, pct]) => (
            <span key={room} className="tabular-nums">
              {room}: <strong className="font-semibold text-slate-800 dark:text-slate-200">{pct}%</strong>
            </span>
          ))}
        </div>
        {progress.overall >= 100 && ws.status !== 'settled' && (
          <div className="flex items-center gap-2 text-[13px] font-medium text-emerald-700 dark:text-emerald-400 pt-1">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{t.alerts.finished}</span>
          </div>
        )}
        {progress.overall >= 50 && progress.overall < 100 && (
          <div className="flex items-center gap-2 text-[13px] font-medium text-amber-700 dark:text-amber-400 pt-1">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{t.alerts.halfWay}</span>
          </div>
        )}
      </div>

      {/* شنو وقع اليوم / ملاحظات الورشة */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareText className="w-4 h-4 text-[#0F4C5C] dark:text-cyan-400 shrink-0" />
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">
              {lang === 'fr'
                ? "Ce qui s'est passé aujourd'hui / Notes"
                : lang === 'en'
                  ? "What happened today / Notes"
                  : lang === 'es'
                    ? 'Qué pasó hoy / Notas'
                    : lang === 'ar'
                      ? 'ماذا حدث اليوم / ملاحظات'
                      : 'شنو وقع اليوم / ملاحظات'}
            </h2>
          </div>
          <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
            {lang === 'fr'
              ? `${todayNotesCount} note(s) aujourd'hui · ${wsDailyNotes.length} au total`
              : lang === 'en'
                ? `${todayNotesCount} today · ${wsDailyNotes.length} total`
                : lang === 'es'
                  ? `${todayNotesCount} hoy · ${wsDailyNotes.length} en total`
                  : lang === 'ar'
                    ? `${todayNotesCount} اليوم · ${wsDailyNotes.length} إجمالاً`
                    : `${todayNotesCount} اليوم · ${wsDailyNotes.length} فالمجموع`}
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const text = dailyNoteText.trim();
            if (!text) return;
            const note: WorkshopDailyNote = {
              id: uid('dn'),
              date: dailyNoteDate || todayStr,
              text,
              createdAt: new Date().toISOString(),
              author: data.settings.ownerName,
            };
            upsertWorkshop({
              ...ws,
              dailyNotes: [note, ...(ws.dailyNotes || [])],
              updatedAt: new Date().toISOString(),
            });
            setDailyNoteText('');
            setDailyNoteDate(todayStr);
          }}
          className="space-y-2"
        >
          <textarea
            rows={2}
            value={dailyNoteText}
            onChange={(e) => setDailyNoteText(e.target.value)}
            placeholder={
              lang === 'fr'
                ? "Ex : Aujourd'hui on a fini la peinture, demain le plâtre, le client veut changer la couleur..."
                : lang === 'en'
                  ? 'E.g. Finished painting today, starting plaster tomorrow, client wants to change color...'
                  : lang === 'es'
                    ? 'Ej.: Hoy terminamos la pintura, mañana yeso, el cliente quiere cambiar el color...'
                    : lang === 'ar'
                      ? 'مثال: اليوم أنهينا الصباغة، غداً نبدأ الجبس، العميل يريد تغيير اللون...'
                      : 'مثال: اليوم سالينا الصباغة، غدا نبداو الجبس، الكليان قال بغا يبدل اللون...'
            }
            className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F4C5C]/40"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="date"
              value={dailyNoteDate}
              onChange={(e) => setDailyNoteDate(e.target.value)}
              className="min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs tabular-nums"
            />
            <button
              type="submit"
              disabled={!dailyNoteText.trim()}
              className="min-h-[38px] px-4 rounded-lg bg-[#0F4C5C] hover:bg-[#0c3d4a] disabled:opacity-50 text-white text-[13px] font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>
                {lang === 'fr'
                  ? 'Enregistrer la note'
                  : lang === 'en'
                    ? 'Save note'
                    : lang === 'es'
                      ? 'Guardar nota'
                      : lang === 'ar'
                        ? 'حفظ الملاحظة'
                        : 'حفظ الملاحظة'}
              </span>
            </button>
          </div>
        </form>

        {wsDailyNotes.length === 0 ? (
          <p className="text-[13px] text-slate-500 dark:text-slate-400 py-2">
            {lang === 'fr'
              ? "Aucune note enregistrée pour ce chantier aujourd'hui."
              : lang === 'en'
                ? 'No daily notes written for this workshop yet.'
                : lang === 'es'
                  ? 'Aún no hay notas escritas para esta obra.'
                  : lang === 'ar'
                    ? 'لا توجد ملاحظات مسجلة في هذه الورشة بعد.'
                    : 'ما كتبتي حتى ملاحظة في هاد الورشة بعد.'}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
            {wsDailyNotes.map((note) => {
              const isToday = note.date === todayStr;
              const isEditing = editingNoteId === note.id;
              return (
                <div
                  key={note.id}
                  className={`py-3 flex items-start justify-between gap-3 ${
                    isToday ? 'bg-cyan-50/40 dark:bg-cyan-950/15 -mx-2 px-2 rounded-lg' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={editingNoteText}
                          onChange={(e) => setEditingNoteText(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = editingNoteText.trim();
                              if (!trimmed) return;
                              upsertWorkshop({
                                ...ws,
                                dailyNotes: (ws.dailyNotes || []).map((n) =>
                                  n.id === note.id ? { ...n, text: trimmed } : n
                                ),
                                updatedAt: new Date().toISOString(),
                              });
                              setEditingNoteId(null);
                              setEditingNoteText('');
                            }}
                            className="px-3 py-1 rounded-md bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{t.save}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoteId(null);
                              setEditingNoteText('');
                            }}
                            className="px-3 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
                          >
                            {t.cancel}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                        {note.text}
                      </p>
                    )}
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {isToday
                        ? lang === 'fr'
                          ? `Aujourd'hui (${note.date})`
                          : lang === 'en'
                            ? `Today (${note.date})`
                            : lang === 'es'
                              ? `Hoy (${note.date})`
                              : `اليوم (${note.date})`
                        : note.date}
                      {note.author ? ` · ${note.author}` : ''}
                    </p>
                  </div>
                  {!isEditing && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={t.edit}
                        title={t.edit}
                        onClick={() => {
                          setEditingNoteId(note.id);
                          setEditingNoteText(note.text);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#0F4C5C] dark:hover:text-cyan-400"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={t.delete}
                        title={t.delete}
                        onClick={() =>
                          requestConfirm({
                            title: t.delete,
                            message: note.text,
                            onConfirm: () =>
                              upsertWorkshop({
                                ...ws,
                                dailyNotes: (ws.dailyNotes || []).filter((n) => n.id !== note.id),
                                updatedAt: new Date().toISOString(),
                              }),
                          })
                        }
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 overflow-x-auto">
        {tabs
          .filter((tb) => !tb.hidden)
          .map((tb) => {
            const Icon = tb.icon;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setTab(tb.id)}
                className={`px-3 py-2 rounded-lg text-[13px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  tab === tb.id
                    ? 'bg-white dark:bg-slate-900 text-[#0F4C5C] dark:text-cyan-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tb.label}</span>
              </button>
            );
          })}
      </div>

      {tab === 'phases' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddTask}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row gap-2"
          >
            <select
              value={newTaskPhase}
              onChange={(e) => setNewTaskPhase(Number(e.target.value) as 1 | 2 | 3 | 4 | 5 | 6)}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            >
              {([1, 2, 3, 4, 5, 6] as const).map((p) => (
                <option key={p} value={p}>{t.workshops.phaseShort} {p}</option>
              ))}
            </select>
            <input
              value={newTaskRoom}
              onChange={(e) => setNewTaskRoom(e.target.value)}
              placeholder={t.room}
              className="min-h-[40px] sm:w-28 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <input
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder={t.workshops.addTaskPlaceholder}
              className="flex-1 min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-lg bg-[#0F4C5C] text-white text-[13px] font-semibold flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>{t.add}</span>
            </button>
          </form>

          {([1, 2, 3, 4, 5, 6] as const).map((phase) => {
            const pTasks = ws.checklist.filter((tk) => tk.phase === phase);
            if (!pTasks.length) return null;
            return (
              <div
                key={phase}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">{t.workshops.phaseNames[phase]}</h3>
                  <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                    {progress.byPhase[phase] || 0}%
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pTasks.map((tk) => (
                    <div key={tk.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleTask(tk.id)}
                        className="flex items-start gap-3 text-start flex-1 min-w-0"
                      >
                        {tk.done ? (
                          <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p
                            className={`text-sm ${
                              tk.done
                                ? 'line-through text-slate-400'
                                : 'text-slate-800 dark:text-slate-100 font-medium'
                            }`}
                          >
                            {tk.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {tk.room} · {t.workshops.weight} {Math.round(tk.weight)}%
                            {tk.doneBy ? ` · ${tk.doneBy}` : ''}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          requestConfirm({
                            title: t.delete,
                            message: t.workshops.confirmDeleteTask.replace('{name}', tk.title),
                            onConfirm: () =>
                              upsertWorkshop({
                                ...ws,
                                checklist: ws.checklist.filter((x) => x.id !== tk.id),
                              }),
                          })
                        }
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'partners' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">{t.workshops.partnersTitle}</h3>
              <p
                className={`text-[13px] tabular-nums mt-0.5 ${
                  ws.partners.length === 0 || shareTotal === 100
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {t.workshops.partnersCurrentSum}: {shareTotal}% · {t.workshops.partnersCount}: {ws.partners.length}/3
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                requestConfirm({
                  title: ws.partnersLocked ? t.workshops.partnersUnlockTitle : t.workshops.partnersLockTitle,
                  message: ws.partnersLocked ? t.workshops.partnersUnlockMsg : t.workshops.partnersLockMsg,
                  onConfirm: () => upsertWorkshop({ ...ws, partnersLocked: !ws.partnersLocked }),
                })
              }
              className="min-h-[38px] px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[13px] font-medium flex items-center gap-1.5"
            >
              {ws.partnersLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
              <span>{ws.partnersLocked ? t.workshops.partnersLocked : t.workshops.partnersLockBtn}</span>
            </button>
          </div>

          {!ws.partnersLocked && ws.partners.length < 3 && (
            <form
              onSubmit={handleAddPartner}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2"
            >
              <input
                required
                value={ptName}
                onChange={(e) => setPtName(e.target.value)}
                placeholder={t.workshops.partnerName}
                className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                value={ptPhone}
                onChange={(e) => setPtPhone(e.target.value)}
                placeholder={t.phone}
                className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
              />
              <input
                type="number"
                value={ptShare}
                onChange={(e) => setPtShare(e.target.value)}
                placeholder={t.workshops.partnerShare}
                className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
              />
              <select
                value={ptContrib}
                onChange={(e) => setPtContrib(e.target.value as Partner['contribution'])}
                className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="money">{t.partnerContrib.money}</option>
                <option value="labor">{t.partnerContrib.labor}</option>
                <option value="material">{t.partnerContrib.material}</option>
                <option value="client">{t.partnerContrib.client}</option>
              </select>
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-[#0F4C5C] text-white text-[13px] font-semibold"
              >
                {t.workshops.addPartner}
              </button>
            </form>
          )}

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="text-start p-3 font-medium">{t.partner}</th>
                  <th className="text-start p-3 font-medium">{t.workshops.partnerShare}</th>
                  <th className="text-start p-3 font-medium">{t.workshops.outOfPocket}</th>
                  <th className="text-start p-3 font-medium">{t.workshops.profitShare}</th>
                  <th className="text-start p-3 font-medium">{t.workshops.advanceCol}</th>
                  <th className="text-start p-3 font-medium">{t.remaining}</th>
                  {!ws.partnersLocked && <th className="text-end p-3"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {settlement.rows.length === 0 ? (
                  <tr>
                    <td colSpan={ws.partnersLocked ? 6 : 7} className="p-6 text-center text-[13px] text-slate-500 dark:text-slate-400">
                      {t.workshops.soloWorkshop}
                    </td>
                  </tr>
                ) : (
                  settlement.rows.map((r) => (
                    <tr key={r.partner.id}>
                      <td className="p-3 font-medium text-slate-900 dark:text-white">{r.partner.name}</td>
                      <td className="p-3 tabular-nums">{r.partner.sharePercent}%</td>
                      <td className="p-3 tabular-nums whitespace-nowrap">
                        {formatMoney(r.outOfPocket, currency, hideNumbers)}
                      </td>
                      <td className="p-3 tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        {formatMoney(r.profitShare, currency, hideNumbers)}
                      </td>
                      <td className="p-3 tabular-nums text-amber-600 dark:text-amber-400 whitespace-nowrap">
                        {formatMoney(r.advances, currency, hideNumbers)}
                      </td>
                      <td
                        className={`p-3 font-semibold tabular-nums whitespace-nowrap ${
                          r.balance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {formatMoney(r.balance, currency, hideNumbers)}
                      </td>
                      {!ws.partnersLocked && (
                        <td className="p-3 text-end">
                          <button
                            type="button"
                            aria-label={t.delete}
                            title={t.delete}
                            onClick={() =>
                              requestConfirm({
                                title: t.delete,
                                message: r.partner.name,
                                onConfirm: () =>
                                  upsertWorkshop({
                                    ...ws,
                                    partners: ws.partners.filter((p) => p.id !== r.partner.id),
                                  }),
                              })
                            }
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <p className="text-[13px] text-slate-500 dark:text-slate-400">{t.workshops.partnerRuleNote}</p>
        </div>
      )}

      {tab === 'expenses' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddExpense}
            className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 gap-2 ${
              expSource === 'partner_pocket' ? 'sm:grid-cols-6' : 'sm:grid-cols-5'
            }`}
          >
            <select
              value={effectiveExpCat}
              onChange={(e) => setExpCat(e.target.value)}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            >
              {data.settings.customExpenseCategories.map((c) => (
                <option key={c} value={c}>{tLabel(c, t)}</option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              required
              value={expAmt}
              onChange={(e) => setExpAmt(e.target.value)}
              placeholder={t.amount}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
            />
            <select
              value={expSource}
              onChange={(e) => setExpSource(e.target.value as 'workshop_box' | 'partner_pocket')}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            >
              <option value="workshop_box">{t.expenseSource.workshop_box}</option>
              <option value="partner_pocket">{t.expenseSource.partner_pocket}</option>
            </select>
            {expSource === 'partner_pocket' && (
              <select
                value={expPartnerId}
                onChange={(e) => setExpPartnerId(e.target.value)}
                className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="">{t.workshops.choosePartner}</option>
                {ws.partners.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            )}
            <input
              value={expNote}
              onChange={(e) => setExpNote(e.target.value)}
              placeholder={t.note}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-[#0F4C5C] text-white text-[13px] font-semibold"
            >
              {t.workshops.addExpenseBtn}
            </button>
          </form>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {wsExpenses.length === 0 ? (
              <p className="p-6 text-center text-[13px] text-slate-500 dark:text-slate-400">{t.empty}</p>
            ) : (
              wsExpenses.map((e) => (
                <div key={e.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {tLabel(e.category, t)} {e.note ? `· ${e.note}` : ''}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      {e.date} · {e.paidBy} · {t.expenseSource[e.source]}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-semibold tabular-nums text-red-600 dark:text-red-400 text-sm">
                      {formatMoney(e.amount, currency, hideNumbers)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        requestConfirm({
                          title: t.delete,
                          message: t.workshops.confirmDeleteExpense,
                          onConfirm: () => deleteExpense(e.id),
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
        </div>
      )}

      {tab === 'timers' && showWorkersTimers && (
        <div className="space-y-4">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row gap-2">
            <select
              value={effectiveTimerWorkerId}
              onChange={(e) => setTimerWorkerId(e.target.value)}
              className="flex-1 min-h-[42px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            >
              {activeWorkers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({t.trade[w.trade]})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!effectiveTimerWorkerId}
              onClick={() => {
                const w = activeWorkers.find((x) => x.id === effectiveTimerWorkerId);
                if (w) startTimer(ws.id, 'worker', w.id, w.name);
              }}
              className="min-h-[42px] px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[13px] font-semibold flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4" />
              <span>{t.workshops.startTimerBtn}</span>
            </button>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {wsTimers.length === 0 ? (
              <p className="p-6 text-center text-[13px] text-slate-500 dark:text-slate-400">{t.empty}</p>
            ) : (
              wsTimers.map((te) => {
                const ms = getEntryDurationMs(te, nowMs);
                const hrs = ms / 3600000;
                const cost =
                  te.payModeSnapshot === 'hour'
                    ? hrs * te.rateSnapshot
                    : (hrs / 8) * te.rateSnapshot;
                return (
                  <div key={te.id} className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{te.personName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {te.startTime.slice(0, 16).replace('T', ' ')}
                        {te.endTime ? ` → ${te.endTime.slice(11, 16)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-end">
                        <p className="text-base font-bold tabular-nums text-[#0F4C5C] dark:text-cyan-400">
                          {formatDuration(ms)}
                        </p>
                        <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {formatMoney(cost, currency, hideNumbers)}
                        </p>
                      </div>
                      {te.status !== 'stopped' && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={te.status === 'running' ? 'Pause' : 'Resume'}
                            title={te.status === 'running' ? 'Pause' : 'Resume'}
                            onClick={() => togglePauseTimer(te.id)}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                          >
                            {te.status === 'running' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            aria-label="Stop"
                            title="Stop"
                            onClick={() => stopTimer(te.id)}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-300"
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
      )}

      {tab === 'settlement' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 text-sm">
            <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white mb-2">{t.workshops.settlementOrderTitle}</h3>
            <div className="flex justify-between"><span>{t.workshops.step1Agreed}</span><span className="tabular-nums font-medium">{formatMoney(settlement.agreedPrice, currency, hideNumbers)}</span></div>
            <div className="flex justify-between"><span>{t.workshops.step2Expenses}</span><span className="tabular-nums font-medium text-red-600 dark:text-red-400">-{formatMoney(settlement.totalExpenses, currency, hideNumbers)}</span></div>
            <div className="flex justify-between"><span>{t.workshops.step3OutOfPocket}</span><span className="tabular-nums font-medium">-{formatMoney(settlement.partnerOutOfPocketTotal, currency, hideNumbers)}</span></div>
            <div className="flex justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800 font-bold text-base">
              <span>{t.workshops.step4Distributable}</span>
              <span className={`tabular-nums ${settlement.distributableProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                {formatMoney(settlement.distributableProfit, currency, hideNumbers)}
              </span>
            </div>
          </div>

          {settlement.transfers.length > 0 && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-4 space-y-1">
              <p className="text-[13px] font-semibold text-amber-800 dark:text-amber-300 mb-1.5">{t.workshops.whoOwesWhom}</p>
              {settlement.transfers.map((tr, i) => (
                <p key={i} className="text-sm text-amber-900 dark:text-amber-100">
                  <strong>{tr.from}</strong> {t.workshops.givesTo} <strong>{tr.to}</strong>:{' '}
                  <span className="font-semibold tabular-nums">{formatMoney(tr.amount, currency, hideNumbers)}</span>
                </p>
              ))}
            </div>
          )}

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-[15px] font-semibold">
              {t.workshops.workersStatus}
            </div>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.workers
                  .filter((w) => !w.archived)
                  .map((w) => {
                    const st = getWorkerStats(w, data.timeEntries, data.advances, nowMs);
                    return (
                      <tr key={w.id}>
                        <td className="p-3 font-medium text-slate-900 dark:text-white">{w.name}</td>
                        <td className="p-3 tabular-nums whitespace-nowrap">{st.totalHours}h / {st.totalDays}{t.ops.daysUnit}</td>
                        <td className="p-3 tabular-nums whitespace-nowrap">{formatMoney(st.earned, currency, hideNumbers)}</td>
                        <td className="p-3 tabular-nums text-amber-600 dark:text-amber-400 whitespace-nowrap">{t.paid}: {formatMoney(st.totalPaid, currency, hideNumbers)}</td>
                        <td className="p-3 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">{t.remaining}: {formatMoney(st.remaining, currency, hideNumbers)}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            disabled={ws.status === 'settled'}
            onClick={() =>
              requestConfirm({
                title: t.workshops.settleConfirmTitle,
                message: t.workshops.settleConfirmMsg,
                confirmLabel: t.workshops.tabSettlement,
                requirePin: true,
                onConfirm: () => settleWorkshop(ws.id),
              })
            }
            className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-sm"
          >
            {ws.status === 'settled' ? t.workshops.settledBtn : t.workshops.settleBtn}
          </button>
        </div>
      )}

      {tab === 'materials' && showMaterials && (
        <div className="space-y-4">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2">
            <select
              value={effectiveMatItemId}
              onChange={(e) => setMatItemId(e.target.value)}
              className="sm:col-span-2 min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            >
              {data.stockItems.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({t.workshops.available}: {s.quantity} {t.unit[s.unit]})
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0.1"
              step="any"
              value={matQty}
              onChange={(e) => setMatQty(e.target.value)}
              placeholder={t.workshops.delivered}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
            />
            <input
              type="number"
              min="0"
              step="any"
              value={matReturned}
              onChange={(e) => setMatReturned(e.target.value)}
              placeholder={t.workshops.returned}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
            />
            <input
              type="number"
              min="0"
              step="any"
              value={matWasted}
              onChange={(e) => setMatWasted(e.target.value)}
              placeholder={t.workshops.wasted}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
            />
            <button
              type="button"
              disabled={!effectiveMatItemId || (Number(matQty) || 0) <= 0}
              onClick={() => {
                const item = data.stockItems.find((s) => s.id === effectiveMatItemId);
                if (!item) return;
                const dQty = Number(matQty) || 0;
                if (dQty <= 0) return;
                const rQty = Math.max(0, Number(matReturned) || 0);
                const wQty = Math.max(0, Number(matWasted) || 0);
                distributeMaterialToWorkshop({
                  workshopId: ws.id,
                  stockItemId: item.id,
                  stockItemName: item.name,
                  unit: item.unit,
                  unitPrice: item.unitPrice,
                  deliveredQty: dQty,
                  consumedQty: Math.max(0, dQty - rQty - wQty),
                  returnedQty: rQty,
                  wastedQty: wQty,
                  date: todayISO(),
                });
                setMatWasted('0');
                setMatReturned('0');
              }}
              className="min-h-[40px] rounded-lg bg-[#0F4C5C] disabled:opacity-50 text-white text-[13px] font-semibold"
            >
              {t.workshops.distributeBtn}
            </button>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {wsMaterials.length === 0 ? (
              <p className="p-6 text-center text-[13px] text-slate-500 dark:text-slate-400">{t.empty}</p>
            ) : (
              wsMaterials.map((m) => (
                <div key={m.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{m.stockItemName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {t.workshops.delivered}: {m.deliveredQty} · {t.workshops.consumed}: {m.consumedQty} · {t.workshops.returned}: {m.returnedQty} · {t.workshops.wasted}: {m.wastedQty} ({t.unit[m.unit]})
                    </p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white shrink-0">
                    {formatMoney(m.deliveredQty * m.unitPrice, currency, hideNumbers)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'photos' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center gap-2">
            <input
              value={photoRoom}
              onChange={(e) => setPhotoRoom(e.target.value)}
              placeholder={t.room}
              className="min-h-[40px] w-28 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <select
              value={photoStage}
              onChange={(e) => setPhotoStage(e.target.value as 'before' | 'during' | 'after')}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            >
              <option value="before">{t.photoStage.before}</option>
              <option value="during">{t.photoStage.during}</option>
              <option value="after">{t.photoStage.after}</option>
            </select>
            <select
              value={photoCat}
              onChange={(e) => setPhotoCat(e.target.value as 'painting' | 'decor' | 'marble' | 'wood' | 'iron' | 'other')}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            >
              <option value="painting">{t.photoCat.painting}</option>
              <option value="decor">{t.photoCat.decor}</option>
              <option value="marble">{t.photoCat.marble}</option>
              <option value="wood">{t.photoCat.wood}</option>
              <option value="iron">{t.photoCat.iron}</option>
            </select>
            <input
              value={photoCaption}
              onChange={(e) => setPhotoCaption(e.target.value)}
              placeholder={t.workshops.shortCaption}
              className="flex-1 min-w-[140px] min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <label className="min-h-[40px] px-4 rounded-lg bg-[#0F4C5C] text-white text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer">
              <Camera className="w-4 h-4" />
              <span>{t.workshops.addPhotoBtn}</span>
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {wsPhotos.map((ph) => (
              <div key={ph.id} className="rounded-xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <img src={ph.url} alt={ph.caption} referrerPolicy="no-referrer" className="w-full h-44 object-cover" />
                <div className="p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">{ph.caption}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      {ph.room} · {t.photoStage[ph.stage]} · {ph.takenAt}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => togglePhotoPrivacy(ph.id)}
                      className="text-xs font-medium px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      {ph.isPrivate ? t.workshops.privateLabel : t.workshops.publicLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePhoto(ph.id)}
                      className="text-slate-400 hover:text-red-600 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
