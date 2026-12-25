export default function AdjustStockModal() {
  return (
    <>
      {/* ================= MODAL: SETTLE REAL STOCK ================= */}
        <div id="adjust-stock-modal" className="fixed inset-0 z-[65] hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-xs sm:max-w-sm md:max-w-md border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold">Settle Real Stock</h3>
              <button type="button" data-onclick="closeModal('adjust-stock-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-lg leading-none">&times;</button>
            </div>
            <form data-onsubmit="submitAdjustStock(event)" className="p-4 space-y-3">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs flex justify-between">
                <span className="text-slate-500">Current System Stock</span>
                <span id="adj-cur-qty" className="font-bold">0</span>
              </div>
              <div>
                <label htmlFor="adj-new-qty" className="block text-xs font-semibold text-slate-500 mb-1">Actual Real Stock Count</label>
                <input id="adj-new-qty" type="number" step="0.001" min="0" required data-oninput="updateAdjDiff()" className="w-full px-3 py-2 text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500" />
                <p id="adj-diff-text" className="text-[11px] font-semibold text-slate-500 mt-1">Difference: 0</p>
              </div>
              <input id="adj-note" type="text" placeholder="Reason (e.g. Damaged, Counted)" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500" />
              <button type="submit" className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-sm transition">Save</button>
            </form>
          </div>
        </div>
    </>
  );
}
