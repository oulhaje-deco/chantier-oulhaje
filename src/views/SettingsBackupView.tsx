import React, { useEffect, useState } from 'react';
import { Download, Upload, Shield, Save, X } from 'lucide-react';
import { useApp } from '../store/useAppStore';
import { CurrencyCode, LanguageCode, ThemeMode } from '../types';
import { LANGUAGES, tLabel } from '../i18n';
import {
  getVoicePrefsByLang,
  isArabicVoice,
  setVoicePrefForLang,
  VOICE_LANGUAGE_SLOTS,
} from '../utils/voiceMatcher';
import { PWAInstallButton } from '../components/PWAInstallButton';

export const SettingsBackupView: React.FC = () => {
  const {
    data,
    setData,
    t,
    lang,
    setLang,
    theme,
    setTheme,
    currency,
    setCurrency,
    exportBackupJson,
    importBackupJson,
    showToast,
    requestConfirm,
  } = useApp();

  const [newExpCat, setNewExpCat] = useState('');
  const [newSrvType, setNewSrvType] = useState('');
  const [pinDraft, setPinDraft] = useState(data.settings.pinCode);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voicePrefs, setVoicePrefs] = useState<Partial<Record<LanguageCode, string>>>(() =>
    getVoicePrefsByLang()
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices() || [];
      setAvailableVoices(list);
    };
    const syncPrefs = () => setVoicePrefs(getVoicePrefsByLang());
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    window.addEventListener('modir-voice-pref-changed', syncPrefs);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      window.removeEventListener('modir-voice-pref-changed', syncPrefs);
    };
  }, []);

  const updateSettings = (patch: Partial<typeof data.settings>) => {
    setData((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  };

  const updateRates = (patch: Partial<typeof data.rates>) => {
    setData((prev) => ({ ...prev, rates: { ...prev.rates, ...patch } }));
  };

  const handleDownloadBackup = (withPin: boolean) => {
    const json = exportBackupJson(withPin);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `modir-awrach-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t.settings.backupDownloaded);
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const raw = reader.result;
        requestConfirm({
          title: t.settings.restoreConfirmTitle,
          message: t.settings.restoreConfirmMsg,
          onConfirm: () => {
            const res = importBackupJson(raw);
            if (!res.ok) showToast(res.error || t.settings.restoreError);
          },
        });
      }
    };
    reader.readAsText(f);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.settings}</h1>

      {/* 1. Company Profile */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t.settings.companySection}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.settings.companyName}</span>
            <input value={data.settings.companyName} onChange={(e) => updateSettings({ companyName: e.target.value })} className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
          </label>
          <label>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.settings.ownerName}</span>
            <input value={data.settings.ownerName} onChange={(e) => updateSettings({ ownerName: e.target.value })} className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
          </label>
          <label>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.settings.phone}</span>
            <input value={data.settings.phone} onChange={(e) => updateSettings({ phone: e.target.value })} className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" />
          </label>
          <label>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.settings.city}</span>
            <input value={data.settings.city} onChange={(e) => updateSettings({ city: e.target.value })} className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
          </label>
        </div>
      </section>

      {/* 2. App Preferences */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t.settings.appSection}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.settings.language}</span>
            <select value={lang} onChange={(e) => setLang(e.target.value as LanguageCode)} className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
          </label>
          <label>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.settings.currency}</span>
            <select value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)} className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
              <option value="MAD">{t.settings.currencyMad}</option>
              <option value="EUR">{t.settings.currencyEur}</option>
              <option value="USD">{t.settings.currencyUsd}</option>
            </select>
          </label>
          <label>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.settings.themeLabel}</span>
            <select value={theme} onChange={(e) => setTheme(e.target.value as ThemeMode)} className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
              <option value="light">{t.themeLight}</option>
              <option value="dark">{t.themeDark}</option>
              <option value="auto">{t.themeAuto}</option>
            </select>
          </label>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">اختيار الصوت</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {availableVoices.length} صوت متوفر فهاد الجهاز
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {VOICE_LANGUAGE_SLOTS.map((slot) => (
              <label key={slot.code} className="block">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {slot.label} <span className="opacity-75" dir="ltr">({slot.hint})</span>
                </span>
                <select
                  value={voicePrefs[slot.code] || ''}
                  onChange={(e) => {
                    const next = e.target.value;
                    setVoicePrefForLang(slot.code, next, Boolean(next));
                    setVoicePrefs((prev) => {
                      const copy = { ...prev };
                      if (next) copy[slot.code] = next;
                      else delete copy[slot.code];
                      return copy;
                    });
                    showToast(next ? `تم حفظ ${slot.label}` : `تم تفعيل الاختيار التلقائي (${slot.label})`);
                  }}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  <option value="">تلقائي ({slot.hint})</option>
                  {availableVoices.map((v) => (
                    <option key={`${slot.code}-${v.voiceURI}-${v.name}`} value={v.voiceURI || v.name}>
                      {v.name} ({v.lang}){isArabicVoice(v) ? ' — عربي' : ''}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              التطبيق مجاني 100% — كل الميزات والصوت والميكرو والتحميل فابور بلا اشتراك.
            </span>
            <PWAInstallButton variant="settings" />
          </div>
        </div>
      </section>

      {/* 3. Quote Rates & Categories */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t.settings.ratesSection}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label><span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.settings.wallSimpleRate}</span><input type="number" min="0" value={data.rates.wallSimple} onChange={(e) => updateRates({ wallSimple: Math.max(0, Number(e.target.value) || 0) })} className="mt-1 w-full min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" /></label>
          <label><span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.settings.wallJotunRate}</span><input type="number" min="0" value={data.rates.wallJotun} onChange={(e) => updateRates({ wallJotun: Math.max(0, Number(e.target.value) || 0) })} className="mt-1 w-full min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" /></label>
          <label><span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.settings.ceilingRate}</span><input type="number" min="0" value={data.rates.ceilingJotun} onChange={(e) => updateRates({ ceilingJotun: Math.max(0, Number(e.target.value) || 0) })} className="mt-1 w-full min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" /></label>
          <label><span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.settings.defaultProfitPct}</span><input type="number" min="0" max="100" value={data.rates.defaultProfitPercent} onChange={(e) => updateRates({ defaultProfitPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} className="mt-1 w-full min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" /></label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="space-y-2">
            <div className="flex gap-2">
              <input value={newExpCat} onChange={(e) => setNewExpCat(e.target.value)} placeholder={t.settings.newExpCatPlaceholder} className="flex-1 min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              <button
                type="button"
                onClick={() => {
                  const val = newExpCat.trim();
                  if (!val || data.settings.customExpenseCategories.includes(val)) return;
                  updateSettings({ customExpenseCategories: [...data.settings.customExpenseCategories, val] });
                  setNewExpCat('');
                  showToast(t.settings.expCatAdded);
                }}
                className="px-3.5 rounded-lg bg-[#0F4C5C] text-white text-[13px] font-semibold"
              >
                {t.add}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {data.settings.customExpenseCategories.map((c) => (
                <span key={c} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200">
                  <span>{tLabel(c, t)}</span>
                  {data.settings.customExpenseCategories.length > 1 && (
                    <button
                      type="button"
                      aria-label={t.delete}
                      onClick={() =>
                        updateSettings({
                          customExpenseCategories: data.settings.customExpenseCategories.filter((x) => x !== c),
                        })
                      }
                      className="text-slate-400 hover:text-red-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex gap-2">
              <input value={newSrvType} onChange={(e) => setNewSrvType(e.target.value)} placeholder={t.settings.newSrvTypePlaceholder} className="flex-1 min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              <button
                type="button"
                onClick={() => {
                  const val = newSrvType.trim();
                  if (!val || data.settings.customServiceTypes.includes(val)) return;
                  updateSettings({ customServiceTypes: [...data.settings.customServiceTypes, val] });
                  setNewSrvType('');
                  showToast(t.settings.srvTypeAdded);
                }}
                className="px-3.5 rounded-lg bg-[#0F4C5C] text-white text-[13px] font-semibold"
              >
                {t.add}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {data.settings.customServiceTypes.map((s) => (
                <span key={s} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200">
                  <span>{tLabel(s, t)}</span>
                  {data.settings.customServiceTypes.length > 1 && (
                    <button
                      type="button"
                      aria-label={t.delete}
                      onClick={() =>
                        updateSettings({
                          customServiceTypes: data.settings.customServiceTypes.filter((x) => x !== s),
                        })
                      }
                      className="text-slate-400 hover:text-red-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Security PIN & Auto-lock */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#0F4C5C] dark:text-cyan-400" />
          <span>{t.settings.securitySection}</span>
        </h2>
        <div className="flex flex-wrap items-center gap-4 text-[13px]">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={data.settings.pinEnabled}
              onChange={(e) => {
                updateSettings({ pinEnabled: e.target.checked });
                showToast(t.save);
              }}
            />
            <span>{t.settings.enableLock}</span>
          </label>
          <select
            value={data.settings.autoLockMinutes}
            onChange={(e) => updateSettings({ autoLockMinutes: Number(e.target.value) as 0 | 1 | 5 })}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          >
            <option value={0}>{t.settings.autoLockOff}</option>
            <option value={1}>{t.settings.autoLock1}</option>
            <option value={5}>{t.settings.autoLock5}</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="password"
            maxLength={6}
            value={pinDraft}
            onChange={(e) => setPinDraft(e.target.value.replace(/[^0-9]/g, ''))}
            placeholder={t.settings.pinPlaceholder}
            className="w-44 min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums text-sm"
          />
          <button
            type="button"
            onClick={() => {
              if (pinDraft.length === 4 || pinDraft.length === 6) {
                updateSettings({ pinCode: pinDraft });
                showToast(t.settings.pinUpdated);
              } else {
                showToast(t.settings.pinInvalid);
              }
            }}
            className="min-h-[40px] px-4 rounded-lg bg-[#0F4C5C] text-white text-[13px] font-semibold flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            <span>{t.settings.savePin}</span>
          </button>
        </div>
      </section>

      {/* 5. Backup & Restore */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t.settings.backupSection}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {t.settings.lastBackup} <span>{data.settings.lastBackupAt || '-'}</span>
            </p>
          </div>
          <select
            value={data.settings.backupFrequency}
            onChange={(e) => updateSettings({ backupFrequency: e.target.value as 'manual' | 'daily' | 'weekly' | 'monthly' })}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          >
            <option value="manual">{t.settings.freqManual}</option>
            <option value="daily">{t.settings.freqDaily}</option>
            <option value="weekly">{t.settings.freqWeekly}</option>
            <option value="monthly">{t.settings.freqMonthly}</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => handleDownloadBackup(true)}
            className="min-h-[42px] px-4 rounded-lg bg-[#0F4C5C] text-white text-[13px] font-semibold flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>{t.settings.downloadBackup}</span>
          </button>
          <label className="min-h-[42px] px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[13px] font-medium flex items-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{t.settings.restoreBackup}</span>
            <input type="file" accept="application/json" onChange={handleRestoreFile} className="hidden" />
          </label>
        </div>
        <p className="text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">
          {t.settings.localDataNote} ({data.settings.email}).
        </p>
      </section>
    </div>
  );
};
