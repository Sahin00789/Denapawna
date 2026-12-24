import SecondaryPageLayout from './secondary-page-layout';

export default function ObserversPage() {
  return (
    <SecondaryPageLayout
      id="view-observers"
      title="My Observers"
      subtitle="Added users can view your khata in Monitored Khatas"
      backView="ledger"
      actions={
        <button
          type="button"
          data-onclick="openObserverModal()"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
        >
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          <span>Add</span>
        </button>
      }
    >
      {/* SEARCH */}
      <div className="relative">
        <svg className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
        </svg>
        <input
          id="observers-search"
          type="text"
          data-oninput="renderObservers()"
          placeholder="Search observer by name, phone, or email..."
          className="w-full pl-10 pr-4 py-2.5 text-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
        />
      </div>

      {/* OBSERVERS LIST */}
      <div id="observers-list" className="space-y-2.5"></div>
    </SecondaryPageLayout>
  );
}
