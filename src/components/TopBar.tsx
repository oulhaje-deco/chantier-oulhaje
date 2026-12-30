import React, { useState, useRef, useEffect } from 'react';
import { Globe, Sun, Moon, Monitor, Eye, EyeOff, MessageSquare, Menu, Lock, ShieldCheck, User } from 'lucide-react';
import { useApp } from '../store/useAppStore';
import { LANGUAGES } from '../i18n';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onOpenMobileMenu }) => {
  const {
    data,
    lang,
    setLang,
    t,
    theme,
    setTheme,
    hideNumbers,
    requestToggleHideNumbers,
    userRole,
    requestSwitchRole,
    setAiOpen,
    lockApp,
    alerts,
    setActiveTab,
  } = useApp();

  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const cycleTheme = () => {
    const next = theme === 'light' ? 'dark' : theme === 'dark' ? 'auto' : 'light';
    setTheme(next);
  };

  const ThemeIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor;
  const currentLang = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];
  const dangerAlerts = alerts.filter((a) => a.level === 'danger' || a.level === 'warning').length;

  return (
    <header className="no-print sticky top-0 z-30 h-14 px-3 sm:px-6 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
      {/* Start: Mobile Menu + Brand Wordmark */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Menu"
          className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('dashboard')}
          className="flex items-center gap-2.5 min-w-0 whitespace-nowrap shrink-0 text-start"
        >
          <img
            src={data.settings.logoUrl}
            alt={data.settings.companyName}
            referrerPolicy="no-referrer"
            className="w-7 h-7 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <span className="font-bold text-[15px] sm:text-base text-slate-900 dark:text-white truncate">
            {t.appName}
          </span>
        </button>
      </div>

      {/* End: Persistent Global Buttons requested in spec */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* 1. Language Switcher */}
        <div className="relative" ref={langRef}>
          <button
            type="button"
            onClick={() => setLangOpen((v) => !v)}
            aria-label="Language"
            className="min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="w-4 h-4 text-[#0F4C5C] dark:text-cyan-400" />
            <span className="hidden sm:inline">{currentLang.native}</span>
          </button>
          {langOpen && (
            <div className="absolute end-0 mt-1.5 w-40 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg z-50">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => {
                    setLang(l.code);
                    setLangOpen(false);
                  }}
                  className={`w-full px-3 py-2.5 text-sm flex items-center justify-between transition-colors ${
                    lang === l.code
                      ? 'bg-slate-100 dark:bg-slate-800 font-semibold text-[#0F4C5C] dark:text-cyan-400'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span>{l.label}</span>
                  <span className="text-xs text-slate-400 tabular-nums">{l.dir.toUpperCase()}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 2. Theme Toggle (Light / Dark / Auto) */}
        <button
          type="button"
          onClick={cycleTheme}
          title={theme === 'light' ? t.themeLight : theme === 'dark' ? t.themeDark : t.themeAuto}
          aria-label="Theme"
          className="min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <ThemeIcon className="w-4 h-4" />
          <span className="hidden md:inline">
            {theme === 'light' ? t.themeLight : theme === 'dark' ? t.themeDark : t.themeAuto}
          </span>
        </button>

        {/* 3. Hide Numbers Toggle (PIN Protected Reveal) */}
        <button
          type="button"
          onClick={requestToggleHideNumbers}
          title={hideNumbers ? t.showNumbers : t.hideNumbers}
          aria-label="Privacy toggle"
          className={`min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-lg border text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            hideNumbers
              ? 'border-amber-500/60 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          {hideNumbers ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          <span className="hidden md:inline">{hideNumbers ? '****' : t.hideNumbers}</span>
        </button>

        {/* Optional Quick Lock when PIN enabled */}
        {data.settings.pinEnabled && (
          <button
            type="button"
            onClick={lockApp}
            title="Lock"
            aria-label="Lock"
            className="hidden sm:flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Lock className="w-4 h-4" />
          </button>
        )}

        {/* Role Switcher (Owner / Worker) for strict assistant permissions */}
        <button
          type="button"
          onClick={() => requestSwitchRole(userRole === 'owner' ? 'worker' : 'owner')}
          title={userRole === 'owner' ? 'وضع المالك — اضغط للتحويل لوضع الخدام' : 'وضع الخدام — اضغط للرجوع للمالك'}
          aria-label="Role switcher"
          className={`min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-lg border text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            userRole === 'owner'
              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          {userRole === 'owner' ? <ShieldCheck className="w-4 h-4" /> : <User className="w-4 h-4" />}
          <span className="hidden lg:inline">{userRole === 'owner' ? 'المالك' : 'خدام'}</span>
        </button>

        {/* Free PWA Install button (auto-hidden when already installed) */}
        <PWAInstallButton variant="compact" />

        {/* 4. Global Omni Assistant Button (Owner / Admin only) */}
        {userRole === 'owner' && (
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            className="min-h-[40px] px-3 flex items-center gap-1.5 rounded-lg bg-[#0F4C5C] hover:bg-[#0c3d4a] dark:bg-cyan-600 dark:hover:bg-cyan-500 text-white text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquare className="w-4 h-4" />
            <span className="hidden sm:inline">المساعد الشامل</span>
          </button>
        )}

        {/* Alert jump indicator (real count only) */}
        {dangerAlerts > 0 && (
          <button
            type="button"
            onClick={() => setActiveTab('alerts')}
            title={t.nav.alerts}
            className="hidden xl:flex min-h-[40px] px-2.5 items-center rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-[13px] font-semibold tabular-nums whitespace-nowrap shrink-0"
          >
            {dangerAlerts}
          </button>
        )}
      </div>
    </header>
  );
};
