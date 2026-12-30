import React, { useState } from 'react';
import {
  ArrowRight,
  Phone,
  MessageCircle,
  Pencil,
  Trash2,
  Printer,
  Plus,
  FileText,
  X,
} from 'lucide-react';
import { useApp } from '../../store/useAppStore';
import {
  Worker,
  WorkerAttendanceRecord,
  WorkerRating,
} from '../../types';
import {
  formatMoney,
  getWorkerDetailedStats,
  todayISO,
  uid,
} from '../../utils/calculations';
import {
  CONTRACT_LABELS,
  MARITAL_LABELS,
  PAY_BASIS_LABELS,
  PAYMENT_METHOD_LABELS,
  RATING_META,
  getWorkerInitials,
  normalizeTelHref,
  normalizeWhatsAppHref,
} from './workerLabels';

interface WorkerProfilePageProps {
  worker: Worker;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const InfoRow: React.FC<{ label: string; value?: string | number | null; ltr?: boolean }> = ({
  label,
  value,
  ltr,
}) => (
  <div className="py-2.5 flex items-baseline justify-between gap-4 border-b border-slate-100 dark:border-slate-800/80 last:border-b-0">
    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
    <span
      dir={ltr ? 'ltr' : undefined}
      className={`text-sm font-medium text-slate-900 dark:text-slate-100 text-end break-words ${
        ltr ? 'tabular-nums' : ''
      }`}
    >
      {value !== undefined && value !== null && String(value).trim() !== '' ? value : '—'}
    </span>
  </div>
);

export const WorkerProfilePage: React.FC<WorkerProfilePageProps> = ({
  worker,
  onBack,
  onEdit,
  onDelete,
}) => {
  const {
    data,
    t,
    currency,
    hideNumbers,
    upsertWorker,
    addAdvance,
    deleteAdvance,
    requestConfirm,
    showToast,
    nowMs,
  } = useApp();

  const stats = getWorkerDetailedStats(worker, data.timeEntries, data.advances, nowMs);
  const currentWs = data.workshops.find((w) => w.id === worker.currentWorkshopId);
  const activeWorkshops = data.workshops.filter((w) => !w.archived);
  const telHref = normalizeTelHref(worker.phone);
  const waHref = normalizeWhatsAppHref(worker.whatsapp || worker.phone, worker.nameAr || worker.name);
  const emergencyTelHref = normalizeTelHref(worker.emergencyPhone);

  // Quick attendance / absence / overtime log state
  const [logType, setLogType] = useState<'work' | 'absence' | 'overtime'>('work');
  const [logDate, setLogDate] = useState(todayISO());
  const [logQty, setLogQty] = useState('1');
  const [logReason, setLogReason] = useState('');

  // Quick advance / payment state
  const [advAmount, setAdvAmount] = useState('');
  const [advDate, setAdvDate] = useState(todayISO());
  const [advWorkshopId, setAdvWorkshopId] = useState(
    worker.currentWorkshopId || activeWorkshops[0]?.id || ''
  );
  const [advNote, setAdvNote] = useState('');

  // Document preview modal
  const [previewDoc, setPreviewDoc] = useState<{ label: string; src: string } | null>(null);

  const handleRatingChange = (nextRating: WorkerRating) => {
    upsertWorker({ ...worker, rating: nextRating });
    showToast(`تقييم الخدمة: ${RATING_META[nextRating].label}`);
  };

  const handleAddLog = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.max(0.5, Number(logQty) || 1);
    const rec: WorkerAttendanceRecord = {
      id: uid('att'),
      date: logDate || todayISO(),
      type: logType,
      days: logType === 'overtime' ? undefined : num,
      hours: logType === 'overtime' ? num : num * 8,
      reason: logReason.trim() || undefined,
      workshopId: worker.currentWorkshopId,
      createdAt: new Date().toISOString(),
    };
    upsertWorker({
      ...worker,
      attendanceRecords: [rec, ...(worker.attendanceRecords || [])],
    });
    setLogReason('');
    setLogQty(logType === 'overtime' ? '2' : '1');
    showToast(
      logType === 'work'
        ? 'تم تسجيل الحضور'
        : logType === 'absence'
          ? 'تم تسجيل الغياب'
          : 'تم تسجيل الساعات الإضافية'
    );
  };

  const handleDeleteLog = (recId: string) => {
    upsertWorker({
      ...worker,
      attendanceRecords: (worker.attendanceRecords || []).filter((r) => r.id !== recId),
    });
  };

  const handleAddAdvance = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(advAmount);
    if (!amt || amt <= 0) return;
    const dateVal = advDate || todayISO();
    const wsId = advWorkshopId || worker.currentWorkshopId || activeWorkshops[0]?.id || 'general';
    addAdvance({
      id: uid('adv'),
      workshopId: wsId,
      personType: 'worker',
      personId: worker.id,
      personName: worker.nameAr || worker.name,
      amount: amt,
      date: dateVal,
      note: advNote.trim() || 'سلفة / خلاص',
      createdAt: new Date().toISOString(),
    });
    if (!worker.lastPaymentDate || dateVal >= worker.lastPaymentDate) {
      upsertWorker({ ...worker, lastPaymentDate: dateVal });
    }
    setAdvAmount('');
    setAdvNote('');
    showToast('تم تسجيل الخلاص بنجاح');
  };

  const ratingKey: WorkerRating = worker.rating || 'good';
  const payBasis = worker.payBasis || worker.payMode;
  const displayPrimaryRate =
    payBasis === 'month' && worker.monthlyRate
      ? `${formatMoney(worker.monthlyRate, currency, hideNumbers)} / شهر`
      : payBasis === 'hour'
        ? `${formatMoney(worker.hourlyRate, currency, hideNumbers)} / ساعة`
        : `${formatMoney(worker.dailyRate, currency, hideNumbers)} / نهار`;

  const docs = [
    { label: 'صورة CIN', src: worker.documents?.cinImage },
    { label: 'صورة العقد', src: worker.documents?.contractImage },
    { label: 'شهادة طبية', src: worker.documents?.medicalCertImage },
  ];

  const manualWorkLogs = (worker.attendanceRecords || [])
    .filter((r) => r.type === 'work')
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-6 print-sheet">
      {/* Top Action Bar (hidden when printing) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="self-start min-h-[40px] px-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          <ArrowRight className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
          <span>الرجوع للائحة الخدامة</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {telHref && (
            <a
              href={telHref}
              className="min-h-[40px] px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Phone className="w-4 h-4 text-[#0F4C5C] dark:text-cyan-400" />
              <span>اتصل</span>
            </a>
          )}
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </a>
          )}
          <button
            type="button"
            onClick={onEdit}
            className="min-h-[40px] px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Pencil className="w-4 h-4" />
            <span>تعديل</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[40px] px-3.5 rounded-lg bg-[#0F4C5C] hover:bg-[#0c3d4a] dark:bg-cyan-600 dark:hover:bg-cyan-500 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة Fiche</span>
          </button>
          <button
            type="button"
            onClick={() =>
              requestConfirm({
                title: 'حذف / أرشفة العامل',
                message: `واش متأكد بغيتي تحيد ${worker.nameAr || worker.name} من لائحة الخدامة؟`,
                onConfirm: onDelete,
              })
            }
            aria-label="حذف"
            className="min-h-[40px] px-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            <span className="hidden sm:inline">حذف</span>
          </button>
        </div>
      </div>

      {/* Print-only Official Company Header */}
      <div className="hidden print-only border-b border-slate-300 pb-3 mb-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{data.settings.companyName}</h2>
            <p className="text-xs text-slate-600">بطاقة معلومات العامل — Fiche Ouvrier</p>
          </div>
          <p className="text-xs text-slate-600 tabular-nums">{todayISO()}</p>
        </div>
      </div>

      {/* Profile Header Card */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="w-24 h-24 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
            {worker.photo ? (
              <img
                src={worker.photo}
                alt={worker.nameAr || worker.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-2xl font-bold text-[#0F4C5C] dark:text-cyan-400">
                {getWorkerInitials(worker.name, worker.nameAr)}
              </span>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white leading-snug">
              {worker.nameAr || worker.name}
            </h1>
            {worker.nameAr && worker.name && worker.nameAr !== worker.name && (
              <p className="text-sm text-slate-500 dark:text-slate-400" dir="ltr">
                {worker.name}
              </p>
            )}
            <p className="text-sm text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold text-[#0F4C5C] dark:text-cyan-400">
                {t.trade[worker.trade]}
              </span>
              {worker.specialty && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{worker.specialty}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{CONTRACT_LABELS[worker.contractType || 'daily']}</span>
              {currentWs && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{currentWs.title}</span>
                </>
              )}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">تقييم الخدمة:</span>
              <span className={`font-semibold ${RATING_META[ratingKey].colorClass}`}>
                {RATING_META[ratingKey].label}
              </span>
              <div className="no-print flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 ms-1">
                {(Object.keys(RATING_META) as WorkerRating[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRatingChange(r)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      ratingKey === r
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {RATING_META[r].label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 4-Column Summary Strip */}
        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">خدم هاد الشهر</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
              {stats.monthDays} نهار
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stats.weekDays} نهار هاد الأسبوع · {stats.totalDays} فالمجموع
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">الغياب / الساعات الإضافية</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
              {stats.absenceDays} نهار غياب
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stats.overtimeHours} ساعة إضافية
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">خدا هاد الشهر</p>
            <p className="text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-1">
              {formatMoney(stats.paidThisMonth, currency, hideNumbers)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              آخر خلاص: {stats.lastPaymentDate || '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">باقي كيتسال</p>
            <p
              className={`text-xl font-bold tabular-nums mt-1 ${
                stats.remaining > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : stats.remaining < 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-900 dark:text-white'
              }`}
            >
              {formatMoney(stats.remaining, currency, hideNumbers)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              المجموع المستحق: {formatMoney(stats.earned, currency, hideNumbers)}
            </p>
          </div>
        </div>
      </section>

      {/* Complete Information Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-2">
            المعلومات الشخصية والعائلية
          </h2>
          <InfoRow label="الاسم الكامل" value={worker.name} />
          <InfoRow label="الاسم بالعربية" value={worker.nameAr} />
          <InfoRow label="رقم البطاقة الوطنية CIN" value={worker.cin} ltr />
          <InfoRow label="تاريخ الازدياد" value={worker.birthDate} ltr />
          <InfoRow label="بلاصة الازدياد" value={worker.birthPlace} />
          <InfoRow label="التيليفون" value={worker.phone} ltr />
          <InfoRow label="WhatsApp" value={worker.whatsapp || worker.phone} ltr />
          <InfoRow label="العنوان" value={worker.address} />
          <InfoRow label="المدينة" value={worker.city} />
          <InfoRow
            label="الحالة العائلية"
            value={MARITAL_LABELS[worker.maritalStatus || 'single']}
          />
          <InfoRow label="عدد الدراري" value={worker.childrenCount ?? 0} ltr />
        </section>

        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-2">
            العمل، الأجر، و CNSS
          </h2>
          <InfoRow label="المهنة" value={t.trade[worker.trade]} />
          <InfoRow label="التخصص الدقيق" value={worker.specialty} />
          <InfoRow label="نوع العقد" value={CONTRACT_LABELS[worker.contractType || 'daily']} />
          <InfoRow label="تاريخ بداية الخدمة" value={worker.startDate} ltr />
          <InfoRow label="الشانطي الحالي" value={currentWs?.title || 'غير محدد'} />
          <InfoRow label="طريقة حساب الأجر" value={PAY_BASIS_LABELS[payBasis]} />
          <InfoRow label="الأجر الأساسي" value={displayPrimaryRate} />
          <InfoRow
            label="الأجر بالنهار / بالساعة"
            value={`${formatMoney(worker.dailyRate, currency, hideNumbers)} / ${formatMoney(
              worker.hourlyRate,
              currency,
              hideNumbers
            )}`}
          />
          <InfoRow
            label="طريقة الخلاص"
            value={PAYMENT_METHOD_LABELS[worker.paymentMethod || 'cash']}
          />
          <InfoRow label="رقم RIB" value={worker.rib} ltr />
          <InfoRow label="رقم CNSS" value={worker.cnss} ltr />

          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              الاتصال فحالة الطوارئ
            </h3>
            <div className="flex items-center justify-between gap-3 py-1">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {worker.emergencyName || 'غير مسجل'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums" dir="ltr">
                  {worker.emergencyPhone || '—'}
                </p>
              </div>
              {emergencyTelHref && (
                <a
                  href={emergencyTelHref}
                  className="no-print min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5 text-[#0F4C5C] dark:text-cyan-400" />
                  <span>اتصال</span>
                </a>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Attendance, Absences & Overtime */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            الحضور، الغياب، والساعات الإضافية
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            الشهر: {stats.monthDays} نهار · الأسبوع: {stats.weekDays} نهار · المجموع: {stats.totalDays} نهار ({stats.totalHours}h)
          </p>
        </div>

        {/* Quick log form */}
        <form
          onSubmit={handleAddLog}
          className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pb-4 border-b border-slate-100 dark:border-slate-800"
        >
          <select
            value={logType}
            onChange={(e) => {
              const next = e.target.value as 'work' | 'absence' | 'overtime';
              setLogType(next);
              setLogQty(next === 'overtime' ? '2' : '1');
            }}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          >
            <option value="work">تسجيل حضور (نهار)</option>
            <option value="absence">تسجيل غياب (نهار)</option>
            <option value="overtime">ساعات إضافية (ساعة)</option>
          </select>
          <input
            type="date"
            value={logDate}
            onChange={(e) => setLogDate(e.target.value)}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
          />
          <input
            type="number"
            min="0.5"
            step="0.5"
            value={logQty}
            onChange={(e) => setLogQty(e.target.value)}
            placeholder={logType === 'overtime' ? 'عدد الساعات' : 'عدد الأيام'}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
          />
          <input
            value={logReason}
            onChange={(e) => setLogReason(e.target.value)}
            placeholder={logType === 'absence' ? 'سبب الغياب' : 'ملاحظة'}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          />
          <button
            type="submit"
            className="min-h-[40px] px-4 rounded-lg bg-[#0F4C5C] hover:bg-[#0c3d4a] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>تسجيل</span>
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Absences */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              الغياب ({stats.absenceDays} نهار)
            </h3>
            {stats.absences.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">ما كاين حتى غياب مسجل.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {stats.absences.map((a) => (
                  <li key={a.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                        {a.date} · {a.days || 1} نهار
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                        {a.reason || 'بلا سبب محدد'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteLog(a.id)}
                      aria-label="حذف"
                      className="no-print text-slate-400 hover:text-red-600 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Overtime */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              الساعات الإضافية ({stats.overtimeHours} ساعة)
            </h3>
            {stats.overtimeRecords.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">ما كايناش ساعات إضافية مسجلة.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {stats.overtimeRecords.map((o) => (
                  <li key={o.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                        {o.date} · +{o.hours || 0} ساعة
                      </p>
                      {o.reason && (
                        <p className="text-slate-500 dark:text-slate-400 mt-0.5">{o.reason}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteLog(o.id)}
                      aria-label="حذف"
                      className="no-print text-slate-400 hover:text-red-600 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Manual Attendance */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              آخر أيام الحضور المسجلة
            </h3>
            {manualWorkLogs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                الحضور كيتحسب من الكرونو أو من الفورم الفوق.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {manualWorkLogs.slice(0, 8).map((wl) => (
                  <li key={wl.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                        {wl.date} · {wl.days || 1} نهار ({wl.hours || (wl.days || 1) * 8}h)
                      </p>
                      {wl.reason && (
                        <p className="text-slate-500 dark:text-slate-400 mt-0.5">{wl.reason}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteLog(wl.id)}
                      aria-label="حذف"
                      className="no-print text-slate-400 hover:text-red-600 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Payments & Advances */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            الخلاص والسلفات
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            خدا هاد الشهر: {formatMoney(stats.paidThisMonth, currency, hideNumbers)} · السلفات: {formatMoney(stats.totalAdvances, currency, hideNumbers)} · آخر خلاص: {stats.lastPaymentDate || '—'}
          </p>
        </div>

        <form
          onSubmit={handleAddAdvance}
          className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pb-4 border-b border-slate-100 dark:border-slate-800"
        >
          <input
            type="number"
            min="1"
            required
            value={advAmount}
            onChange={(e) => setAdvAmount(e.target.value)}
            placeholder={`المبلغ (${currency})`}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
          />
          <input
            type="date"
            value={advDate}
            onChange={(e) => setAdvDate(e.target.value)}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums"
          />
          <select
            value={advWorkshopId}
            onChange={(e) => setAdvWorkshopId(e.target.value)}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          >
            <option value="">الشانطي</option>
            {activeWorkshops.map((w) => (
              <option key={w.id} value={w.id}>
                {w.title}
              </option>
            ))}
          </select>
          <input
            value={advNote}
            onChange={(e) => setAdvNote(e.target.value)}
            placeholder="ملاحظة (سلفة / خلاص)"
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          />
          <button
            type="submit"
            className="min-h-[40px] px-4 rounded-lg bg-[#0F4C5C] hover:bg-[#0c3d4a] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>سجل خلاص</span>
          </button>
        </form>

        {stats.workerAdvances.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            ما كايناش سلفات مسجلة لهاد العامل.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="text-start py-2 pe-3 font-medium">التاريخ</th>
                  <th className="text-start py-2 pe-3 font-medium">الشانطي</th>
                  <th className="text-start py-2 pe-3 font-medium">ملاحظة</th>
                  <th className="text-end py-2 pe-3 font-medium">المبلغ</th>
                  <th className="no-print text-end py-2 font-medium"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {stats.workerAdvances.map((adv) => {
                  const ws = data.workshops.find((w) => w.id === adv.workshopId);
                  return (
                    <tr key={adv.id}>
                      <td className="py-2.5 pe-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {adv.date}
                      </td>
                      <td className="py-2.5 pe-3 text-slate-700 dark:text-slate-200">
                        {ws?.title || '—'}
                      </td>
                      <td className="py-2.5 pe-3 text-slate-500 dark:text-slate-400">
                        {adv.note || '—'}
                      </td>
                      <td className="py-2.5 pe-3 text-end font-semibold tabular-nums text-amber-600 dark:text-amber-400 whitespace-nowrap">
                        {formatMoney(adv.amount, currency, hideNumbers)}
                      </td>
                      <td className="no-print py-2.5 text-end">
                        <button
                          type="button"
                          onClick={() => deleteAdvance(adv.id)}
                          aria-label="حذف"
                          className="text-slate-400 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Documents & Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">الوثائق</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {docs.map((doc) => (
              <div
                key={doc.label}
                className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-2"
              >
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{doc.label}</p>
                {doc.src ? (
                  <button
                    type="button"
                    onClick={() => setPreviewDoc({ label: doc.label, src: doc.src! })}
                    className="w-full h-32 rounded-md overflow-hidden bg-slate-100 dark:bg-slate-800 block"
                  >
                    <img
                      src={doc.src}
                      alt={doc.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover hover:scale-[1.03] transition-transform"
                    />
                  </button>
                ) : (
                  <div className="h-32 rounded-md border border-dashed border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center text-slate-400 gap-1">
                    <FileText className="w-5 h-5" />
                    <span className="text-xs">غير مرفوعة</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">ملاحظات</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
            {worker.notes || 'لا توجد ملاحظات مسجلة لهذا العامل.'}
          </p>
        </section>
      </div>

      {/* Full-size Document Preview Modal */}
      {previewDoc && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="max-w-3xl w-full rounded-xl bg-white dark:bg-slate-900 p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {previewDoc.label}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="إغلاق"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={previewDoc.src}
              alt={previewDoc.label}
              referrerPolicy="no-referrer"
              className="w-full max-h-[75vh] object-contain rounded-lg bg-slate-100 dark:bg-slate-800"
            />
          </div>
        </div>
      )}
    </div>
  );
};
