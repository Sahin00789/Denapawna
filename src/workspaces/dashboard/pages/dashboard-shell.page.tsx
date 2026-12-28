import DesktopSidenav from './desktop-sidenav';
import LedgerPage from './ledger.page';
import StockPage from './stock.page';
import ServicesPage from './services.page';
import AnalyticsPage from './analytics.page';
import BusinessProfilePage from './business-profile.page';
import UserProfilePage from './user-profile.page';
import ObserversPage from './observers.page';
import MonitoredKhatasPage from './monitored-khatas.page';
import CustomersPage from './customers.page';
import SuppliersPage from './suppliers.page';

export default function DashboardShellPage() {
  return (
    <>
      {/* ================= APP SHELL ================= */}
      <div id="app-shell" className="flex min-h-screen bg-slate-100 dark:bg-slate-950">
        <DesktopSidenav />
        <div className="flex-1 min-w-0 flex flex-col">

        {/* STICKY TOP HEADER */}
        <header id="main-header" className="sticky top-0 z-30 min-h-[48px] sm:h-[57px] py-1 sm:py-0 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-2 sm:px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button type="button" data-onclick="openDrawer()" aria-label="Open menu" className="lg:hidden w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center shrink-0 transition">
              <svg className="w-5 h-5 text-slate-700 dark:text-slate-200" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <div className="min-w-0">
              <h1 id="header-title" className="text-sm sm:text-base font-extrabold tracking-tight break-words leading-tight">Denapawna</h1>
              <p id="header-subtitle" className="text-[10px] font-medium text-slate-500 dark:text-slate-400 break-words leading-tight">My Khata</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <div id="sync-status-pill" className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-500">
              <span id="sync-status-dot" className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
              <span id="sync-status-text">Local</span>
            </div>
            <button
              id="approvals-btn"
              type="button"
              data-onclick="openModal('approvals-modal')"
              aria-label="Approvals"
              title="Approvals"
              className="relative w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 transition cursor-pointer"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span id="approvals-badge" className="hidden absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-extrabold items-center justify-center shadow-sm ring-2 ring-white dark:ring-slate-900">0</span>
            </button>
          </div>
        </header>

        {/* MAIN CONTENT */}
        <main className="flex-1 w-full pb-[calc(5rem+env(safe-area-inset-bottom))] sm:pb-24">
          <LedgerPage />
          <StockPage />
          <ServicesPage />
          <AnalyticsPage />
          <BusinessProfilePage />
          <UserProfilePage />
          <ObserversPage />
          <MonitoredKhatasPage />
          <CustomersPage />
          <SuppliersPage />
        </main>

        {/* FLOATING ADD BUTTON (LEDGER ONLY) */}
        <button id="fab-add" type="button" data-onclick="openActiveLedgerModal()" aria-label="Add Entry" className="hidden fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 sm:bottom-6 sm:right-6 z-20 px-3.5 sm:px-4 h-11 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-xl items-center gap-1.5 transition cursor-pointer">
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
          <span id="fab-label">Input</span>
        </button>
        </div>
      </div>
    </>
  );
}

