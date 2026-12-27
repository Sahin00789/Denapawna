export default function TxEntryModal() {
  return (
    <>
      {/* ================= MODAL: ADD PURCHASE / SELL ================= */}
        <div id="tx-modal" className="fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md sm:max-w-lg lg:max-w-2xl max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
            <div id="tx-modal-header" className="px-5 py-4 bg-gradient-to-r from-rose-600 to-pink-600 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 id="tx-modal-title" className="text-base font-bold leading-tight">Add Purchase</h3>
                <p id="tx-modal-subtitle" className="text-[11px] text-rose-100 mt-0.5">Purchase • stock in</p>
              </div>
              <button type="button" data-onclick="closeModal('tx-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xl leading-none transition cursor-pointer">&times;</button>
            </div>
            <form data-onsubmit="submitTx(event)" className="p-5 space-y-3.5 overflow-y-auto">
              <input id="tx-type" type="hidden" value="in" />
              <div id="tx-type-switcher" className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800">
                <button
                  id="tx-type-btn-in"
                  type="button"
                  data-onclick="setTxModalType('in')"
                  className="py-2 rounded-xl text-xs font-bold transition bg-white dark:bg-slate-900 text-rose-600 shadow-sm cursor-pointer"
                >
                  Purchase
                </button>
                <button
                  id="tx-type-btn-out"
                  type="button"
                  data-onclick="setTxModalType('out')"
                  className="py-2 rounded-xl text-xs font-bold transition text-slate-500 cursor-pointer"
                >
                  Sell
                </button>
              </div>
              <div>
                <label htmlFor="tx-amount" className="block text-xs font-semibold text-slate-500 mb-1">Amount (₹) <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">• Auto</span></label>
                <input id="tx-amount" type="number" step="0.01" min="0" readOnly disabled placeholder="0.00" className="w-full px-3 py-2 text-sm font-bold rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 cursor-not-allowed focus:outline-none" />
                <p id="tx-amount-hint" className="block text-[10px] font-semibold text-slate-400 mt-1">Add item(s) or payment(s) to calculate</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tx-date" className="block text-xs font-semibold text-slate-500 mb-1">Date</label>
                  <input id="tx-date" type="date" required className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
                <div>
                  <label htmlFor="tx-time" className="block text-xs font-semibold text-slate-500 mb-1">Time</label>
                  <input id="tx-time" type="time" required className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
              </div>
              <div className="space-y-1.5">
                <label id="tx-party-label" htmlFor="tx-party-email" className="block text-xs font-semibold text-slate-500">Supplier / Purchased From (Gmail / User)</label>
                <input key="tx-party" id="tx-party" type="hidden" defaultValue="" />
                <input key="tx-party-registered" id="tx-party-registered" type="hidden" defaultValue="false" />
                <div className="flex items-stretch rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus-within:ring-2 focus-within:ring-emerald-500 overflow-hidden">
                  <input
                    key="tx-party-email"
                    id="tx-party-email"
                    type="text"
                    autoComplete="off"
                    inputMode="email"
                    required
                    defaultValue=""
                    data-oninput="onTxPartyEmailInput()"
                    data-onblur="onTxPartyEmailBlur()"
                    placeholder="username"
                    className="flex-1 min-w-0 px-3 py-2 text-sm bg-transparent focus:outline-none"
                  />
                  <button
                    type="button"
                    data-onclick="openUserQrScanner('tx')"
                    title="Scan user profile QR"
                    aria-label="Scan user QR"
                    className="px-2.5 py-2 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/40 border-l border-slate-200 dark:border-slate-700 flex items-center gap-1 text-[11px] font-bold shrink-0 transition cursor-pointer"
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" /><path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" /><rect x="7" y="7" width="4" height="4" rx="0.5" /><rect x="13" y="7" width="4" height="4" rx="0.5" /><rect x="7" y="13" width="4" height="4" rx="0.5" /><path d="M13 13h1v1h-1zM16 13v4M13 17h1" /></svg>
                    <span className="hidden sm:inline">Scan</span>
                  </button>
                  <span className="px-3 py-2 text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-700/70 border-l border-slate-200 dark:border-slate-700 flex items-center select-none shrink-0">@gmail.com</span>
                </div>
                <div id="tx-party-suggestions" className="hidden"></div>
                <div id="tx-party-status" className="hidden"></div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-500">Particulars (Stock Items)</label>
                  <button type="button" data-onclick="openItemPickerModal()" className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold transition cursor-pointer shrink-0">
                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                    <span>Item</span>
                  </button>
                </div>
                <div id="tx-items-list" className="space-y-2"></div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-500">Payment(s)</label>
                  <button type="button" data-onclick="addTxPaymentDateRow()" className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-emerald-950/40 text-slate-600 hover:text-emerald-700 dark:text-slate-300 dark:hover:text-emerald-300 text-[10px] font-bold transition cursor-pointer shrink-0">
                    <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                    <span>Payment</span>
                  </button>
                </div>
                <div id="tx-dated-payments" className="space-y-1.5"></div>
                <p id="tx-split-status" className="hidden"></p>
              </div>
              <div>
                <label htmlFor="tx-notes" className="block text-xs font-semibold text-slate-500 mb-1">Notes</label>
                <input id="tx-notes" type="text" placeholder="Optional note" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="tx-discount-value" className="block text-xs font-semibold text-slate-500">Discount (Optional)</label>
                  <div className="inline-flex rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5">
                    <button id="tx-disc-btn-flat" type="button" data-onclick="setTxDiscountType('flat')" className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-600 text-white transition cursor-pointer">₹</button>
                    <button id="tx-disc-btn-pct" type="button" data-onclick="setTxDiscountType('percent')" className="px-2.5 py-0.5 rounded-md text-[10px] font-bold text-slate-500 transition cursor-pointer">%</button>
                  </div>
                </div>
                <input id="tx-discount-type" type="hidden" defaultValue="flat" />
                <div className="flex items-center gap-2">
                  <input id="tx-discount-value" type="number" step="0.01" min="0" defaultValue="" data-oninput="syncTxAmount()" placeholder="0.00" className="flex-1 min-w-0 px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                  <span id="tx-discount-preview" className="text-[11px] font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0">— ₹0</span>
                </div>
              </div>
              <div className="pt-1 flex gap-2.5">
                <button type="button" data-onclick="closeModal('tx-modal')" className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer">Cancel</button>
                <button id="tx-submit-btn" type="submit" className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed">Save</button>
              </div>
            </form>
          </div>
        </div>
    </>
  );
}
