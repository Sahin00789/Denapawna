import SecondaryPageLayout from './secondary-page-layout';

type PartyKind = 'buyers' | 'suppliers';

function PartyView({
  kind,
  title,
  totalLabel,
  accentClass,
}: {
  kind: PartyKind;
  title: string;
  totalLabel: string;
  accentClass: string;
}) {
  const isSupplier = kind === 'suppliers';

  return (
    <SecondaryPageLayout
      id={`view-${kind}`}
      title={title}
      subtitle="User-wise ledger, dues & stats"
      actions={
        <button
          type="button"
          data-onclick={isSupplier ? 'openAddSupplierModal()' : 'openAddBuyerModal()'}
          className={`px-3 py-1.5 rounded-xl text-white text-xs font-bold flex items-center gap-1 shadow-sm shrink-0 transition ${
            isSupplier
              ? 'bg-rose-600 hover:bg-rose-700'
              : 'bg-emerald-600 hover:bg-emerald-700'
          }`}
        >
          <span>{isSupplier ? '+ Supplier' : '+ Buyer'}</span>
        </button>
      }
    >
      {/* SUMMARY STATS */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-extrabold">{title} Overview</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Tap a user to view their ledger</p>
          </div>
          <span className={`text-[10px] font-bold uppercase tracking-wider ${accentClass}`}>{title}</span>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Users</p>
            <p id={`${kind}-kpi-users`} className="text-sm sm:text-base font-extrabold mt-0.5 truncate">0</p>
          </div>
          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Entries</p>
            <p id={`${kind}-kpi-entries`} className="text-sm sm:text-base font-extrabold mt-0.5 truncate">0</p>
          </div>
          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p className={`text-[10px] font-bold uppercase tracking-wider ${accentClass}`}>{totalLabel}</p>
            <p id={`${kind}-kpi-total`} className="text-sm sm:text-base font-extrabold mt-0.5 truncate">₹0</p>
          </div>
        </div>
      </div>

      {/* SEARCH */}
      <div className="relative">
        <svg className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
        </svg>
        <input
          id={`${kind}-search`}
          type="text"
          data-oninput={`renderParties('${kind}')`}
          placeholder={`Search ${title.toLowerCase()} by name or Gmail...`}
          className="w-full pl-10 pr-4 py-2.5 text-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
        />
      </div>

      {/* USER DIRECTORY / USER LEDGER */}
      <div id={`${kind}-list`} className="space-y-2.5"></div>
    </SecondaryPageLayout>
  );
}

export default function PartiesPage() {
  return (
    <>
      <PartyView kind="buyers" title="Buyers" totalLabel="Received" accentClass="text-emerald-600 dark:text-emerald-400" />
      <PartyView kind="suppliers" title="Suppliers" totalLabel="Given" accentClass="text-rose-600 dark:text-rose-400" />
    </>
  );
}
