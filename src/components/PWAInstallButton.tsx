import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useApp } from '../store/useAppStore';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { lang } = useApp();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const label =
    lang === 'fr'
      ? 'Installer'
      : lang === 'en'
        ? 'Install'
        : lang === 'ar'
          ? 'تثبيت'
          : 'تيليشارجي';

  const settingsLabel =
    lang === 'fr'
      ? "Installer l'application (Gratuit)"
      : lang === 'en'
        ? 'Install app on phone or PC (Free)'
        : lang === 'ar'
          ? 'تثبيت التطبيق على الهاتف والكمبيوتر (مجاني)'
          : 'تيليشارجي التطبيق فالتيليفون و البيسي (فابور)';

  const guideTitle =
    lang === 'fr'
      ? "Installer l'application"
      : lang === 'en'
        ? 'Install App'
        : lang === 'ar'
          ? 'تثبيت التطبيق'
          : 'كيفاش تتيليشارجي التطبيق';

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  if (variant === 'compact' && !isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title={settingsLabel}
        aria-label={label}
        className={
          variant === 'settings'
            ? 'min-h-[42px] px-4 rounded-lg bg-[#0F4C5C] hover:bg-[#0c3d4a] dark:bg-cyan-600 dark:hover:bg-cyan-500 text-white text-[13px] font-semibold flex items-center gap-2 transition-colors'
            : 'min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0'
        }
      >
        {isIOS ? <Smartphone className="w-4 h-4 text-[#0F4C5C] dark:text-cyan-400" /> : <Download className="w-4 h-4" />}
        <span className={variant === 'compact' ? 'hidden md:inline' : ''}>
          {variant === 'settings' ? settingsLabel : label}
        </span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{guideTitle}</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <div className="text-sm text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
                <p>1. ضغط على زر المشاركة (Share) فـ Safari لتحت.</p>
                <p>2. اختار &quot;Add to Home Screen&quot; / &quot;إضافة للشاشة الرئيسية&quot;.</p>
                <p>3. التطبيق غادي يتثبت مجاناً 100% فالتيليفون ديالك.</p>
              </div>
            ) : (
              <div className="text-sm text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
                <p>1. فـ Chrome أو Edge على البيسي أو أندرويد، ضغط على أيقونة التثبيت فـ شريط العنوان.</p>
                <p>2. أو فتح قائمة المتصفح واختار &quot;تثبيت التطبيق / Install app&quot;.</p>
                <p>3. خدام ديما فابور 100% بلا خلاص وبلا اشتراك.</p>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[40px] rounded-lg bg-[#0F4C5C] hover:bg-[#0c3d4a] text-white text-sm font-semibold transition-colors"
            >
              {lang === 'fr' ? 'Fermer' : lang === 'en' ? 'Close' : 'سد'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
