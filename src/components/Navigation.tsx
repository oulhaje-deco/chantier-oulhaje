import React from 'react';
import {
  LayoutDashboard,
  Briefcase,
  Receipt,
  HardHat,
  Timer,
  Scale,
  Calculator,
  FileText,
  Users,
  Package,
  Store,
  CalendarDays,
  Images,
  ScrollText,
  Bell,
  Settings,
  X,
  Grid2x2,
} from 'lucide-react';
import { useApp } from '../store/useAppStore';
import { NavTab } from '../types';

interface NavGroup {
  label: string;
  items: Array<{ tab: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }>;
}

export const useNavGroups = (): NavGroup[] => {
  const { t, alerts, data } = useApp();
  const runningTimers = data.timeEntries.filter((te) => te.status === 'running').length;
  const lowStockCount = data.stockItems.filter((s) => s.quantity <= s.minThreshold).length;

  return [
    {
      label: t.nav.groupOverview,
      items: [
        { tab: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
        { tab: 'workshops', label: t.nav.workshops, icon: Briefcase },
        { tab: 'calendar', label: t.nav.calendar, icon: CalendarDays },
      ],
    },
    {
      label: t.nav.groupOps,
      items: [
        { tab: 'expenses', label: t.nav.expenses, icon: Receipt },
        { tab: 'workers', label: t.nav.workers, icon: HardHat },
        { tab: 'timers', label: t.nav.timers, icon: Timer, badge: runningTimers || undefined },
        { tab: 'settlements', label: t.nav.settlements, icon: Scale },
      ],
    },
    {
      label: t.nav.groupCommercial,
      items: [
        { tab: 'quotes', label: t.nav.quotes, icon: Calculator },
        { tab: 'invoices', label: t.nav.invoices, icon: FileText },
        { tab: 'clients', label: t.nav.clients, icon: Users },
        { tab: 'inventory', label: t.nav.inventory, icon: Package, badge: lowStockCount || undefined },
        { tab: 'drogueries', label: t.nav.drogueries, icon: Store },
      ],
    },
    {
      label: t.nav.groupSystem,
      items: [
        { tab: 'gallery', label: t.nav.gallery, icon: Images },
        { tab: 'logs', label: t.nav.logs, icon: ScrollText },
        { tab: 'alerts', label: t.nav.alerts, icon: Bell, badge: alerts.length || undefined },
        { tab: 'settings', label: t.nav.settings, icon: Settings },
      ],
    },
  ];
};

export const SidebarNav: React.FC = () => {
  const { activeTab, setActiveTab, data } = useApp();
  const groups = useNavGroups();

  return (
    <aside className="no-print hidden lg:flex flex-col w-64 shrink-0 border-e border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-y-auto h-[calc(100vh-3.5rem)] sticky top-14">
      <div className="p-4 border-b border-slate-100 dark:border-slate-800">
        <p className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">{data.settings.companyName}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
          {data.settings.ownerName} · {data.settings.city}
        </p>
      </div>
      <nav className="flex-1 p-3 space-y-5">
        {groups.map((g) => (
          <div key={g.label}>
            <p className="px-3 mb-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500">
              {g.label}
            </p>
            <div className="space-y-0.5">
              {g.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  activeTab === item.tab || (item.tab === 'workshops' && activeTab === 'workshop_detail');
                return (
                  <button
                    key={item.tab}
                    type="button"
                    onClick={() => setActiveTab(item.tab)}
                    className={`w-full min-h-[40px] px-3 rounded-lg flex items-center justify-between gap-2 text-sm transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#0F4C5C]/10 dark:bg-cyan-500/15 text-[#0F4C5C] dark:text-cyan-300 font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge ? (
                      <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
};

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const MobileMenuDrawer: React.FC<MobileDrawerProps> = ({ open, onClose }) => {
  const { activeTab, setActiveTab, data } = useApp();
  const groups = useNavGroups();

  if (!open) return null;

  return (
    <div className="no-print fixed inset-0 z-50 lg:hidden flex">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={onClose} />
      <div className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full overflow-y-auto shadow-2xl border-e border-slate-200 dark:border-slate-800 flex flex-col">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-[15px] font-semibold text-slate-900 dark:text-white">{data.settings.companyName}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{data.settings.city}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-3 space-y-5 flex-1">
          {groups.map((g) => (
            <div key={g.label}>
              <p className="px-3 mb-1.5 text-xs font-semibold text-slate-400">{g.label}</p>
              <div className="space-y-0.5">
                {g.items.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    activeTab === item.tab || (item.tab === 'workshops' && activeTab === 'workshop_detail');
                  return (
                    <button
                      key={item.tab}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.tab);
                        onClose();
                      }}
                      className={`w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between text-sm ${
                        isActive
                          ? 'bg-[#0F4C5C]/10 dark:bg-cyan-500/15 text-[#0F4C5C] dark:text-cyan-300 font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </span>
                      {item.badge ? (
                        <span className="text-xs font-medium tabular-nums text-slate-500">{item.badge}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

interface BottomTabBarProps {
  onOpenMore: () => void;
}

export const BottomTabBar: React.FC<BottomTabBarProps> = ({ onOpenMore }) => {
  const { activeTab, setActiveTab, t } = useApp();

  const tabs: Array<{ tab: NavTab | 'more'; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { tab: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { tab: 'workshops', label: t.nav.workshops, icon: Briefcase },
    { tab: 'expenses', label: t.nav.expenses, icon: Receipt },
    { tab: 'quotes', label: t.nav.quotes, icon: Calculator },
    { tab: 'more', label: t.nav.more, icon: Grid2x2 },
  ];

  return (
    <nav className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center">
      {tabs.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.tab !== 'more' &&
          (activeTab === item.tab || (item.tab === 'workshops' && activeTab === 'workshop_detail'));
        return (
          <button
            key={item.tab}
            type="button"
            onClick={() => (item.tab === 'more' ? onOpenMore() : setActiveTab(item.tab))}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
              isActive
                ? 'text-[#0F4C5C] dark:text-cyan-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Icon className="w-5 h-5" />
            <span className="text-[11px] font-medium truncate max-w-full leading-tight">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
