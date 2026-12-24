export default function RateHistoryModal() {
  return (
    <>
      {/* ================= MODAL: RATE & HISTORY ================= */}
        <div id="rate-modal" className="fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm sm:max-w-md lg:max-w-xl max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
            <div className="px-5 py-4 bg-gradient-to-r from-indigo-600 to-blue-600 text-white flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <h3 id="rate-prod-name" className="text-base font-bold leading-tight truncate">Product Rates</h3>
                <p className="text-[11px] text-indigo-100">Purchase rate for Input • Selling rate for Output</p>
              </div>
              <button type="button" data-onclick="closeModal('rate-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xl leading-none cursor-pointer">&times;</button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto">
              <form data-onsubmit="saveNewRate(event)" className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="rate-purchase-input" className="block text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mb-1">Purchase Rate (₹)</label>
                    <input id="rate-purchase-input" type="number" step="0.01" min="0" required placeholder="0" className="w-full px-3 py-2 text-sm font-bold rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                    <p className="text-[9px] text-slate-400 mt-1">Used in Input (Purchase)</p>
                  </div>
                  <div>
                    <label htmlFor="rate-new-input" className="block text-[11px] font-bold text-indigo-700 dark:text-indigo-400 mb-1">Selling Rate (₹)</label>
                    <input id="rate-new-input" type="number" step="0.01" min="0" required placeholder="0" className="w-full px-3 py-2 text-sm font-bold rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/30 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                    <p className="text-[9px] text-slate-400 mt-1">Used in Output (Sale)</p>
                  </div>
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition cursor-pointer">Update Rates</button>
              </form>
              <div>
                <p className="text-xs font-bold text-slate-500 mb-2">Rate History</p>
                <div id="rate-history-list" className="space-y-2"></div>
              </div>
            </div>
          </div>
        </div>
    </>
  );
}
