export default function TxDetailModal() {
  return (
    <>
      {/* ================= MODAL: TRANSACTION DETAILS ================= */}
        <div id="tx-detail-modal" className="fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm sm:max-w-md lg:max-w-xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 id="txd-party" className="text-base font-extrabold leading-tight">Party</h3>
                <p className="text-[11px] font-semibold flex items-center gap-1.5 flex-wrap"><span id="txd-type-badge" className="text-rose-600">Purchase</span><span className="text-slate-300">•</span><span id="txd-date" className="text-slate-500 font-medium">—</span></p>
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button" data-onclick="openBillFromDetail()" title="Print / Share Bill" aria-label="Print bill" className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 transition">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
                </button>
                <button type="button" data-onclick="closeModal('tx-detail-modal')" className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-lg leading-none">&times;</button>
              </div>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                <span className="text-xs text-slate-500 font-semibold">Amount</span>
                <span id="txd-amount" className="text-lg font-extrabold">₹0</span>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 overflow-hidden text-xs">
                <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-slate-200/70 dark:border-slate-700/70">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Payments</span>
                  <span id="txd-mode" className="text-[10px] font-bold text-slate-500">-</span>
                </div>
                <div id="txd-payments-list" className="overflow-x-auto"></div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs">
                <span className="text-slate-400 block">Particulars</span>
                <span id="txd-particulars" className="font-bold">-</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs">
                <span className="text-slate-400 block">Notes</span>
                <span id="txd-notes" className="font-medium">-</span>
              </div>
              <div className="pt-1 flex gap-2">
                <button type="button" data-onclick="deleteCurrentTx()" className="py-2.5 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-bold transition cursor-pointer shrink-0">Delete</button>
                <button type="button" id="txd-repeat-btn" data-onclick="duplicateCurrentTx()" className="flex-1 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition cursor-pointer">Repeat</button>
                <button type="button" data-onclick="closeModal('tx-detail-modal')" className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer">Close</button>
              </div>
            </div>
          </div>
        </div>
    </>
  );
}
