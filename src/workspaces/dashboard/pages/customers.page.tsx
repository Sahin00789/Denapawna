import SecondaryPageLayout from './secondary-page-layout';

export default function CustomersPage() {
  return (
    <SecondaryPageLayout
      id="view-customers"
      title="Customers"
      subtitle="Sell & dues"
      actions={
        <button
          type="button"
          data-onclick="openAddPartyModal('customers')"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer shrink-0"
        >
          <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
          <span>Add</span>
        </button>
      }
    >
      {/* SUMMARY STATS */}
      <div className="p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5 sm:space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-extrabold">Customers Overview</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Tap for ledger</p>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Customers</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
          <div className="p-2 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Users</p>
            <p id="customers-kpi-users" className="text-xs sm:text-base font-extrabold mt-0.5 break-words">0</p>
          </div>
          <div className="p-2 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Entries</p>
            <p id="customers-kpi-entries" className="text-xs sm:text-base font-extrabold mt-0.5 break-words">0</p>
          </div>
          <div className="p-2 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Sell</p>
            <p id="customers-kpi-total" className="text-xs sm:text-base font-extrabold mt-0.5 break-words">₹0</p>
          </div>
        </div>
      </div>

      {/* SEARCH */}
      <div className="relative">
        <svg className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
        </svg>
        <input
          id="customers-search"
          type="text"
          data-oninput="renderParties('customers')"
          placeholder="Search customers by name or Gmail..."
          className="w-full pl-10 pr-4 py-2.5 text-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
        />
      </div>

      {/* DUE FILTERS */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-200/80 dark:bg-slate-800/80">
        <button
          id="customers-filter-all"
          type="button"
          data-onclick="setCustomerDueFilter('all')"
          title="All customers"
          aria-pressed="true"
          className="py-2 px-1 rounded-xl text-[11px] sm:text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer"
        >
          All
        </button>
        <button
          id="customers-filter-highest"
          type="button"
          data-onclick="setCustomerDueFilter('highest')"
          title="Highest unpaid balance first"
          aria-pressed="false"
          className="py-2 px-1 rounded-xl text-[11px] sm:text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer"
        >
          Highest Due
        </button>
        <button
          id="customers-filter-oldest"
          type="button"
          data-onclick="setCustomerDueFilter('oldest')"
          title="Longest unpaid dues first"
          aria-pressed="false"
          className="py-2 px-1 rounded-xl text-[11px] sm:text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer"
        >
          Aged Dues
        </button>
      </div>
      <p id="customers-due-summary" className="hidden px-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400"></p>

      {/* USER DIRECTORY / USER LEDGER */}
      <div id="customers-list" className="space-y-2.5"></div>
    </SecondaryPageLayout>
  );
}
