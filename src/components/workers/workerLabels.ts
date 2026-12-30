import {
  WorkerContractType,
  WorkerMaritalStatus,
  WorkerPayBasis,
  WorkerPaymentMethod,
  WorkerRating,
  WorkerTrade,
} from '../../types';

export const ALL_WORKER_TRADES: WorkerTrade[] = [
  'master',
  'assistant',
  'blacksmith',
  'carpenter',
  'electrician',
  'plumber',
  'painter',
  'driver',
  'guard',
  'employee',
  'other',
];

export const CONTRACT_LABELS: Record<WorkerContractType, string> = {
  daily: 'بالنهار',
  monthly: 'بالشهر',
  task: 'بالمهمة',
  cdi: 'رسمي CDI',
  cdd: 'رسمي CDD',
};

export const PAY_BASIS_LABELS: Record<WorkerPayBasis, string> = {
  day: 'بالنهار',
  hour: 'بالساعة',
  month: 'بالشهر',
};

export const PAYMENT_METHOD_LABELS: Record<WorkerPaymentMethod, string> = {
  cash: 'كاش',
  bank: 'تحويل بنكي',
};

export const MARITAL_LABELS: Record<WorkerMaritalStatus, string> = {
  single: 'عازب',
  married: 'متزوج',
};

export const RATING_META: Record<WorkerRating, { label: string; colorClass: string }> = {
  excellent: { label: 'ممتاز', colorClass: 'text-emerald-700 dark:text-emerald-400' },
  good: { label: 'مزيان', colorClass: 'text-[#0F4C5C] dark:text-cyan-400' },
  average: { label: 'متوسط', colorClass: 'text-amber-700 dark:text-amber-400' },
  weak: { label: 'ضعيف', colorClass: 'text-red-700 dark:text-red-400' },
};

export function normalizeTelHref(phone?: string): string {
  const digits = (phone || '').replace(/[^\d+]/g, '');
  return digits ? `tel:${digits}` : '';
}

export function normalizeWhatsAppHref(phone?: string, workerName?: string): string {
  let digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  // Convert Moroccan local 06/07 numbers to international +212 format for wa.me
  if (digits.startsWith('0') && digits.length === 10) {
    digits = `212${digits.slice(1)}`;
  }
  const msg = workerName ? `?text=${encodeURIComponent(`السلام ${workerName}، `)}` : '';
  return `https://wa.me/${digits}${msg}`;
}

export function getWorkerInitials(name: string, nameAr?: string): string {
  const src = (nameAr || name || 'ع').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}
