import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useApp } from '../store/useAppStore';

export const ConfirmModal: React.FC = () => {
  const { confirmRequest, closeConfirm, requestPin, t } = useApp();
  if (!confirmRequest) return null;

  const handleConfirm = () => {
    const req = confirmRequest;
    closeConfirm();
    if (req.requirePin) {
      requestPin(t.pin.enterForAction, req.onConfirm);
    } else {
      req.onConfirm();
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{confirmRequest.title}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{confirmRequest.message}</p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={closeConfirm}
            className="min-h-[40px] px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="min-h-[40px] px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
          >
            {confirmRequest.confirmLabel || t.confirm}
          </button>
        </div>
      </div>
    </div>
  );
};
