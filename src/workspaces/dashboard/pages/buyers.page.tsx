import SecondaryPageLayout from './secondary-page-layout';

export default function BuyersPage() {
  return (
    <SecondaryPageLayout
      id="view-buyers"
      title="Buyers"
      subtitle="Output (sale) ledger, dues & stats"
      actions={
        <button
          type="button"
          data-onclick="openAddPartyModal('buyers')"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer shrink-0"
        >
          <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
          <span>Add Buyer</span>
        </button>
      }
    >
      {/* SUMMARY STATS */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-extrabold">Buyers Overview</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Tap a user to view their ledger</p>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Buyers</span>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Users</p>
            <p id="buyers-kpi-users" className="text-sm sm:text-base font-extrabold mt-0.5 truncate">0</p>
          </div>
          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Entries</p>
            <p id="buyers-kpi-entries" className="text-sm sm:text-base font-extrabold mt-0.5 truncate">0</p>
          </div>
          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Sales (Out)</p>
            <p id="buyers-kpi-total" className="text-sm sm:text-base font-extrabold mt-0.5 truncate">₹0</p>
          </div>
        </div>
      </div>

      {/* SEARCH */}
      <div className="relative">
        <svg className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
        </svg>
        <input
          id="buyers-search"
          type="text"
          data-oninput="renderParties('buyers')"
          placeholder="Search buyers by name or Gmail..."
          className="w-full pl-10 pr-4 py-2.5 text-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
        />
      </div>

      {/* USER DIRECTORY / USER LEDGER */}
      <div id="buyers-list" className="space-y-2.5"></div>
    </SecondaryPageLayout>
  );
}
