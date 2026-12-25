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
            <input id="due-kind" type="hidden" value="customers" />
            <input id="due-key" type="hidden" defaultValue="" />
            <input id="due-party-name" type="hidden" defaultValue="" />
            <input id="due-party-email" type="hidden" defaultValue="" />
            <input id="due-total" type="hidden" defaultValue="0" />
            <div id="due-summary"></div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-500">Payment(s)</label>
                <div className="flex items-center gap-2">
                  <button type="button" data-onclick="fillFullDueAmount()" className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">Full Due</button>
                  <button type="button" data-onclick="addDuePaymentRow()" className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-emerald-950/40 text-slate-600 hover:text-emerald-700 dark:text-slate-300 dark:hover:text-emerald-300 text-[10px] font-bold transition cursor-pointer">
                    <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                    <span>Add Date</span>
                  </button>
                </div>
              </div>
              <div id="due-payments-list" className="space-y-2"></div>
            </div>
            <div>
              <label htmlFor="due-notes" className="block text-xs font-semibold text-slate-500 mb-1">Notes (Optional)</label>
              <input id="due-notes" type="text" defaultValue="" placeholder="Optional note" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div id="due-preview" className="space-y-1.5"></div>
            <div className="pt-1 flex gap-2.5">
              <button type="button" data-onclick="closeModal('due-modal')" className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer">Cancel</button>
              <button id="due-submit-btn" type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">Collect Due</button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
