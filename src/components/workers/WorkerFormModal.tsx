import React, { useState } from 'react';
import { Camera, FileText, Upload, X, Check } from 'lucide-react';
import { useApp } from '../../store/useAppStore';
import {
  Worker,
  WorkerContractType,
  WorkerDocuments,
  WorkerMaritalStatus,
  WorkerPayBasis,
  WorkerPaymentMethod,
  WorkerRating,
  WorkerTrade,
} from '../../types';
import { todayISO, uid } from '../../utils/calculations';
import { compressImageFile } from '../../utils/imageCompress';
import {
  ALL_WORKER_TRADES,
  CONTRACT_LABELS,
  MARITAL_LABELS,
  PAY_BASIS_LABELS,
  PAYMENT_METHOD_LABELS,
  RATING_META,
  getWorkerInitials,
} from './workerLabels';

interface WorkerFormModalProps {
  initialWorker?: Worker | null;
  onClose: () => void;
  onSaved: (worker: Worker) => void;
}

const inputCls =
  'mt-1 w-full min-h-[42px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F4C5C]/30 dark:focus:ring-cyan-500/30 focus:border-[#0F4C5C] dark:focus:border-cyan-500';
const labelCls = 'block text-xs font-medium text-slate-600 dark:text-slate-300';

export const WorkerFormModal: React.FC<WorkerFormModalProps> = ({
  initialWorker,
  onClose,
  onSaved,
}) => {
  const { data, t, currency, showToast } = useApp();
  const isEdit = Boolean(initialWorker);

  const [photo, setPhoto] = useState<string | undefined>(initialWorker?.photo);
  const [name, setName] = useState(initialWorker?.name || '');
  const [nameAr, setNameAr] = useState(initialWorker?.nameAr || '');
  const [cin, setCin] = useState(initialWorker?.cin || '');
  const [birthDate, setBirthDate] = useState(initialWorker?.birthDate || '');
  const [birthPlace, setBirthPlace] = useState(initialWorker?.birthPlace || '');
  const [phone, setPhone] = useState(initialWorker?.phone || '');
  const [whatsapp, setWhatsapp] = useState(initialWorker?.whatsapp || '');
  const [address, setAddress] = useState(initialWorker?.address || '');
  const [city, setCity] = useState(initialWorker?.city || '');
  const [maritalStatus, setMaritalStatus] = useState<WorkerMaritalStatus>(
    initialWorker?.maritalStatus || 'single'
  );
  const [childrenCount, setChildrenCount] = useState(String(initialWorker?.childrenCount ?? 0));

  const [trade, setTrade] = useState<WorkerTrade>(initialWorker?.trade || 'painter');
  const [specialty, setSpecialty] = useState(initialWorker?.specialty || '');
  const [contractType, setContractType] = useState<WorkerContractType>(
    initialWorker?.contractType || 'daily'
  );
  const [startDate, setStartDate] = useState(initialWorker?.startDate || todayISO());
  const [currentWorkshopId, setCurrentWorkshopId] = useState(
    initialWorker?.currentWorkshopId || ''
  );
  const [rating, setRating] = useState<WorkerRating>(initialWorker?.rating || 'good');

  const [payBasis, setPayBasis] = useState<WorkerPayBasis>(
    initialWorker?.payBasis || initialWorker?.payMode || 'day'
  );
  const [dailyRate, setDailyRate] = useState(
    String(initialWorker?.dailyRate ?? data.settings.defaultDailyRate ?? 180)
  );
  const [hourlyRate, setHourlyRate] = useState(
    String(initialWorker?.hourlyRate ?? data.settings.defaultHourlyRate ?? 25)
  );
  const [monthlyRate, setMonthlyRate] = useState(
    String(initialWorker?.monthlyRate ?? Math.round((data.settings.defaultDailyRate || 180) * 26))
  );
  const [paymentMethod, setPaymentMethod] = useState<WorkerPaymentMethod>(
    initialWorker?.paymentMethod || 'cash'
  );
  const [rib, setRib] = useState(initialWorker?.rib || '');
  const [cnss, setCnss] = useState(initialWorker?.cnss || '');
  const [lastPaymentDate, setLastPaymentDate] = useState(initialWorker?.lastPaymentDate || '');
  const [totalPaidManual, setTotalPaidManual] = useState(
    String(initialWorker?.totalPaidManual ?? 0)
  );

  const [emergencyName, setEmergencyName] = useState(initialWorker?.emergencyName || '');
  const [emergencyPhone, setEmergencyPhone] = useState(initialWorker?.emergencyPhone || '');
  const [documents, setDocuments] = useState<WorkerDocuments>(initialWorker?.documents || {});
  const [notes, setNotes] = useState(initialWorker?.notes || '');
  const [busyUpload, setBusyUpload] = useState(false);

  const workshops = data.workshops.filter((w) => !w.archived);

  const handlePhotoUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    setBusyUpload(true);
    try {
      const compressed = await compressImageFile(file, 360, 0.78);
      setPhoto(compressed);
    } catch {
      showToast('تعذر قراءة الصورة');
    } finally {
      setBusyUpload(false);
    }
  };

  const handleDocUpload = async (
    key: keyof WorkerDocuments,
    ev: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    setBusyUpload(true);
    try {
      const compressed = await compressImageFile(file, 900, 0.72);
      setDocuments((prev) => ({ ...prev, [key]: compressed }));
    } catch {
      showToast('تعذر رفع الوثيقة');
    } finally {
      setBusyUpload(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim() || nameAr.trim();
    if (!cleanName) return;

    const safeDaily = Math.max(0, Number(dailyRate) || 0);
    const safeHourly = Math.max(0, Number(hourlyRate) || Math.round(safeDaily / 8) || 0);
    const safeMonthly = Math.max(0, Number(monthlyRate) || Math.round(safeDaily * 26) || 0);
    const safeChildren = Math.max(0, Math.floor(Number(childrenCount) || 0));
    const safePaidManual = Math.max(0, Number(totalPaidManual) || 0);

    const worker: Worker = {
      ...(initialWorker || {}),
      id: initialWorker?.id || uid('wrk'),
      name: cleanName,
      nameAr: nameAr.trim() || undefined,
      photo,
      cin: cin.trim().toUpperCase() || undefined,
      birthDate: birthDate || undefined,
      birthPlace: birthPlace.trim() || undefined,
      phone: phone.trim(),
      whatsapp: whatsapp.trim() || undefined,
      address: address.trim() || undefined,
      city: city.trim() || undefined,
      maritalStatus,
      childrenCount: safeChildren,
      trade,
      specialty: specialty.trim() || undefined,
      contractType,
      startDate: startDate || undefined,
      payMode: payBasis === 'hour' ? 'hour' : 'day',
      payBasis,
      dailyRate:
        payBasis === 'day'
          ? Math.max(1, safeDaily)
          : payBasis === 'month'
            ? safeDaily || Math.round(safeMonthly / 26)
            : safeDaily || Math.round(safeHourly * 8),
      hourlyRate:
        payBasis === 'hour'
          ? Math.max(1, safeHourly)
          : safeHourly || Math.round(safeDaily / 8),
      monthlyRate: safeMonthly || undefined,
      paymentMethod,
      rib: rib.trim() || undefined,
      cnss: cnss.trim() || undefined,
      currentWorkshopId: currentWorkshopId || undefined,
      emergencyName: emergencyName.trim() || undefined,
      emergencyPhone: emergencyPhone.trim() || undefined,
      documents:
        documents.cinImage || documents.contractImage || documents.medicalCertImage
          ? documents
          : undefined,
      notes: notes.trim() || undefined,
      rating,
      lastPaymentDate: lastPaymentDate || undefined,
      attendanceRecords: initialWorker?.attendanceRecords || [],
      totalPaidManual: safePaidManual,
      archived: false,
      createdAt: initialWorker?.createdAt || new Date().toISOString(),
    };

    onSaved(worker);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="w-full max-w-4xl max-h-[94vh] sm:max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
              {isEdit ? 'تعديل ملف العامل' : 'إضافة عامل / موظف جديد'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              كل المعلومات والوثائق كتحفظ تلقائياً فهاد الجهاز (localStorage).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form id="worker-full-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* 1. Photo & Identity */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              01. الصورة والمعلومات الشخصية
            </h3>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                {photo ? (
                  <img
                    src={photo}
                    alt={name || 'صورة العامل'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-lg font-bold text-[#0F4C5C] dark:text-cyan-400">
                    {getWorkerInitials(name, nameAr)}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="min-h-[40px] px-4 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors">
                  <Camera className="w-4 h-4" />
                  <span>{busyUpload ? 'جاري التحضير...' : photo ? 'تبديل الصورة' : 'رفع الصورة الشخصية'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(ev) => void handlePhotoUpload(ev)}
                    className="hidden"
                  />
                </label>
                {photo && (
                  <button
                    type="button"
                    onClick={() => setPhoto(undefined)}
                    className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                  >
                    حذف الصورة
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <label className={labelCls}>
                الاسم الكامل *
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: Mohamed Amine"
                  className={inputCls}
                />
              </label>
              <label className={labelCls}>
                الاسم بالعربية
                <input
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  placeholder="مثال: محمد أمين"
                  className={inputCls}
                />
              </label>
              <label className={labelCls}>
                رقم البطاقة الوطنية CIN
                <input
                  value={cin}
                  onChange={(e) => setCin(e.target.value)}
                  placeholder="EE123456"
                  dir="ltr"
                  className={`${inputCls} tabular-nums uppercase text-start`}
                />
              </label>
              <label className={labelCls}>
                تاريخ الازدياد
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className={`${inputCls} tabular-nums`}
                />
              </label>
              <label className={labelCls}>
                بلاصة الازدياد
                <input
                  value={birthPlace}
                  onChange={(e) => setBirthPlace(e.target.value)}
                  placeholder="مراكش"
                  className={inputCls}
                />
              </label>
              <label className={labelCls}>
                المدينة
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="مراكش"
                  className={inputCls}
                />
              </label>
              <label className={`${labelCls} sm:col-span-2 lg:col-span-1`}>
                رقم التيليفون
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="06XXXXXXXX"
                  dir="ltr"
                  className={`${inputCls} tabular-nums text-start`}
                />
              </label>
              <label className={labelCls}>
                <span className="flex items-center justify-between gap-2">
                  <span>WhatsApp</span>
                  {phone && (
                    <button
                      type="button"
                      onClick={() => setWhatsapp(phone)}
                      className="text-[11px] font-semibold text-[#0F4C5C] dark:text-cyan-400 hover:underline"
                    >
                      نفس الرقم
                    </button>
                  )}
                </span>
                <input
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="06XXXXXXXX"
                  dir="ltr"
                  className={`${inputCls} tabular-nums text-start`}
                />
              </label>
              <label className={labelCls}>
                الحالة العائلية
                <select
                  value={maritalStatus}
                  onChange={(e) => setMaritalStatus(e.target.value as WorkerMaritalStatus)}
                  className={inputCls}
                >
                  {(Object.keys(MARITAL_LABELS) as WorkerMaritalStatus[]).map((k) => (
                    <option key={k} value={k}>
                      {MARITAL_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelCls}>
                عدد الدراري
                <input
                  type="number"
                  min="0"
                  max="20"
                  value={childrenCount}
                  onChange={(e) => setChildrenCount(e.target.value)}
                  className={`${inputCls} tabular-nums`}
                />
              </label>
              <label className={`${labelCls} sm:col-span-2`}>
                العنوان الكامل
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="الحي، الزنقة، رقم الدار"
                  className={inputCls}
                />
              </label>
            </div>
          </section>

          {/* 2. Profession & Contract */}
          <section className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              02. المهنة، العقد، والشانطي الحالي
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <label className={labelCls}>
                المهنة
                <select
                  value={trade}
                  onChange={(e) => setTrade(e.target.value as WorkerTrade)}
                  className={inputCls}
                >
                  {ALL_WORKER_TRADES.map((tr) => (
                    <option key={tr} value={tr}>
                      {t.trade[tr]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelCls}>
                التخصص الدقيق
                <input
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  placeholder="مثال: ستوكو، رخام، صباغة أبواب"
                  className={inputCls}
                />
              </label>
              <label className={labelCls}>
                نوع العقد
                <select
                  value={contractType}
                  onChange={(e) => setContractType(e.target.value as WorkerContractType)}
                  className={inputCls}
                >
                  {(Object.keys(CONTRACT_LABELS) as WorkerContractType[]).map((c) => (
                    <option key={c} value={c}>
                      {CONTRACT_LABELS[c]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelCls}>
                تاريخ بداية الخدمة
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className={`${inputCls} tabular-nums`}
                />
              </label>
              <label className={labelCls}>
                الشانطي اللي خدام فيه دابا
                <select
                  value={currentWorkshopId}
                  onChange={(e) => setCurrentWorkshopId(e.target.value)}
                  className={inputCls}
                >
                  <option value="">غير محدد</option>
                  {workshops.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelCls}>
                تقييم الخدمة
                <select
                  value={rating}
                  onChange={(e) => setRating(e.target.value as WorkerRating)}
                  className={inputCls}
                >
                  {(Object.keys(RATING_META) as WorkerRating[]).map((r) => (
                    <option key={r} value={r}>
                      {RATING_META[r].label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {/* 3. Wage, Bank & CNSS */}
          <section className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              03. الأجر، طريقة الخلاص، و CNSS
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <label className={labelCls}>
                نوع حساب الأجر
                <select
                  value={payBasis}
                  onChange={(e) => setPayBasis(e.target.value as WorkerPayBasis)}
                  className={inputCls}
                >
                  {(Object.keys(PAY_BASIS_LABELS) as WorkerPayBasis[]).map((pb) => (
                    <option key={pb} value={pb}>
                      {PAY_BASIS_LABELS[pb]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelCls}>
                الأجر بالنهار ({currency})
                <input
                  type="number"
                  min="0"
                  value={dailyRate}
                  onChange={(e) => setDailyRate(e.target.value)}
                  className={`${inputCls} tabular-nums`}
                />
              </label>
              <label className={labelCls}>
                الأجر بالساعة ({currency})
                <input
                  type="number"
                  min="0"
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(e.target.value)}
                  className={`${inputCls} tabular-nums`}
                />
              </label>
              <label className={labelCls}>
                الأجر بالشهر ({currency})
                <input
                  type="number"
                  min="0"
                  value={monthlyRate}
                  onChange={(e) => setMonthlyRate(e.target.value)}
                  className={`${inputCls} tabular-nums`}
                />
              </label>
              <label className={labelCls}>
                طريقة الخلاص
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as WorkerPaymentMethod)}
                  className={inputCls}
                >
                  {(Object.keys(PAYMENT_METHOD_LABELS) as WorkerPaymentMethod[]).map((pm) => (
                    <option key={pm} value={pm}>
                      {PAYMENT_METHOD_LABELS[pm]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelCls}>
                رقم CNSS
                <input
                  value={cnss}
                  onChange={(e) => setCnss(e.target.value)}
                  placeholder="123456789"
                  dir="ltr"
                  className={`${inputCls} tabular-nums text-start`}
                />
              </label>
              <label className={`${labelCls} sm:col-span-2`}>
                رقم RIB البنكي
                <input
                  value={rib}
                  onChange={(e) => setRib(e.target.value)}
                  placeholder="007 000 0000000000000000 00"
                  dir="ltr"
                  className={`${inputCls} tabular-nums text-start`}
                />
              </label>
              <label className={labelCls}>
                تاريخ آخر خلاص
                <input
                  type="date"
                  value={lastPaymentDate}
                  onChange={(e) => setLastPaymentDate(e.target.value)}
                  className={`${inputCls} tabular-nums`}
                />
              </label>
              {isEdit && (
                <label className={labelCls}>
                  مبالغ مخلصة سابقاً ({currency})
                  <input
                    type="number"
                    min="0"
                    value={totalPaidManual}
                    onChange={(e) => setTotalPaidManual(e.target.value)}
                    className={`${inputCls} tabular-nums`}
                  />
                </label>
              )}
            </div>
          </section>

          {/* 4. Emergency Contact */}
          <section className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              04. شخص للاتصال فحالة الطوارئ
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className={labelCls}>
                السمية (وقرابته)
                <input
                  value={emergencyName}
                  onChange={(e) => setEmergencyName(e.target.value)}
                  placeholder="مثال: الأخ / الزوجة"
                  className={inputCls}
                />
              </label>
              <label className={labelCls}>
                رقم التيليفون ديالو
                <input
                  type="tel"
                  value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(e.target.value)}
                  placeholder="06XXXXXXXX"
                  dir="ltr"
                  className={`${inputCls} tabular-nums text-start`}
                />
              </label>
            </div>
          </section>

          {/* 5. Documents */}
          <section className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              05. الوثائق (صور مضغوطة ومخزنة فالجهاز)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {(
                [
                  { key: 'cinImage', label: 'صورة CIN' },
                  { key: 'contractImage', label: 'صورة العقد' },
                  { key: 'medicalCertImage', label: 'شهادة طبية' },
                ] as { key: keyof WorkerDocuments; label: string }[]
              ).map((doc) => {
                const src = documents[doc.key];
                return (
                  <div
                    key={doc.key}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {doc.label}
                      </span>
                      {src && (
                        <button
                          type="button"
                          onClick={() => setDocuments((prev) => ({ ...prev, [doc.key]: undefined }))}
                          className="text-xs text-red-600 dark:text-red-400 hover:underline"
                        >
                          حذف
                        </button>
                      )}
                    </div>
                    {src ? (
                      <div className="relative h-28 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800">
                        <img
                          src={src}
                          alt={doc.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="h-28 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-slate-400 gap-1">
                        <FileText className="w-5 h-5" />
                        <span className="text-xs">ما مرفوعاش</span>
                      </div>
                    )}
                    <label className="min-h-[38px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{src ? 'تبديل' : 'رفع صورة'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(ev) => void handleDocUpload(doc.key, ev)}
                        className="hidden"
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 6. Notes */}
          <section className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <label className={labelCls}>
              06. ملاحظات
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="معلومات إضافية، أوقات العمل، التزام العامل..."
                className={`${inputCls} py-2.5 min-h-[84px]`}
              />
            </label>
          </section>
        </form>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0 bg-slate-50/70 dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            form="worker-full-form"
            disabled={busyUpload}
            className="min-h-[42px] px-5 rounded-lg bg-[#0F4C5C] hover:bg-[#0c3d4a] dark:bg-cyan-600 dark:hover:bg-cyan-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <Check className="w-4 h-4" />
            <span>{isEdit ? 'حفظ التعديلات' : 'إضافة العامل'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
