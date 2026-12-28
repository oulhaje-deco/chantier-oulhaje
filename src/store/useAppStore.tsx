import React, { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react';
import {
  ActivityLog,
  AppData,
  CurrencyCode,
  LanguageCode,
  NavTab,
  ThemeMode,
  UserRole,
  AIProposedAction,
  Workshop,
  Expense,
  Worker,
  Advance,
  StockItem,
  StockPurchase,
  Droguerie,
  DrogueriePayment,
  Client,
  QuoteEstimate,
  InvoiceDoc,
  PhotoItem,
  WorkshopMaterialUsage,
  TimeEntry,
} from '../types';
import { INITIAL_SEED_DATA } from '../data/seedData';
import { CentralDataSnapshot, computeCentralSnapshot } from './centralStore';
import { I18N, getDirection, tLabel } from '../i18n';
import {
  daysBetween,
  findCalendarConflicts,
  getEntryDurationMs,
  getWorkerStats,
  getWorkshopProgress,
  todayISO,
  uid,
} from '../utils/calculations';

const STORAGE_KEY = 'modir_awrach_data_v1';
const PREFS_KEY = 'modir_awrach_prefs_v1';
const PRE_RESTORE_KEY = 'modir_awrach_pre_restore_v1';
const EXIT_WINDOW_MS = 2000;

interface NavHistoryState {
  appGuard: true;
  role: 'root' | 'page';
  tab?: NavTab;
  workshopId?: string | null;
  depth?: number;
}

const ROOT_HISTORY_STATE: NavHistoryState = { appGuard: true, role: 'root' };

function makePageHistoryState(tab: NavTab, workshopId: string | null, depth: number): NavHistoryState {
  return { appGuard: true, role: 'page', tab, workshopId, depth };
}

interface UIPrefs {
  lang: LanguageCode;
  theme: ThemeMode;
  currency: CurrencyCode;
  hideNumbers: boolean;
  userRole: UserRole;
}

interface PinRequest {
  title: string;
  onSuccess: () => void;
}

interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  requirePin?: boolean;
  onConfirm: () => void;
}

export interface ComputedAlert {
  id: string;
  level: 'danger' | 'warning' | 'info' | 'success';
  category: string;
  message: string;
  targetTab?: NavTab;
  workshopId?: string;
}

interface AppContextValue {
  data: AppData;
  centralSnapshot: CentralDataSnapshot;
  setData: React.Dispatch<React.SetStateAction<AppData>>;
  lang: LanguageCode;
  setLang: (l: LanguageCode) => void;
  t: (typeof I18N)['dar'];
  dir: 'rtl' | 'ltr';
  theme: ThemeMode;
  setTheme: (m: ThemeMode) => void;
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
  hideNumbers: boolean;
  requestToggleHideNumbers: () => void;
  userRole: UserRole;
  requestSwitchRole: (next: UserRole) => void;
  isLocked: boolean;
  unlockApp: () => void;
  lockApp: () => void;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  goBack: (fallbackTab?: NavTab) => void;
  selectedWorkshopId: string | null;
  openWorkshop: (id: string) => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (v: boolean) => void;
  aiOpen: boolean;
  setAiOpen: (v: boolean) => void;
  pinRequest: PinRequest | null;
  closePinRequest: () => void;
  requestPin: (title: string, onSuccess: () => void) => void;
  verifyPinAndRun: (pin: string) => boolean;
  confirmRequest: ConfirmRequest | null;
  closeConfirm: () => void;
  requestConfirm: (req: ConfirmRequest) => void;
  toast: string | null;
  showToast: (msg: string, durationMs?: number) => void;
  logAction: (action: ActivityLog['action'], entity: string, summary: string) => void;
  alerts: ComputedAlert[];
  nowMs: number;
  // CRUD helpers
  upsertWorkshop: (ws: Workshop) => void;
  archiveWorkshop: (id: string, archived: boolean) => void;
  deleteWorkshop: (id: string) => void;
  settleWorkshop: (id: string) => void;
  addExpense: (exp: Expense) => void;
  updateExpense: (exp: Expense) => void;
  deleteExpense: (id: string) => void;
  upsertWorker: (w: Worker) => void;
  deleteWorker: (id: string) => void;
  addAdvance: (a: Advance) => void;
  deleteAdvance: (id: string) => void;
  startTimer: (workshopId: string, personType: 'worker' | 'partner', personId: string, personName: string, note?: string) => void;
  togglePauseTimer: (entryId: string) => void;
  stopTimer: (entryId: string) => void;
  upsertStockItem: (item: StockItem) => void;
  recordStockPurchase: (p: Omit<StockPurchase, 'id' | 'createdAt'>) => void;
  distributeMaterialToWorkshop: (usage: Omit<WorkshopMaterialUsage, 'id' | 'linkedExpenseId'>) => void;
  upsertDroguerie: (d: Droguerie) => void;
  recordDrogueriePayment: (p: Omit<DrogueriePayment, 'id' | 'createdAt'>) => void;
  upsertClient: (c: Client) => void;
  deleteClient: (id: string) => void;
  saveQuote: (q: QuoteEstimate) => void;
  saveInvoice: (inv: InvoiceDoc) => void;
  addPhoto: (p: Omit<PhotoItem, 'id'>) => void;
  togglePhotoPrivacy: (id: string) => void;
  deletePhoto: (id: string) => void;
  exportBackupJson: (protectWithPin?: boolean) => string;
  importBackupJson: (raw: string) => { ok: boolean; error?: string };
  executeAIAction: (action: AIProposedAction) => string;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadInitialData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_SEED_DATA;
    const parsed = JSON.parse(raw) as Partial<AppData>;
    if (!parsed || !Array.isArray(parsed.workshops)) return INITIAL_SEED_DATA;

    const merged: AppData = {
      ...INITIAL_SEED_DATA,
      ...parsed,
      workshops: Array.isArray(parsed.workshops) ? parsed.workshops : INITIAL_SEED_DATA.workshops,
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : INITIAL_SEED_DATA.expenses,
      workers: Array.isArray(parsed.workers) ? parsed.workers : INITIAL_SEED_DATA.workers,
      stockItems: Array.isArray(parsed.stockItems) ? parsed.stockItems : INITIAL_SEED_DATA.stockItems,
      clients: Array.isArray(parsed.clients) ? parsed.clients : INITIAL_SEED_DATA.clients,
      drogueries: Array.isArray(parsed.drogueries) ? parsed.drogueries : INITIAL_SEED_DATA.drogueries,
    };

    // Recover automatically if a previous corrupted/empty session wiped all core tables
    const isCompletelyEmpty =
      merged.workshops.length === 0 &&
      merged.workers.length === 0 &&
      merged.stockItems.length === 0 &&
      merged.expenses.length === 0 &&
      merged.clients.length === 0;
    if (isCompletelyEmpty) return INITIAL_SEED_DATA;

    return merged;
  } catch {
    return INITIAL_SEED_DATA;
  }
}

function loadInitialPrefs(): UIPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { lang: 'dar', theme: 'light', currency: 'MAD', hideNumbers: false, userRole: 'owner' };
    return { lang: 'dar', theme: 'light', currency: 'MAD', hideNumbers: false, userRole: 'owner', ...JSON.parse(raw) };
  } catch {
    return { lang: 'dar', theme: 'light', currency: 'MAD', hideNumbers: false, userRole: 'owner' };
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AppData>(loadInitialData);
  const [prefs, setPrefs] = useState<UIPrefs>(loadInitialPrefs);
  const [activeTab, setActiveTabState] = useState<NavTab>('dashboard');
  const [selectedWorkshopId, setSelectedWorkshopId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [pinRequest, setPinRequest] = useState<PinRequest | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    const init = loadInitialData();
    return Boolean(init.settings.pinEnabled);
  });
  const [nowMs, setNowMs] = useState<number>(Date.now());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const centralSnapshot = useMemo(() => computeCentralSnapshot(data, nowMs), [data, nowMs]);

  const showToast = useCallback((msg: string, durationMs = 3200) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(msg);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Persist data & prefs to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // quota safeguard
    }
  }, [data]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  // Live tick for running timers
  const hasRunningTimer = data.timeEntries.some((te) => te.status === 'running');
  useEffect(() => {
    if (!hasRunningTimer) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasRunningTimer]);

  // Sync HTML dir/lang & dark mode class
  const dir = getDirection(prefs.lang);
  useEffect(() => {
    document.documentElement.lang = prefs.lang === 'dar' ? 'ar' : prefs.lang;
    document.documentElement.dir = dir;
  }, [prefs.lang, dir]);

  useEffect(() => {
    const apply = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldDark = prefs.theme === 'dark' || (prefs.theme === 'auto' && prefersDark);
      document.documentElement.classList.toggle('dark', shouldDark);
    };
    apply();
    if (prefs.theme === 'auto') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [prefs.theme]);

  // Auto-lock timer on inactivity
  useEffect(() => {
    if (!data.settings.pinEnabled || !data.settings.autoLockMinutes || isLocked) return;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setIsLocked(true), data.settings.autoLockMinutes * 60 * 1000);
    };
    reset();
    window.addEventListener('pointerdown', reset);
    window.addEventListener('keydown', reset);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', reset);
      window.removeEventListener('keydown', reset);
    };
  }, [data.settings.pinEnabled, data.settings.autoLockMinutes, isLocked]);

  const t = I18N[prefs.lang];

  const logAction = useCallback((action: ActivityLog['action'], entity: string, summary: string) => {
    setData((prev) => ({
      ...prev,
      logs: [
        { id: uid('log'), action, entity, summary, timestamp: new Date().toISOString() },
        ...prev.logs.slice(0, 299),
      ],
    }));
  }, []);

  const requestPin = useCallback((title: string, onSuccess: () => void) => {
    setPinRequest({ title, onSuccess });
  }, []);

  const verifyPinAndRun = useCallback(
    (pin: string) => {
      if (pin === data.settings.pinCode) {
        const cb = pinRequest?.onSuccess;
        setPinRequest(null);
        cb?.();
        return true;
      }
      logAction('security', t.settings.securitySection, t.pin.wrongPinLog);
      return false;
    },
    [data.settings.pinCode, pinRequest, logAction, t]
  );

  const requestToggleHideNumbers = useCallback(() => {
    if (!prefs.hideNumbers) {
      setPrefs((p) => ({ ...p, hideNumbers: true }));
      return;
    }
    requestPin(t.pin.enterToReveal, () => {
      setPrefs((p) => ({ ...p, hideNumbers: false }));
    });
  }, [prefs.hideNumbers, requestPin, t.pin.enterToReveal]);

  const requestConfirm = useCallback(
    (req: ConfirmRequest) => {
      setConfirmRequest(req);
    },
    []
  );

  const depthRef = useRef<number>(0);
  const lastBackPressRef = useRef<number>(0);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const allowExitRef = useRef<boolean>(false);
  const allowExitResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const historyInitRef = useRef<boolean>(false);

  const latestRef = useRef({
    activeTab,
    selectedWorkshopId,
    confirmRequest,
    pinRequest,
    aiOpen,
    mobileMenuOpen,
    isLocked,
    t,
  });
  latestRef.current = {
    activeTab,
    selectedWorkshopId,
    confirmRequest,
    pinRequest,
    aiOpen,
    mobileMenuOpen,
    isLocked,
    t,
  };

  const resetExitArm = useCallback(() => {
    lastBackPressRef.current = 0;
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const setActiveTab = useCallback(
    (nextTab: NavTab) => {
      resetExitArm();
      const cur = latestRef.current;
      const nextWorkshopId = nextTab === 'workshop_detail' ? cur.selectedWorkshopId : null;
      if (nextTab === cur.activeTab && nextWorkshopId === cur.selectedWorkshopId) {
        return;
      }
      const nextDepth = depthRef.current + 1;
      depthRef.current = nextDepth;
      setSelectedWorkshopId(nextWorkshopId);
      setActiveTabState(nextTab);
      try {
        window.history.pushState(makePageHistoryState(nextTab, nextWorkshopId, nextDepth), '');
      } catch {
        // ignore restricted history contexts
      }
    },
    [resetExitArm]
  );

  const openWorkshop = useCallback(
    (id: string) => {
      resetExitArm();
      const cur = latestRef.current;
      if (cur.activeTab === 'workshop_detail' && cur.selectedWorkshopId === id) {
        return;
      }
      const nextDepth = depthRef.current + 1;
      depthRef.current = nextDepth;
      setSelectedWorkshopId(id);
      setActiveTabState('workshop_detail');
      try {
        window.history.pushState(makePageHistoryState('workshop_detail', id, nextDepth), '');
      } catch {
        // ignore restricted history contexts
      }
    },
    [resetExitArm]
  );

  const goBack = useCallback((fallbackTab: NavTab = 'dashboard') => {
    const cur = latestRef.current;
    if (cur.confirmRequest) {
      setConfirmRequest(null);
      return;
    }
    if (cur.pinRequest) {
      setPinRequest(null);
      return;
    }
    if (cur.aiOpen) {
      setAiOpen(false);
      return;
    }
    if (cur.mobileMenuOpen) {
      setMobileMenuOpen(false);
      return;
    }
    if (depthRef.current > 0) {
      window.history.back();
      return;
    }
    if (cur.activeTab !== fallbackTab) {
      setSelectedWorkshopId(null);
      setActiveTabState(fallbackTab);
      depthRef.current = 0;
      try {
        window.history.replaceState(makePageHistoryState(fallbackTab, null, 0), '');
      } catch {
        // ignore restricted history contexts
      }
    }
  }, []);

  // Intercept hardware/browser back button for in-app navigation and double-back exit
  useEffect(() => {
    if (!historyInitRef.current) {
      historyInitRef.current = true;
      try {
        const existing = window.history.state as NavHistoryState | null;
        if (!existing?.appGuard) {
          window.history.replaceState(ROOT_HISTORY_STATE, '');
          window.history.pushState(makePageHistoryState('dashboard', null, 0), '');
          depthRef.current = 0;
        } else if (existing.role === 'root') {
          window.history.pushState(makePageHistoryState('dashboard', null, 0), '');
          depthRef.current = 0;
        } else if (existing.tab) {
          const restoredDepth = typeof existing.depth === 'number' ? existing.depth : 0;
          depthRef.current = restoredDepth;
          setSelectedWorkshopId(existing.workshopId ?? null);
          setActiveTabState(existing.tab);
        }
      } catch {
        // ignore restricted history contexts
      }
    }

    const triggerExitGuard = () => {
      const now = Date.now();
      const cur = latestRef.current;
      if (lastBackPressRef.current > 0 && now - lastBackPressRef.current < EXIT_WINDOW_MS) {
        resetExitArm();
        allowExitRef.current = true;
        if (allowExitResetRef.current) clearTimeout(allowExitResetRef.current);
        allowExitResetRef.current = setTimeout(() => {
          allowExitRef.current = false;
        }, 600);
        const capApp = (window as { Capacitor?: { Plugins?: { App?: { exitApp?: () => void } } } }).Capacitor?.Plugins?.App;
        if (typeof capApp?.exitApp === 'function') {
          capApp.exitApp();
          return;
        }
        try {
          window.history.back();
        } catch {
          // ignore
        }
        try {
          window.close();
        } catch {
          // browsers only allow closing script-opened or standalone windows
        }
        return;
      }

      lastBackPressRef.current = now;
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      exitTimerRef.current = setTimeout(() => {
        lastBackPressRef.current = 0;
        exitTimerRef.current = null;
      }, EXIT_WINDOW_MS);
      showToast(cur.t.toasts.pressBackAgainToExit, EXIT_WINDOW_MS);
      try {
        window.history.pushState(
          makePageHistoryState(cur.activeTab, cur.selectedWorkshopId, depthRef.current),
          ''
        );
      } catch {
        // ignore
      }
    };

    const handlePopState = (event: PopStateEvent) => {
      if (allowExitRef.current) {
        return;
      }
      const cur = latestRef.current;

      // 1. Close topmost open modal/drawer first without leaving the current page
      if (cur.confirmRequest || cur.pinRequest || cur.aiOpen || cur.mobileMenuOpen) {
        resetExitArm();
        if (cur.confirmRequest) setConfirmRequest(null);
        else if (cur.pinRequest) setPinRequest(null);
        else if (cur.aiOpen) setAiOpen(false);
        else if (cur.mobileMenuOpen) setMobileMenuOpen(false);
        try {
          window.history.pushState(
            makePageHistoryState(cur.activeTab, cur.selectedWorkshopId, depthRef.current),
            ''
          );
        } catch {
          // ignore
        }
        return;
      }

      // 2. Keep locked app behind PIN screen and apply double-back exit
      if (cur.isLocked) {
        triggerExitGuard();
        return;
      }

      const nextState = event.state as NavHistoryState | null;

      // 3. Navigate back/forward between in-app pages when state points to a page
      if (nextState?.appGuard && nextState.role === 'page' && nextState.tab) {
        const isSameRoot =
          nextState.tab === 'dashboard' && cur.activeTab === 'dashboard' && (nextState.depth ?? 0) === 0;
        if (!isSameRoot) {
          resetExitArm();
          depthRef.current = typeof nextState.depth === 'number' ? nextState.depth : 0;
          setSelectedWorkshopId(nextState.workshopId ?? null);
          setActiveTabState(nextState.tab);
          return;
        }
      }

      // 4. If user is not on home yet (e.g. direct/unknown state), go back to dashboard first
      if (cur.activeTab !== 'dashboard') {
        resetExitArm();
        depthRef.current = 0;
        setSelectedWorkshopId(null);
        setActiveTabState('dashboard');
        try {
          window.history.pushState(makePageHistoryState('dashboard', null, 0), '');
        } catch {
          // ignore
        }
        return;
      }

      // 5. At home page ('dashboard'): double-back within 2 seconds to exit
      triggerExitGuard();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      if (allowExitResetRef.current) clearTimeout(allowExitResetRef.current);
    };
  }, [resetExitArm, showToast]);

  // Computed real-time alerts
  const alerts = useMemo<ComputedAlert[]>(() => {
    const ap = data.alertPrefs;
    if (ap && ap.inApp === false) return [];
    const out: ComputedAlert[] = [];
    const today = todayISO();
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrow = tomorrowDate.toISOString().slice(0, 10);

    data.workshops
      .filter((w) => !w.archived && w.status !== 'cancelled')
      .forEach((ws) => {
        const prog = getWorkshopProgress(ws.checklist).overall;
        if ((!ap || ap.notifyTomorrow) && ws.startDate === tomorrow && ws.status === 'new') {
          out.push({
            id: `al-tmr-${ws.id}`,
            level: 'info',
            category: t.alerts.catWorkshops,
            message: `${ws.title} — ${t.alerts.startsTomorrow}`,
            targetTab: 'workshop_detail',
            workshopId: ws.id,
          });
        }
        if (prog >= 100 && ws.status !== 'settled') {
          out.push({
            id: `al-100-${ws.id}`,
            level: 'success',
            category: t.alerts.catProgress,
            message: `${ws.title} — ${t.alerts.finished}`,
            targetTab: 'workshop_detail',
            workshopId: ws.id,
          });
        } else if ((!ap || ap.notifyUnpaid) && prog >= 50 && prog < 100 && ws.paidAmount < ws.agreedPrice * 0.5) {
          out.push({
            id: `al-50-${ws.id}`,
            level: 'warning',
            category: t.alerts.catPayment,
            message: `${ws.title} (${prog}%) — ${t.alerts.halfWay}`,
            targetTab: 'workshop_detail',
            workshopId: ws.id,
          });
        }
        const rem = ws.agreedPrice - ws.paidAmount;
        if ((!ap || ap.notifyUnpaid) && (ws.status === 'completed' || ws.status === 'in_progress') && rem > 0) {
          const daysPastEnd = daysBetween(ws.endDate, today);
          if (daysPastEnd >= 7) {
            out.push({
              id: `al-unpaid7-${ws.id}`,
              level: 'danger',
              category: t.alerts.catOverdue,
              message: `${ws.clientName} — ${t.alerts.unpaid7d} (${ws.title})`,
              targetTab: 'workshop_detail',
              workshopId: ws.id,
            });
          } else if (daysPastEnd >= 3) {
            out.push({
              id: `al-unpaid3-${ws.id}`,
              level: 'warning',
              category: t.alerts.catOverdue,
              message: `${ws.clientName} — ${t.alerts.unpaid3d} (${ws.title})`,
              targetTab: 'workshop_detail',
              workshopId: ws.id,
            });
          }
        }
      });

    // Low stock
    if (!ap || ap.notifyLowStock) {
      data.stockItems.forEach((s) => {
        if (s.quantity <= 0) {
          out.push({
            id: `al-stk0-${s.id}`,
            level: 'danger',
            category: t.alerts.catStock,
            message: `${s.name} — ${t.alerts.outOfStock}`,
            targetTab: 'inventory',
          });
        } else if (s.quantity <= s.minThreshold) {
          out.push({
            id: `al-stkl-${s.id}`,
            level: 'warning',
            category: t.alerts.catStock,
            message: `${s.name} — ${t.alerts.lowStock} (${s.quantity})`,
            targetTab: 'inventory',
          });
        }
      });
    }

    // Worker payables
    if (!ap || ap.notifyWorkerPay) {
      data.workers
        .filter((w) => !w.archived)
        .forEach((w) => {
          const st = getWorkerStats(w, data.timeEntries, data.advances, nowMs);
          if (st.remaining > 100) {
            out.push({
              id: `al-wrk-${w.id}`,
              level: 'info',
              category: t.alerts.catWorkers,
              message: `${w.name} — ${t.alerts.workerNeedsPay}`,
              targetTab: 'workers',
            });
          }
        });
    }

    // Calendar conflicts
    const conflicts = findCalendarConflicts(data.workshops);
    conflicts.slice(0, 2).forEach((c) => {
      out.push({
        id: `al-cf-${c.date}`,
        level: 'danger',
        category: t.alerts.catCalendar,
        message: `${t.alerts.conflict} (${c.date}): ${c.workshops.map((w) => w.title).join(' / ')}`,
        targetTab: 'calendar',
      });
    });

    // 1-year client follow-up
    if (!ap || ap.notifyOneYearClient) {
      data.clients.forEach((cl) => {
        const wsList = data.workshops.filter((w) => w.clientId === cl.id);
        if (!wsList.length) return;
        const latest = wsList.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        if (daysBetween(latest.createdAt, today) >= 365) {
          out.push({
            id: `al-1y-${cl.id}`,
            level: 'info',
            category: t.alerts.catClients,
            message: `${cl.name} — ${t.alerts.oneYear}`,
            targetTab: 'clients',
          });
        }
      });
    }

    return out;
  }, [data, nowMs, t]);

  // CRUD methods
  const upsertWorkshop = useCallback(
    (ws: Workshop) => {
      setData((prev) => {
        const exists = prev.workshops.some((x) => x.id === ws.id);
        const nextList = exists
          ? prev.workshops.map((x) => (x.id === ws.id ? { ...ws, updatedAt: new Date().toISOString() } : x))
          : [{ ...ws, updatedAt: new Date().toISOString() }, ...prev.workshops];
        return {
          ...prev,
          workshops: nextList,
          logs: [
            {
              id: uid('log'),
              action: exists ? 'update' : 'create',
              entity: t.workshop,
              summary: `${exists ? t.edit : t.add} ${t.workshop}: ${ws.title}`,
              timestamp: new Date().toISOString(),
            },
            ...prev.logs.slice(0, 299),
          ],
        };
      });
    },
    [t]
  );

  const archiveWorkshop = useCallback((id: string, archived: boolean) => {
    setData((prev) => {
      const target = prev.workshops.find((w) => w.id === id);
      return {
        ...prev,
        workshops: prev.workshops.map((w) => (w.id === id ? { ...w, archived } : w)),
        logs: [
          {
            id: uid('log'),
            action: archived ? 'archive' : 'restore',
            entity: t.workshop,
            summary: `${archived ? t.archive : t.restore} ${t.workshop}: ${target?.title || id}`,
            timestamp: new Date().toISOString(),
          },
          ...prev.logs.slice(0, 299),
        ],
      };
    });
  }, [t]);

  const deleteWorkshop = useCallback(
    (id: string) => {
      archiveWorkshop(id, true);
      showToast(t.workshops.archivedToast);
      if (selectedWorkshopId === id) {
        resetExitArm();
        setSelectedWorkshopId(null);
        setActiveTabState('workshops');
        try {
          window.history.replaceState(makePageHistoryState('workshops', null, depthRef.current), '');
        } catch {
          // ignore
        }
      }
    },
    [archiveWorkshop, resetExitArm, selectedWorkshopId, showToast, t.workshops.archivedToast]
  );

  const settleWorkshop = useCallback((id: string) => {
    setData((prev) => {
      const ws = prev.workshops.find((w) => w.id === id);
      return {
        ...prev,
        workshops: prev.workshops.map((w) =>
          w.id === id ? { ...w, status: 'settled', settledAt: new Date().toISOString() } : w
        ),
        logs: [
          {
            id: uid('log'),
            action: 'settle',
            entity: t.workshops.tabSettlement,
            summary: `${t.workshops.settledBtn}: ${ws?.title || id}`,
            timestamp: new Date().toISOString(),
          },
          ...prev.logs.slice(0, 299),
        ],
      };
    });
    showToast(t.workshops.settledToast);
  }, [showToast, t]);

  const addExpense = useCallback((exp: Expense) => {
    setData((prev) => ({
      ...prev,
      expenses: [exp, ...prev.expenses],
      logs: [
        {
          id: uid('log'),
          action: 'create',
          entity: t.expenses,
          summary: `${t.add} ${tLabel(exp.category, t)} (${exp.amount} DH)`,
          timestamp: new Date().toISOString(),
        },
        ...prev.logs.slice(0, 299),
      ],
    }));
  }, [t]);

  const updateExpense = useCallback((exp: Expense) => {
    setData((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === exp.id ? exp : e)),
      logs: [
        {
          id: uid('log'),
          action: 'update',
          entity: t.expenses,
          summary: `${t.edit} ${tLabel(exp.category, t)} (${exp.amount} DH)`,
          timestamp: new Date().toISOString(),
        },
        ...prev.logs.slice(0, 299),
      ],
    }));
  }, [t]);

  const deleteExpense = useCallback((id: string) => {
    setData((prev) => {
      const target = prev.expenses.find((e) => e.id === id);
      return {
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== id),
        logs: [
          {
            id: uid('log'),
            action: 'delete',
            entity: t.expenses,
            summary: `${t.delete} ${tLabel(target?.category || '', t)} (${target?.amount || 0} DH)`,
            timestamp: new Date().toISOString(),
          },
          ...prev.logs.slice(0, 299),
        ],
      };
    });
  }, [t]);

  const upsertWorker = useCallback((w: Worker) => {
    setData((prev) => {
      const exists = prev.workers.some((x) => x.id === w.id);
      return {
        ...prev,
        workers: exists ? prev.workers.map((x) => (x.id === w.id ? w : x)) : [w, ...prev.workers],
        logs: [
          {
            id: uid('log'),
            action: exists ? 'update' : 'create',
            entity: t.worker,
            summary: `${exists ? t.edit : t.add} ${t.worker}: ${w.name}`,
            timestamp: new Date().toISOString(),
          },
          ...prev.logs.slice(0, 299),
        ],
      };
    });
  }, [t]);

  const deleteWorker = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      workers: prev.workers.map((w) => (w.id === id ? { ...w, archived: true } : w)),
      logs: [
        {
          id: uid('log'),
          action: 'archive',
          entity: t.worker,
          summary: `${t.archive} ${t.worker} (${id})`,
          timestamp: new Date().toISOString(),
        },
        ...prev.logs.slice(0, 299),
      ],
    }));
  }, [t]);

  const addAdvance = useCallback((a: Advance) => {
    setData((prev) => ({
      ...prev,
      advances: [a, ...prev.advances],
      logs: [
        {
          id: uid('log'),
          action: 'create',
          entity: t.workshops.advanceCol,
          summary: `${t.workshops.advanceCol}: ${a.amount} DH — ${a.personName}`,
          timestamp: new Date().toISOString(),
        },
        ...prev.logs.slice(0, 299),
      ],
    }));
  }, [t]);

  const deleteAdvance = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      advances: prev.advances.filter((a) => a.id !== id),
      logs: [
        {
          id: uid('log'),
          action: 'delete',
          entity: t.workshops.advanceCol,
          summary: `${t.delete} ${t.workshops.advanceCol} (${id})`,
          timestamp: new Date().toISOString(),
        },
        ...prev.logs.slice(0, 299),
      ],
    }));
  }, [t]);

  const startTimer = useCallback(
    (workshopId: string, personType: 'worker' | 'partner', personId: string, personName: string, note?: string) => {
      setData((prev) => {
        const worker = prev.workers.find((w) => w.id === personId);
        const rateSnapshot = worker
          ? worker.payMode === 'hour'
            ? worker.hourlyRate
            : worker.dailyRate
          : prev.settings.defaultDailyRate;
        const entry: TimeEntry = {
          id: uid('te'),
          workshopId,
          personType,
          personId,
          personName,
          startTime: new Date().toISOString(),
          accumulatedMs: 0,
          status: 'running',
          rateSnapshot,
          payModeSnapshot: worker?.payMode || 'day',
          note,
        };
        return {
          ...prev,
          timeEntries: [entry, ...prev.timeEntries],
          logs: [
            {
              id: uid('log'),
              action: 'create',
              entity: t.nav.timers,
              summary: `${t.toasts.timerStarted} ${personName}`,
              timestamp: new Date().toISOString(),
            },
            ...prev.logs.slice(0, 299),
          ],
        };
      });
      showToast(`${t.toasts.timerStarted} ${personName}`);
    },
    [showToast, t]
  );

  const togglePauseTimer = useCallback((entryId: string) => {
    setData((prev) => ({
      ...prev,
      timeEntries: prev.timeEntries.map((te) => {
        if (te.id !== entryId) return te;
        const now = Date.now();
        if (te.status === 'running') {
          return {
            ...te,
            status: 'paused',
            accumulatedMs: getEntryDurationMs(te, now),
            pausedAt: new Date(now).toISOString(),
          };
        }
        if (te.status === 'paused') {
          return {
            ...te,
            status: 'running',
            startTime: new Date(now).toISOString(),
            pausedAt: undefined,
          };
        }
        return te;
      }),
    }));
  }, []);

  const stopTimer = useCallback(
    (entryId: string) => {
      const now = Date.now();
      setData((prev) => {
        const target = prev.timeEntries.find((t) => t.id === entryId);
        return {
          ...prev,
          timeEntries: prev.timeEntries.map((te) => {
            if (te.id !== entryId) return te;
            return {
              ...te,
              status: 'stopped',
              accumulatedMs: getEntryDurationMs(te, now),
              endTime: new Date(now).toISOString(),
              pausedAt: undefined,
            };
          }),
          logs: [
            {
              id: uid('log'),
              action: 'update',
              entity: t.nav.timers,
              summary: `${t.toasts.timerStopped} — ${target?.personName || ''}`,
              timestamp: new Date().toISOString(),
            },
            ...prev.logs.slice(0, 299),
          ],
        };
      });
      showToast(t.toasts.timerStopped);
    },
    [showToast, t]
  );

  const upsertStockItem = useCallback((item: StockItem) => {
    setData((prev) => {
      const exists = prev.stockItems.some((s) => s.id === item.id);
      return {
        ...prev,
        stockItems: exists
          ? prev.stockItems.map((s) => (s.id === item.id ? item : s))
          : [item, ...prev.stockItems],
        logs: [
          {
            id: uid('log'),
            action: exists ? 'update' : 'create',
            entity: t.nav.inventory,
            summary: `${exists ? t.edit : t.add}: ${item.name}`,
            timestamp: new Date().toISOString(),
          },
          ...prev.logs.slice(0, 299),
        ],
      };
    });
  }, [t]);

  const recordStockPurchase = useCallback((p: Omit<StockPurchase, 'id' | 'createdAt'>) => {
    const newPur: StockPurchase = { ...p, id: uid('pur'), createdAt: new Date().toISOString() };
    setData((prev) => ({
      ...prev,
      stockPurchases: [newPur, ...prev.stockPurchases],
      stockItems: prev.stockItems.map((s) =>
        s.id === p.stockItemId
          ? {
              ...s,
              quantity: Math.round((s.quantity + p.quantity) * 100) / 100,
              unitPrice: p.unitPrice,
              lastSupplierId: p.droguerieId,
            }
          : s
      ),
      logs: [
        {
          id: uid('log'),
          action: 'create',
          entity: t.nav.inventory,
          summary: `${p.quantity} × ${p.stockItemName} — ${p.droguerieName} (${p.totalCost} DH)`,
          timestamp: new Date().toISOString(),
        },
        ...prev.logs.slice(0, 299),
      ],
    }));
    showToast(t.inventory.stockAddedToast);
  }, [showToast, t]);

  const distributeMaterialToWorkshop = useCallback(
    (usage: Omit<WorkshopMaterialUsage, 'id' | 'linkedExpenseId'>) => {
      const expenseId = uid('exp');
      const cost = Math.round(usage.deliveredQty * usage.unitPrice);
      const record: WorkshopMaterialUsage = { ...usage, id: uid('mu'), linkedExpenseId: expenseId };
      setData((prev) => {
        const netDeduct = Math.max(0, usage.deliveredQty - usage.returnedQty);
        return {
          ...prev,
          materialUsages: [record, ...prev.materialUsages],
          stockItems: prev.stockItems.map((s) =>
            s.id === usage.stockItemId
              ? { ...s, quantity: Math.max(0, Math.round((s.quantity - netDeduct) * 100) / 100) }
              : s
          ),
          expenses: [
            {
              id: expenseId,
              workshopId: usage.workshopId,
              category: 'سلعة',
              amount: cost,
              date: usage.date,
              paidBy: t.nav.inventory,
              source: 'workshop_box',
              note: `${usage.deliveredQty} × ${usage.stockItemName}`,
              createdAt: new Date().toISOString(),
            },
            ...prev.expenses,
          ],
          logs: [
            {
              id: uid('log'),
              action: 'create',
              entity: t.workshops.tabMaterials,
              summary: `${usage.deliveredQty} × ${usage.stockItemName} (${cost} DH)`,
              timestamp: new Date().toISOString(),
            },
            ...prev.logs.slice(0, 299),
          ],
        };
      });
      showToast(t.inventory.stockDeductedToast);
    },
    [showToast, t]
  );

  const upsertDroguerie = useCallback((d: Droguerie) => {
    setData((prev) => {
      const exists = prev.drogueries.some((x) => x.id === d.id);
      return {
        ...prev,
        drogueries: exists ? prev.drogueries.map((x) => (x.id === d.id ? d : x)) : [d, ...prev.drogueries],
      };
    });
  }, []);

  const recordDrogueriePayment = useCallback((p: Omit<DrogueriePayment, 'id' | 'createdAt'>) => {
    const rec: DrogueriePayment = { ...p, id: uid('dpay'), createdAt: new Date().toISOString() };
    setData((prev) => {
      const d = prev.drogueries.find((x) => x.id === p.droguerieId);
      return {
        ...prev,
        drogueriePayments: [rec, ...prev.drogueriePayments],
        logs: [
          {
            id: uid('log'),
            action: 'create',
            entity: t.nav.drogueries,
            summary: `${p.amount} DH — ${d?.name || t.inventory.unknownSupplier}`,
            timestamp: new Date().toISOString(),
          },
          ...prev.logs.slice(0, 299),
        ],
      };
    });
    showToast(t.inventory.drogueriePaidToast);
  }, [showToast, t]);

  const upsertClient = useCallback((c: Client) => {
    setData((prev) => {
      const exists = prev.clients.some((x) => x.id === c.id);
      return {
        ...prev,
        clients: exists ? prev.clients.map((x) => (x.id === c.id ? c : x)) : [c, ...prev.clients],
      };
    });
  }, []);

  const deleteClient = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      clients: prev.clients.filter((c) => c.id !== id),
    }));
  }, []);

  const saveQuote = useCallback((q: QuoteEstimate) => {
    setData((prev) => ({
      ...prev,
      quotes: [q, ...prev.quotes],
      logs: [
        {
          id: uid('log'),
          action: 'create',
          entity: t.quotes.quoteDoc,
          summary: `${q.title} (${q.totals.grandTotal} DH)`,
          timestamp: new Date().toISOString(),
        },
        ...prev.logs.slice(0, 299),
      ],
    }));
    showToast(t.toasts.quoteSaved);
  }, [showToast, t]);

  const saveInvoice = useCallback((inv: InvoiceDoc) => {
    setData((prev) => ({
      ...prev,
      invoices: [inv, ...prev.invoices],
      logs: [
        {
          id: uid('log'),
          action: 'create',
          entity: inv.type === 'quote' ? t.quotes.quoteDoc : t.quotes.invoiceDoc,
          summary: `${inv.number} — ${inv.clientName}`,
          timestamp: new Date().toISOString(),
        },
        ...prev.logs.slice(0, 299),
      ],
    }));
    showToast(t.toasts.invoiceSaved);
  }, [showToast, t]);

  const addPhoto = useCallback((p: Omit<PhotoItem, 'id'>) => {
    setData((prev) => ({
      ...prev,
      photos: [{ ...p, id: uid('ph') }, ...prev.photos],
    }));
    showToast(t.toasts.photoAdded);
  }, [showToast, t.toasts.photoAdded]);

  const togglePhotoPrivacy = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      photos: prev.photos.map((p) => (p.id === id ? { ...p, isPrivate: !p.isPrivate } : p)),
    }));
  }, []);

  const deletePhoto = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      photos: prev.photos.filter((p) => p.id !== id),
    }));
  }, []);

  const exportBackupJson = useCallback(
    (protectWithPin = false) => {
      const payload = {
        app: `${t.appName} - ${data.settings.companyName}`,
        exportedAt: new Date().toISOString(),
        pinProtected: protectWithPin,
        pinHash: protectWithPin ? btoa(data.settings.pinCode) : undefined,
        data,
      };
      const nowStr = new Date().toISOString().slice(0, 10);
      setData((prev) => ({
        ...prev,
        settings: { ...prev.settings, lastBackupAt: nowStr },
        logs: [
          {
            id: uid('log'),
            action: 'backup',
            entity: t.settings.backupSection,
            summary: t.settings.backupDownloaded,
            timestamp: new Date().toISOString(),
          },
          ...prev.logs.slice(0, 299),
        ],
      }));
      return JSON.stringify(payload, null, 2);
    },
    [data, t]
  );

  const importBackupJson = useCallback(
    (raw: string): { ok: boolean; error?: string } => {
      try {
        const parsed = JSON.parse(raw);
        const incoming: Partial<AppData> = parsed.data ? parsed.data : parsed;
        if (!incoming || !Array.isArray(incoming.workshops)) {
          return { ok: false, error: t.settings.restoreError };
        }
        // Save automatic safety snapshot before overwrite
        localStorage.setItem(PRE_RESTORE_KEY, JSON.stringify(data));
        const safeArr = <T,>(v: unknown, fallback: T[]): T[] => (Array.isArray(v) ? (v as T[]) : fallback);
        const normalized: AppData = {
          ...INITIAL_SEED_DATA,
          ...incoming,
          workshops: safeArr(incoming.workshops, INITIAL_SEED_DATA.workshops),
          expenses: safeArr(incoming.expenses, INITIAL_SEED_DATA.expenses),
          workers: safeArr(incoming.workers, INITIAL_SEED_DATA.workers),
          timeEntries: safeArr(incoming.timeEntries, INITIAL_SEED_DATA.timeEntries),
          advances: safeArr(incoming.advances, INITIAL_SEED_DATA.advances),
          stockItems: safeArr(incoming.stockItems, INITIAL_SEED_DATA.stockItems),
          stockPurchases: safeArr(incoming.stockPurchases, INITIAL_SEED_DATA.stockPurchases),
          materialUsages: safeArr(incoming.materialUsages, INITIAL_SEED_DATA.materialUsages),
          drogueries: safeArr(incoming.drogueries, INITIAL_SEED_DATA.drogueries),
          drogueriePayments: safeArr(incoming.drogueriePayments, INITIAL_SEED_DATA.drogueriePayments),
          clients: safeArr(incoming.clients, INITIAL_SEED_DATA.clients),
          quotes: safeArr(incoming.quotes, INITIAL_SEED_DATA.quotes),
          invoices: safeArr(incoming.invoices, INITIAL_SEED_DATA.invoices),
          photos: safeArr(incoming.photos, INITIAL_SEED_DATA.photos),
          logs: safeArr(incoming.logs, INITIAL_SEED_DATA.logs),
          reminders: safeArr(incoming.reminders, INITIAL_SEED_DATA.reminders),
          settings: { ...INITIAL_SEED_DATA.settings, ...(incoming.settings || {}) },
          rates: { ...INITIAL_SEED_DATA.rates, ...(incoming.rates || {}) },
          alertPrefs: { ...INITIAL_SEED_DATA.alertPrefs, ...(incoming.alertPrefs || {}) },
        };
        setData(normalized);
        logAction('backup', t.settings.backupSection, t.settings.restoreSuccess);
        showToast(t.settings.restoreSuccess);
        return { ok: true };
      } catch {
        return { ok: false, error: t.settings.restoreError };
      }
    },
    [data, logAction, showToast, t]
  );

  const executeAIAction = useCallback(
    (action: AIProposedAction): string => {
      const p = action.payload;
      const curSym = prefs.currency === 'EUR' ? '€' : prefs.currency === 'USD' ? '$' : 'DH';
      const fallbackWsId = String(p.workshopId || data.workshops.find((w) => !w.archived)?.id || '');
      if (action.type === 'add_expense') {
        addExpense({
          id: uid('exp'),
          workshopId: fallbackWsId,
          category: String(p.category || 'أخرى'),
          amount: Number(p.amount) || 0,
          date: String(p.date || todayISO()),
          paidBy: data.settings.ownerName,
          source: 'workshop_box',
          note: String(p.note || t.aiAssistant),
          createdAt: new Date().toISOString(),
        });
        return `${t.ai.actionDone} (${p.amount || 0} ${curSym})`;
      }
      if (action.type === 'add_advance') {
        const worker = data.workers.find((w) => w.id === p.personId || w.name === p.personName);
        addAdvance({
          id: uid('adv'),
          workshopId: fallbackWsId,
          personType: p.personType === 'partner' ? 'partner' : 'worker',
          personId: worker?.id || String(p.personId || uid('p')),
          personName: worker?.name || String(p.personName || t.worker),
          amount: Number(p.amount) || 0,
          date: todayISO(),
          note: String(p.note || t.aiAssistant),
          createdAt: new Date().toISOString(),
        });
        return `${t.workshops.advanceCol}: ${p.amount || 0} ${curSym} — ${worker?.name || p.personName || t.worker}.`;
      }
      if (action.type === 'start_timer') {
        const worker = data.workers.find((w) => w.id === p.personId || w.name === p.personName);
        startTimer(
          fallbackWsId,
          'worker',
          worker?.id || String(p.personId || 'wrk-1'),
          worker?.name || String(p.personName || t.worker),
          String(p.note || '')
        );
        return `${t.toasts.timerStarted} ${worker?.name || p.personName || t.worker}.`;
      }
      if (action.type === 'stop_timer') {
        const running = data.timeEntries.find(
          (te) => te.status !== 'stopped' && (te.personId === p.personId || te.personName === p.personName)
        ) || data.timeEntries.find((te) => te.status === 'running');
        if (running) {
          stopTimer(running.id);
          return `${t.toasts.timerStopped} (${running.personName}).`;
        }
        return t.toasts.noRunningTimer;
      }
      if (action.type === 'buy_stock') {
        const item = data.stockItems.find((s) => s.id === p.stockItemId || s.name.includes(String(p.stockItemName || '')));
        if (item) {
          const qty = Number(p.quantity) || 1;
          const total = Number(p.amount) || qty * item.unitPrice;
          recordStockPurchase({
            stockItemId: item.id,
            stockItemName: item.name,
            droguerieId: data.drogueries[0]?.id || 'drg-1',
            droguerieName: data.drogueries[0]?.name || t.inventory.unknownSupplier,
            quantity: qty,
            unitPrice: Math.round(total / qty),
            totalCost: total,
            date: todayISO(),
            paidNow: true,
            note: String(p.note || t.aiAssistant),
          });
          return `${t.inventory.stockAddedToast} (${qty} × ${item.name}).`;
        }
        return t.toasts.specifyStock;
      }
      if (action.type === 'add_workshop') {
        const title = String(p.workshopTitle || `${t.workshop} ${p.clientName || t.quotes.newClientDefault}`);
        upsertWorkshop({
          id: uid('ws'),
          title,
          clientId: uid('cli'),
          clientName: String(p.clientName || t.quotes.newClientDefault),
          clientPhone: String(p.clientPhone || ''),
          clientAddress: data.settings.city,
          serviceType: 'صباغة سامبل',
          serviceDescription: String(p.note || ''),
          workshopType: 'labor_materials',
          agreedPrice: Number(p.amount) || 0,
          paidAmount: 0,
          expectedProfitMargin: data.rates.defaultProfitPercent,
          startDate: todayISO(),
          endDate: todayISO(),
          status: 'new',
          partnersLocked: false,
          partners: [],
          conditions: {
            surfaceState: 'new',
            hasHumidity: false,
            hasHoles: false,
            hasCracks: false,
            hasOldPaint: false,
            workTier: 'simple',
            rooms: [t.roomKind.salon],
          },
          checklist: [],
          assignedWorkerIds: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        return `${t.ai.actionDone} ("${title}")`;
      }
      if (action.type === 'add_workshop_note') {
        const targetWs = data.workshops.find((w) => w.id === fallbackWsId);
        const noteText = String(p.note || '').trim();
        if (targetWs && noteText) {
          const noteDate = String(p.date || todayISO());
          const newNote = {
            id: uid('dn'),
            date: noteDate,
            text: noteText,
            createdAt: new Date().toISOString(),
            author: data.settings.ownerName,
          };
          upsertWorkshop({
            ...targetWs,
            dailyNotes: [newNote, ...(targetWs.dailyNotes || [])],
            updatedAt: new Date().toISOString(),
          });
          return `تسجلات الملاحظة فـ "${targetWs.title}": ${noteText}`;
        }
        return t.toasts.done;
      }
      if (action.type === 'add_reminder') {
        setData((prev) => ({
          ...prev,
          reminders: [
            { id: uid('rem'), text: String(p.note || action.label), date: String(p.date || todayISO()), done: false },
            ...prev.reminders,
          ],
        }));
        return t.toasts.reminderSaved;
      }
      return t.toasts.done;
    },
    [addAdvance, addExpense, data, prefs.currency, recordStockPurchase, startTimer, stopTimer, t, upsertWorkshop]
  );

  const value: AppContextValue = {
    data,
    setData,
    lang: prefs.lang,
    setLang: (lang) => setPrefs((p) => ({ ...p, lang })),
    t,
    dir,
    theme: prefs.theme,
    setTheme: (theme) => setPrefs((p) => ({ ...p, theme })),
    currency: prefs.currency,
    setCurrency: (currency) => setPrefs((p) => ({ ...p, currency })),
    hideNumbers: prefs.hideNumbers,
    requestToggleHideNumbers,
    userRole: prefs.userRole || 'owner',
    requestSwitchRole: (next: UserRole) => {
      if (next === 'owner' && prefs.userRole === 'worker' && data.settings.pinEnabled) {
        requestPin('الرمز السري — وضع المالك', () => {
          setPrefs((prev) => ({ ...prev, userRole: 'owner' }));
        });
        return;
      }
      if (next === 'worker') {
        setAiOpen(false);
      }
      setPrefs((prev) => ({ ...prev, userRole: next }));
    },
    isLocked,
    unlockApp: () => setIsLocked(false),
    lockApp: () => setIsLocked(true),
    activeTab,
    setActiveTab,
    goBack,
    selectedWorkshopId,
    openWorkshop,
    mobileMenuOpen,
    setMobileMenuOpen,
    aiOpen,
    setAiOpen,
    pinRequest,
    closePinRequest: () => setPinRequest(null),
    requestPin,
    verifyPinAndRun,
    confirmRequest,
    closeConfirm: () => setConfirmRequest(null),
    requestConfirm,
    toast,
    showToast,
    logAction,
    alerts,
    nowMs,
    centralSnapshot,
    upsertWorkshop,
    archiveWorkshop,
    deleteWorkshop,
    settleWorkshop,
    addExpense,
    updateExpense,
    deleteExpense,
    upsertWorker,
    deleteWorker,
    addAdvance,
    deleteAdvance,
    startTimer,
    togglePauseTimer,
    stopTimer,
    upsertStockItem,
    recordStockPurchase,
    distributeMaterialToWorkshop,
    upsertDroguerie,
    recordDrogueriePayment,
    upsertClient,
    deleteClient,
    saveQuote,
    saveInvoice,
    addPhoto,
    togglePhotoPrivacy,
    deletePhoto,
    exportBackupJson,
    importBackupJson,
    executeAIAction,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
