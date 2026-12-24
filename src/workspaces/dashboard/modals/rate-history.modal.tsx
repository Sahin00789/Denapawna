export default function RateHistoryModal() {
  return (
    <>
      {/* ================= MODAL: RATE & HISTORY ================= */}
        <div id="rate-modal" className="fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm sm:max-w-md lg:max-w-xl max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
            <div className="px-5 py-4 bg-gradient-to-r from-indigo-600 to-blue-600 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 id="rate-prod-name" className="text-base font-bold leading-tight">Selling Rate</h3>
                <p className="text-[11px] text-indigo-100">Update rate &amp; view history</p>
              </div>
              <button type="button" data-onclick="closeModal('rate-modal')" className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xl leading-none">&times;</button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto">
              <form data-onsubmit="saveNewRate(event)" className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-500">New Selling Rate (₹)</label>
                <div className="flex gap-2">
                  <input id="rate-new-input" type="number" step="0.01" min="0" required className="flex-1 px-3 py-2 text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                  <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition">Update</button>
                </div>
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
