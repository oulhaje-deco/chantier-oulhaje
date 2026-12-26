import React from 'react';
import { AppProvider, useApp } from './store/useAppStore';
import { TopBar } from './components/TopBar';
import { BottomTabBar, MobileMenuDrawer, SidebarNav } from './components/Navigation';
import { AppLockScreen, PinModal } from './components/PinModal';
import { ConfirmModal } from './components/ConfirmModal';
import { AIAssistantDrawer } from './components/AIAssistantDrawer';
import { DashboardView } from './views/DashboardView';
import { WorkshopsView } from './views/WorkshopsView';
import { WorkshopDetailView } from './views/WorkshopDetailView';
import { ExpensesView, SettlementsView, TimersView, WorkersView } from './views/OperationsView';
import { InvoicesView, QuotesView } from './views/QuotesView';
import { ClientsView } from './views/ClientsView';
import { DrogueriesView, InventoryView } from './views/InventoryView';
import { CalendarView, GalleryView } from './views/CalendarGalleryView';
import { AlertsView, LogsView } from './views/LogsAlertsView';
import { SettingsBackupView } from './views/SettingsBackupView';

const AppShell: React.FC = () => {
  const { activeTab, toast, mobileMenuOpen, setMobileMenuOpen } = useApp();

  const renderView = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardView />;
      case 'workshops':
        return <WorkshopsView />;
      case 'workshop_detail':
        return <WorkshopDetailView />;
      case 'expenses':
        return <ExpensesView />;
      case 'workers':
        return <WorkersView />;
      case 'timers':
        return <TimersView />;
      case 'settlements':
        return <SettlementsView />;
      case 'quotes':
        return <QuotesView />;
      case 'invoices':
        return <InvoicesView />;
      case 'clients':
        return <ClientsView />;
      case 'inventory':
        return <InventoryView />;
      case 'drogueries':
        return <DrogueriesView />;
      case 'calendar':
        return <CalendarView />;
      case 'gallery':
        return <GalleryView />;
      case 'logs':
        return <LogsView />;
      case 'alerts':
        return <AlertsView />;
      case 'settings':
        return <SettingsBackupView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />

      <div className="flex flex-1 min-h-0">
        <SidebarNav />
        <main className="flex-1 min-w-0 p-4 sm:p-6 pb-24 lg:pb-8 max-w-7xl mx-auto w-full">
          {renderView()}
        </main>
      </div>

      <BottomTabBar onOpenMore={() => setMobileMenuOpen(true)} />
      <MobileMenuDrawer open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />
      <AIAssistantDrawer />
      <PinModal />
      <ConfirmModal />
      <AppLockScreen />

      {toast && (
        <div className="no-print fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[13px] font-medium shadow-xl whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
