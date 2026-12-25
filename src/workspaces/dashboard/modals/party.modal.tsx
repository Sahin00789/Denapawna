export function PartyModal() {
  return (
    <div id="party-modal" className="fixed inset-0 z-[45] hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md sm:max-w-lg lg:max-w-2xl max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
        <div id="party-modal-header" className="px-5 py-4 bg-gradient-to-r from-rose-600 to-pink-600 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span id="party-modal-avatar" className="w-10 h-10 rounded-2xl bg-white/20 border border-white/25 flex items-center justify-center text-base font-extrabold shrink-0">S</span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h3 id="party-modal-title" className="text-base font-extrabold leading-tight break-words">Party</h3>
                <span id="party-modal-badge" className="px-2 py-0.5 rounded-full bg-white/20 text-[9px] font-extrabold uppercase tracking-wider shrink-0">Supplier</span>
              </div>
              <p id="party-modal-subtitle" className="text-[11px] text-white/85 break-words mt-0.5">—</p>
            </div>
          </div>
          <button type="button" data-onclick="closePartyLedger()" aria-label="Close" className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-xl leading-none transition cursor-pointer shrink-0">&times;</button>
        </div>

        <div id="party-modal-body" className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1"></div>

        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 shrink-0 bg-slate-50/60 dark:bg-slate-900">
          <button type="button" data-onclick="closePartyLedger()" className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer shrink-0">Close</button>
          <button type="button" data-onclick="printCurrentPartyStatement()" className="py-2.5 px-3.5 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0">
            <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v8H6v-8z" /></svg>
            <span>Statement</span>
          </button>
          <button id="party-modal-tx-btn" type="button" data-onclick="openTxFromPartyModal()" className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm inline-flex items-center justify-center gap-1.5 transition cursor-pointer">
            <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
            <span id="party-modal-tx-label">Purchase</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function AddPartyModal() {
  return (
    <div id="add-party-modal" className="fixed inset-0 z-[55] hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm sm:max-w-md border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
        <div id="add-party-header" className="px-5 py-4 bg-gradient-to-r from-rose-600 to-pink-600 text-white flex items-center justify-between gap-2">
          <div>
            <h3 id="add-party-title" className="text-base font-bold leading-tight">Add Supplier</h3>
            <p id="add-party-subtitle" className="text-[11px] text-white/85 mt-0.5">Save contact for faster purchase entries</p>
          </div>
          <button type="button" data-onclick="closeModal('add-party-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-xl leading-none transition cursor-pointer">&times;</button>
        </div>
        <form data-onsubmit="submitAddParty(event)" className="p-5 space-y-3">
          <input id="add-party-kind" type="hidden" defaultValue="suppliers" />
          <div>
            <label htmlFor="add-party-name" className="block text-xs font-semibold text-slate-500 mb-1">Full Name</label>
            <input id="add-party-name" type="text" required placeholder="e.g. Santu Traders" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>
          <div>
            <label htmlFor="add-party-email" className="block text-xs font-semibold text-slate-500 mb-1">Gmail / Email (Optional)</label>
            <input id="add-party-email" type="email" placeholder="name@gmail.com" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>
          <div>
            <label htmlFor="add-party-notes" className="block text-xs font-semibold text-slate-500 mb-1">Phone / Notes (Optional)</label>
            <input id="add-party-notes" type="text" placeholder="e.g. 9876543210 • Wholesale" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>
          <div className="pt-1 flex gap-2">
            <button type="button" data-onclick="closeModal('add-party-modal')" className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer">Cancel</button>
            <button id="add-party-submit" type="submit" className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition cursor-pointer">Save</button>
          </div>
        </form>
      </div>
    </div>
  );
}
