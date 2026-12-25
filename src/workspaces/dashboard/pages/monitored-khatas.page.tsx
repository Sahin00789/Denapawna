import SecondaryPageLayout from './secondary-page-layout';

export default function MonitoredKhatasPage() {
  return (
    <SecondaryPageLayout
      id="view-monitored"
      title="Monitored Khata"
      subtitle="Read-only observer view"
      backView="ledger"
      actions={
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800 shrink-0">
          Read Only
        </span>
      }
    >
      {/* TODAY'S SNAPSHOT */}
      <div className="p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2 sm:space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-extrabold">Today&apos;s Snapshot</p>
            <p id="mon-snapshot-date" className="text-[11px] text-slate-500">Overview</p>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Observer</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
          <div className="p-2 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Purchase</p>
            <p id="mon-kpi-in" className="text-xs sm:text-base font-extrabold mt-0.5 break-words">₹0</p>
          </div>
          <div className="p-2 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Sell</p>
            <p id="mon-kpi-out" className="text-xs sm:text-base font-extrabold mt-0.5 break-words">₹0</p>
          </div>
          <div className="p-2 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Balance</p>
            <p id="mon-kpi-net" className="text-xs sm:text-base font-extrabold mt-0.5 break-words">₹0</p>
          </div>
        </div>
      </div>

      {/* ALL / PURCHASE / SELL TABS */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-200/80 dark:bg-slate-800/80">
        <button id="mon-tab-all-btn" type="button" data-onclick="setMonitoredTab('all')" className="py-2 rounded-xl text-xs font-bold transition flex items-center justify-center cursor-pointer">
          All
        </button>
        <button id="mon-tab-in-btn" type="button" data-onclick="setMonitoredTab('in')" className="py-2 rounded-xl text-xs font-bold transition flex items-center justify-center cursor-pointer">
          Purchase
        </button>
        <button id="mon-tab-out-btn" type="button" data-onclick="setMonitoredTab('out')" className="py-2 rounded-xl text-xs font-bold transition flex items-center justify-center cursor-pointer">
          Sell
        </button>
      </div>

      {/* SEARCH */}
      <div className="relative">
        <svg className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
        </svg>
        <input
          id="monitored-search"
          type="text"
          data-oninput="renderMonitoredKhatas()"
          placeholder="Search party, item, or notes..."
          className="w-full pl-10 pr-4 py-2.5 text-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
        />
      </div>

      {/* TRANSACTIONS LIST */}
      <div id="monitored-list" className="space-y-2.5"></div>
    </SecondaryPageLayout>
  );
}
