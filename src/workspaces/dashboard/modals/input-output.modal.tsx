export default function InputOutputModal() {
  return (
    <>
      {/* ================= MODAL: INPUT / OUTPUT (PRODUCT • SERVICE • CASH) ================= */}
        <div id="tx-modal" data-tx-mode="in" className="pm-backdrop fixed inset-0 z-50 hidden items-center justify-center p-3 sm:p-4">
          <div className="pm-shell rounded-[26px] w-full max-w-md sm:max-w-lg lg:max-w-2xl max-h-[92vh] flex flex-col overflow-hidden fade-in">
            <div id="tx-modal-header" className="pm-header px-5 pt-4 pb-3.5 text-white shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-white/18 border border-white/25 backdrop-blur-sm flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                  </div>
                  <div className="min-w-0">
                    <p id="tx-modal-eyebrow" className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-white/75">Input Entry</p>
                    <h3 id="tx-modal-title" className="text-lg font-extrabold leading-tight mt-0.5">Add Input</h3>
                    <p id="tx-modal-subtitle" className="text-[11px] font-medium text-white/80 mt-0.5">Step 1 of 3 • Select counterparty</p>
                  </div>
                </div>
                <button type="button" data-onclick="closeModal('tx-modal')" aria-label="Close" className="pm-glass-btn w-9 h-9 rounded-xl flex items-center justify-center text-xl leading-none shrink-0">&times;</button>
              </div>

              {/* Unified Entry Kind Switcher: Product | Service | Personal Udhaar */}
              <input id="tx-entry-kind" type="hidden" defaultValue="product" />
              <div className="mt-3 grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/15 border border-white/20 backdrop-blur-sm">
                <button id="tx-kind-product" type="button" data-onclick="setTxEntryKind('product')" className="py-1.5 rounded-lg text-[11px] font-extrabold transition bg-white text-rose-600 shadow-sm cursor-pointer">Product</button>
                <button id="tx-kind-service" type="button" data-onclick="setTxEntryKind('service')" className="py-1.5 rounded-lg text-[11px] font-extrabold transition text-white/85 hover:text-white cursor-pointer">Service</button>
                <button id="tx-kind-cash" type="button" data-onclick="setTxEntryKind('cash')" title="Personal Udhaar" className="py-1.5 rounded-lg text-[11px] font-extrabold transition text-white/85 hover:text-white cursor-pointer">Udhaar</button>
              </div>

              <div id="tx-step-pills-row" className="mt-2.5 grid grid-cols-3 gap-1.5">
                <button id="tx-step-pill-1" type="button" data-onclick="goTxStep(1)" className="pm-step-tab" data-active="true" data-done="false">
                  <span className="pm-step-num">1</span><span>User</span>
                </button>
                <button id="tx-step-pill-2" type="button" data-onclick="goTxStep(2)" className="pm-step-tab" data-active="false" data-done="false">
                  <span className="pm-step-num">2</span><span id="tx-step-pill-2-label">Items</span>
                </button>
                <button id="tx-step-pill-3" type="button" data-onclick="goTxStep(3)" className="pm-step-tab" data-active="false" data-done="false">
                  <span className="pm-step-num" id="tx-step-pill-3-num">3</span><span>Payment</span>
                </button>
              </div>
              <div className="pm-step-track mt-2.5">
                <div id="tx-step-fill" className="pm-step-fill" style={{ width: '33.33%' }}></div>
              </div>
            </div>

            <form data-onsubmit="submitTx(event)" className="flex flex-col flex-1 min-h-0">
              <div id="tx-party-summary" className="hidden px-5 py-2.5 bg-slate-50/90 dark:bg-slate-800/70 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2.5 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span id="tx-party-summary-avatar" className="w-7 h-7 rounded-full pm-soft-card pm-accent-text text-[11px] font-extrabold flex items-center justify-center shrink-0">U</span>
                  <div className="min-w-0">
                    <p id="tx-party-summary-name" className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">Party</p>
                    <p id="tx-party-summary-email" className="text-[10px] text-slate-500 dark:text-slate-400 truncate"></p>
                  </div>
                </div>
                <button type="button" data-onclick="goTxStep(1)" className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:border-emerald-400 transition cursor-pointer shrink-0">Change</button>
              </div>
              <div className="p-5 overflow-y-auto flex-1">
                {/* STEP 1: PARTY / USER */}
                <section id="tx-step-1" className="pm-step-panel space-y-4">
                  <div className="pm-card p-4 sm:p-5 space-y-4">
                    <div className="flex items-start gap-3">
                      <div className="w-11 h-11 rounded-2xl pm-soft-card flex items-center justify-center shrink-0">
                        <svg className="w-5 h-5 pm-accent-text" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                      </div>
                      <div className="min-w-0">
                        <p className="pm-kicker">Step 01 • Counterparty</p>
                        <label id="tx-party-label" htmlFor="tx-party-email" className="text-base font-extrabold text-slate-800 dark:text-slate-100 leading-tight">Party / Input From</label>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Who is this entry for? We&apos;ll link it to their account.</p>
                      </div>
                    </div>
                    <input id="tx-type" type="hidden" value="in" />
                    <input id="tx-party" type="hidden" defaultValue="" />
                    <input id="tx-party-registered" type="hidden" defaultValue="false" />
                    <div>
                      <label htmlFor="tx-party-email" className="pm-label">Gmail username</label>
                      <div className="pm-input-group !rounded-2xl">
                        <span className="pl-3 flex items-center justify-center text-slate-400 shrink-0">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
                        </span>
                        <input
                          id="tx-party-email"
                          type="text"
                          autoComplete="off"
                          inputMode="email"
                          defaultValue=""
                          data-oninput="onTxPartyEmailInput()"
                          data-onblur="onTxPartyEmailBlur()"
                          placeholder="username"
                          className="flex-1 min-w-0 px-2 py-3 text-sm bg-transparent focus:outline-none"
                        />
                        <span className="px-3 py-2 text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-700/70 border-l border-slate-200 dark:border-slate-700 flex items-center select-none shrink-0">@gmail.com</span>
                        <button
                          type="button"
                          data-onclick="openUserQrScanner('tx')"
                          title="Scan user profile QR"
                          aria-label="Scan user QR"
                          className="px-3 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/40 border-l border-slate-200 dark:border-slate-700 flex items-center gap-1.5 text-[11px] font-bold shrink-0 transition cursor-pointer self-stretch"
                        >
                          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" /><path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" /><rect x="7" y="7" width="4" height="4" rx="0.5" /><rect x="13" y="7" width="4" height="4" rx="0.5" /><rect x="7" y="13" width="4" height="4" rx="0.5" /><path d="M13 13h1v1h-1zM16 13v4M13 17h1" /></svg>
                          <span className="hidden sm:inline">Scan</span>
                        </button>
                      </div>
                    </div>
                    <div id="tx-party-suggestions" className="hidden"></div>
                    <div id="tx-party-status" className="hidden"></div>
                  </div>
                  <div id="tx-party-quick-wrap" className="hidden space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <p className="pm-kicker">Recent Contacts</p>
                      <span className="text-[10px] font-semibold text-slate-400">Tap to fill</span>
                    </div>
                    <div id="tx-party-quick" className="flex flex-wrap gap-1.5"></div>
                  </div>
                  <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    <svg className="w-4 h-4 mt-0.5 shrink-0 pm-accent-text" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path strokeLinecap="round" d="M12 16v-4M12 8h.01" /></svg>
                    <span>Type a Gmail username, pick a recent contact, or scan their profile QR. You can continue even if they haven&apos;t registered yet.</span>
                  </div>
                </section>

                {/* STEP 2: ITEMS (PRODUCTS OR SERVICES) */}
                <section id="tx-step-2" className="pm-step-panel hidden space-y-4">
                  <div className="pm-card p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-2xl pm-soft-card flex items-center justify-center shrink-0">
                        <svg className="w-5 h-5 pm-accent-text" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7l-8 4-8-4m16 0-8-4-8 4m16 0v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>
                      </div>
                      <div className="min-w-0">
                        <p id="tx-step-2-kicker" className="pm-kicker">Step 02 • Products</p>
                        <p id="tx-step-2-title" className="text-sm font-extrabold text-slate-800 dark:text-slate-100">Select Products</p>
                        <p id="tx-step-2-sub" className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Add items now, or switch to Personal Udhaar.</p>
                      </div>
                    </div>
                    <button type="button" data-onclick="openItemPickerModal()" className="pm-primary inline-flex items-center gap-1.5 !py-2.5 !px-3.5 !rounded-xl !shadow-none text-[11px] font-extrabold shrink-0">
                      <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                      <span id="tx-add-item-btn-label">Add Product</span>
                    </button>
                  </div>
                  <div id="tx-items-list" className="space-y-2.5"></div>
                  <div id="tx-items-total" className="pm-soft-card flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Subtotal</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">Calculated from rates × quantity</p>
                    </div>
                    <span id="tx-items-total-value" className="text-xl font-extrabold tabular-nums pm-accent-text">₹0</span>
                  </div>
                </section>

                {/* STEP 3: PAYMENT & DETAILS */}
                <section id="tx-step-3" className="pm-step-panel hidden space-y-4">
                  {/* Quick Purpose Chips for Personal Udhaar entries */}
                  <div id="tx-cash-purpose-wrap" className="hidden pm-card p-3.5 space-y-2">
                    <p className="pm-kicker">Quick Purpose (optional)</p>
                    <div id="tx-cash-purpose-chips" className="flex flex-wrap gap-1.5"></div>
                  </div>

                  <div className="pm-soft-card p-4 sm:p-5 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <label htmlFor="tx-amount" className="pm-label !mb-1">Net Amount <span className="text-[9px] font-extrabold uppercase tracking-wider pm-accent-text">• Auto</span></label>
                        <p className="text-[10px] text-slate-400">Total after discount</p>
                      </div>
                      <span id="tx-payment-only-badge" className="hidden px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-[9px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">Personal Udhaar</span>
                    </div>
                    <div className="mt-3 flex items-end gap-2">
                      <span className="text-2xl font-extrabold text-slate-400 leading-none pb-1">₹</span>
                      <input id="tx-amount" type="number" step="0.01" min="0" readOnly disabled placeholder="0.00" className="pm-field !text-3xl !font-extrabold !tracking-tight !py-1 !px-0 !bg-transparent !border-0 !shadow-none !ring-0 tabular-nums !mt-0" />
                    </div>
                    <p id="tx-amount-hint" className="block text-[10px] font-semibold text-slate-400 mt-2">Enter amount in Payment 1 below (or add items in Step 2)</p>
                  </div>

                  <div className="pm-card p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl pm-soft-card flex items-center justify-center shrink-0">
                          <svg className="w-4 h-4 pm-accent-text" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2.5" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></svg>
                        </div>
                        <div className="min-w-0">
                          <p id="tx-step-3-kicker" className="pm-kicker">Step 03 • Settlement</p>
                          <div className="flex items-center gap-1.5">
                            <label className="text-sm font-extrabold text-slate-800 dark:text-slate-100 leading-tight">Payments</label>
                            <span id="tx-dated-payments-count" className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold pm-soft-card pm-accent-text leading-none">1</span>
                          </div>
                          <p className="text-[10px] text-slate-400 mt-0.5">Record how much was paid now.</p>
                        </div>
                      </div>
                      <button type="button" data-onclick="addTxPaymentDateRow()" className="pm-chip !py-2 !px-3 !text-[10px] !rounded-xl shrink-0">
                        <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                        <span>Add Payment</span>
                      </button>
                    </div>
                    <div id="tx-dated-payments" className="space-y-2.5"></div>
                    <p id="tx-split-status" className="hidden"></p>
                  </div>

                  <div className="pm-card p-4 space-y-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl pm-soft-card flex items-center justify-center shrink-0">
                        <svg className="w-4 h-4 pm-accent-text" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
                      </div>
                      <div>
                        <p className="pm-kicker">Entry Details</p>
                        <p className="text-sm font-extrabold text-slate-800 dark:text-slate-100">Date &amp; Time</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="tx-date" className="pm-label">Date</label>
                        <input id="tx-date" type="date" required className="pm-field" />
                      </div>
                      <div>
                        <label htmlFor="tx-time" className="pm-label">Time</label>
                        <input id="tx-time" type="time" required className="pm-field" />
                      </div>
                    </div>
                  </div>

                  <div className="pm-card p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <label htmlFor="tx-discount-value" className="pm-label !mb-0">Discount <span className="text-slate-400 font-semibold normal-case tracking-normal">(optional)</span></label>
                        <p className="text-[10px] text-slate-400 mt-0.5">Reduce the net total if needed.</p>
                      </div>
                      <div className="pm-seg !w-24 shrink-0">
                        <button id="tx-disc-btn-flat" type="button" data-onclick="setTxDiscountType('flat')" data-active="true" className="pm-seg-btn">₹</button>
                        <button id="tx-disc-btn-pct" type="button" data-onclick="setTxDiscountType('percent')" data-active="false" className="pm-seg-btn">%</button>
                      </div>
                    </div>
                    <input id="tx-discount-type" type="hidden" defaultValue="flat" />
                    <div className="flex items-center gap-2">
                      <input id="tx-discount-value" type="number" step="0.01" min="0" defaultValue="" data-oninput="syncTxAmount()" placeholder="0.00" className="pm-field !py-2.5 !text-sm" />
                      <span id="tx-discount-preview" className="text-[11px] font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0 min-w-[44px] text-right">— ₹0</span>
                    </div>
                  </div>

                  <div className="pm-card p-4">
                    <label htmlFor="tx-notes" className="pm-label">Notes <span className="text-slate-400 font-semibold normal-case tracking-normal">(optional)</span></label>
                    <input id="tx-notes" type="text" placeholder="Add a note for this entry" className="pm-field" />
                  </div>
                </section>
              </div>

              <div className="pm-footer px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5 shrink-0">
                <button id="tx-back-btn" type="button" data-onclick="prevTxStep()" className="hidden py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M19 12H5m7 7-7-7 7-7" /></svg>
                  <span>Back</span>
                </button>
                <button id="tx-next-btn" type="button" data-onclick="nextTxStep()" className="pm-primary flex-1 py-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2">
                  <span>Next: Items</span>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M5 12h14m-7-7 7 7-7 7" /></svg>
                </button>
                <button id="tx-submit-btn" type="submit" className="pm-primary hidden flex-1 py-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5" /></svg>
                  <span>Save Entry</span>
                </button>
              </div>
            </form>
          </div>
        </div>
    </>
  );
}
