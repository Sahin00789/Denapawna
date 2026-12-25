export default function MultiBillModal() {
  return (
    <>
      {/* ================= MODAL: CREATE MULTI-TRANSACTION BILL ================= */}
      <div id="multi-bill-modal" className="fixed inset-0 z-[60] hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
        <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md sm:max-w-lg lg:max-w-2xl max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
          <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between shrink-0">
            <div className="min-w-0">
              <h3 className="text-base font-bold leading-tight">Create Combined Bill</h3>
              <p id="mb-party-subtitle" className="text-[11px] text-emerald-100 mt-0.5 break-words">Select transactions across any dates</p>
            </div>
            <button type="button" data-onclick="closeModal('multi-bill-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xl leading-none transition cursor-pointer shrink-0">&times;</button>
          </div>

          <form data-onsubmit="submitMultiBill(event)" className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="mb-date-from" className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">From Date</label>
                <input id="mb-date-from" type="date" data-onchange="onMultiBillDateFilterChange()" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div>
                <label htmlFor="mb-date-to" className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">To Date</label>
                <input id="mb-date-to" type="date" data-onchange="onMultiBillDateFilterChange()" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-1">
              <span id="mb-count-label" className="text-[11px] font-bold text-slate-500 dark:text-slate-400">0 transactions selected</span>
              <div className="flex items-center gap-1.5">
                <button type="button" data-onclick="setMultiBillSelectAll(true)" className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold transition cursor-pointer">Select All</button>
                <button type="button" data-onclick="setMultiBillSelectAll(false)" className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold transition cursor-pointer">Clear</button>
              </div>
            </div>

            <div id="mb-tx-list" className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5"></div>

            <div>
              <label htmlFor="mb-notes" className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Bill Note (optional)</label>
              <input id="mb-notes" type="text" placeholder="e.g. Monthly statement for selected dates" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>

            <div id="mb-summary" className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1 text-xs"></div>

            <div className="pt-1 flex gap-2.5">
              <button type="button" data-onclick="closeModal('multi-bill-modal')" className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer">Cancel</button>
              <button id="mb-submit-btn" type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">Generate Bill</button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
