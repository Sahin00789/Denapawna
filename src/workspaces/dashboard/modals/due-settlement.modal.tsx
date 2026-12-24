export default function DueSettlementModal() {
  return (
    <>
      {/* ================= MODAL: COLLECT / PAY DUE (FIFO) ================= */}
      <div id="due-modal" className="fixed inset-0 z-[60] hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
        <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm sm:max-w-md lg:max-w-xl max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
          <div id="due-modal-header" className="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between shrink-0">
            <div>
              <h3 id="due-modal-title" className="text-base font-bold leading-tight">Collect Due</h3>
              <p id="due-modal-subtitle" className="text-[11px] text-emerald-100 mt-0.5">Oldest dues cleared first</p>
            </div>
            <button type="button" data-onclick="closeModal('due-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xl leading-none transition cursor-pointer">&times;</button>
          </div>
          <form data-onsubmit="submitDueSettlement(event)" className="p-5 space-y-3.5 overflow-y-auto">
            <input id="due-kind" type="hidden" value="buyers" />
            <input id="due-key" type="hidden" defaultValue="" />
            <input id="due-party-name" type="hidden" defaultValue="" />
            <input id="due-total" type="hidden" defaultValue="0" />
            <div id="due-summary"></div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="due-amount" className="block text-xs font-semibold text-slate-500 mb-1">Amount (₹)</label>
                <input
                  id="due-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  defaultValue=""
                  data-oninput="updateDuePreview()"
                  className="w-full px-3 py-2 text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label htmlFor="due-date" className="block text-xs font-semibold text-slate-500 mb-1">Date</label>
                <input id="due-date" type="date" required defaultValue="" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
            </div>
            <div>
              <label htmlFor="due-notes" className="block text-xs font-semibold text-slate-500 mb-1">Notes (Optional)</label>
              <input id="due-notes" type="text" defaultValue="" placeholder="Optional note" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div id="due-preview" className="space-y-1.5"></div>
            <div className="pt-1 flex gap-2.5">
              <button type="button" data-onclick="closeModal('due-modal')" className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer">Cancel</button>
              <button id="due-submit-btn" type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer">Collect Due</button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
