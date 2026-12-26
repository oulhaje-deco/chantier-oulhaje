import React, { useState } from 'react';
import { Lock, X, Delete, ShieldCheck } from 'lucide-react';
import { useApp } from '../store/useAppStore';

interface PinPadProps {
  title: string;
  subtitle?: string;
  expectedPinLength: number;
  onSubmit: (pin: string) => boolean;
  onClose?: () => void;
  fullScreen?: boolean;
}

const PinPad: React.FC<PinPadProps> = ({
  title,
  subtitle,
  expectedPinLength,
  onSubmit,
  onClose,
  fullScreen = false,
}) => {
  const { t, data, showToast } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [recovered, setRecovered] = useState(false);

  const pushDigit = (d: string) => {
    if (pin.length >= expectedPinLength) return;
    setError('');
    const next = pin + d;
    setPin(next);
    if (next.length === expectedPinLength) {
      setTimeout(() => {
        const ok = onSubmit(next);
        if (!ok) {
          setError(t.pin.wrongPin);
          setPin('');
        }
      }, 80);
    }
  };

  const popDigit = () => {
    setError('');
    setPin((p) => p.slice(0, -1));
  };

  const wrapperClass = fullScreen
    ? 'fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4'
    : 'fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4';

  return (
    <div className={wrapperClass}>
      <div className="w-full max-w-xs rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative">
        {onClose && !fullScreen && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="absolute top-3 end-3 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-12 h-12 rounded-xl bg-[#0F4C5C]/10 dark:bg-cyan-500/15 text-[#0F4C5C] dark:text-cyan-400 flex items-center justify-center mb-3">
            {fullScreen ? <ShieldCheck className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h2>
          {subtitle && <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>}
        </div>

        {/* Dots */}
        <div className="flex items-center justify-center gap-3 mb-4" dir="ltr">
          {Array.from({ length: expectedPinLength }).map((_, i) => (
            <div
              key={i}
              className={`w-3.5 h-3.5 rounded-full border-2 transition-colors ${
                i < pin.length
                  ? 'bg-[#0F4C5C] border-[#0F4C5C] dark:bg-cyan-400 dark:border-cyan-400'
                  : 'border-slate-300 dark:border-slate-600'
              }`}
            />
          ))}
        </div>

        {error && <p className="text-xs text-center text-red-600 dark:text-red-400 mb-3 font-medium">{error}</p>}
        {recovered && (
          <p className="text-xs text-center text-emerald-600 dark:text-emerald-400 mb-3">
            {t.pin.recoverySent} ({data.settings.email})
          </p>
        )}

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-2.5" dir="ltr">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pushDigit(d)}
              className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-lg font-semibold text-slate-900 dark:text-white tabular-nums transition-colors active:scale-95"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setRecovered(true);
              showToast(t.pin.recoverySent);
            }}
            className="h-12 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 px-1"
          >
            {t.pin.forgotPin}
          </button>
          <button
            type="button"
            onClick={() => pushDigit('0')}
            className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-lg font-semibold text-slate-900 dark:text-white tabular-nums transition-colors active:scale-95"
          >
            0
          </button>
          <button
            type="button"
            onClick={popDigit}
            aria-label="Backspace"
            className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-center text-slate-400 mt-4">{t.pin.defaultHint}</p>
      </div>
    </div>
  );
};

export const PinModal: React.FC = () => {
  const { pinRequest, closePinRequest, verifyPinAndRun, data } = useApp();
  if (!pinRequest) return null;

  return (
    <PinPad
      title={pinRequest.title}
      expectedPinLength={data.settings.pinCode.length || 4}
      onSubmit={verifyPinAndRun}
      onClose={closePinRequest}
    />
  );
};

export const AppLockScreen: React.FC = () => {
  const { isLocked, unlockApp, data, t, logAction } = useApp();
  if (!isLocked) return null;

  return (
    <PinPad
      fullScreen
      title={t.pin.enterToUnlock}
      subtitle={`${data.settings.companyName} · ${data.settings.ownerName}`}
      expectedPinLength={data.settings.pinCode.length || 4}
      onSubmit={(entered) => {
        if (entered === data.settings.pinCode) {
          unlockApp();
          return true;
        }
        logAction('security', t.settings.securitySection, t.pin.wrongUnlockLog);
        return false;
      }}
    />
  );
};
