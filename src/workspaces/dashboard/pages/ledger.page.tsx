export default function LedgerPage() {
  return (
    <>
      {/* VIEW: LEDGER (PURCHASE / SELL) */}
            <section id="view-ledger" className="view-section">
              <div className="px-2 sm:px-4 pt-1.5 sm:pt-3 grid grid-cols-1 lg:grid-cols-12 gap-1.5 sm:gap-2.5">
                  {/* 1. MONTH-YEAR TOGGLE */}
                  <div className="order-1 lg:order-1 lg:col-span-5 p-1.5 sm:p-2 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                    <div className="flex items-center justify-between px-0.5 pb-1">
                      <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 leading-none">Month</p>
                      <p id="ledger-month-active" className="text-[9px] sm:text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 leading-none">—</p>
                    </div>
                    <div
                      id="ledger-month-list"
                      className="flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar py-0.5"
                    ></div>
                  </div>

                  {/* 3. DATE SELECTION (BESIDE MONTH ON DESKTOP, BELOW MONTHLY SNAPSHOT ON MOBILE) */}
                  <div className="order-3 lg:order-2 lg:col-span-7 p-1.5 sm:p-2 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                    <div className="flex items-center justify-between px-0.5 pb-1">
                      <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 leading-none">Date</p>
                      <p id="ledger-date-active" className="text-[9px] sm:text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 leading-none">—</p>
                    </div>
                    <div
                      id="ledger-date-list"
                      className="flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar py-0.5"
                    ></div>
                  </div>

                  {/* 2. MONTHLY SNAPSHOT (SELECTED MONTH) */}
                  <div className="order-2 lg:order-3 lg:col-span-6 p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1 sm:space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] sm:text-xs font-extrabold leading-tight">
                        Monthly <span className="text-slate-400 font-semibold">•</span> <span id="month-snapshot-label" className="text-slate-500 dark:text-slate-400 font-semibold">Selected Month</span>
                      </p>
                      <span id="month-snapshot-count" className="px-1.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0 leading-none">0</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 sm:gap-2">
                      <div className="px-1.5 py-1 sm:p-2.5 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-800/60">
                        <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wide text-rose-600 dark:text-rose-400 leading-none">Input</p>
                        <p id="month-kpi-in" className="text-[11px] sm:text-base font-extrabold mt-0.5 leading-tight break-words">₹0</p>
                      </div>
                      <div className="px-1.5 py-1 sm:p-2.5 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-800/60">
                        <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400 leading-none">Output</p>
                        <p id="month-kpi-out" className="text-[11px] sm:text-base font-extrabold mt-0.5 leading-tight break-words">₹0</p>
                      </div>
                      <div className="px-1.5 py-1 sm:p-2.5 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-800/60">
                        <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wide text-slate-500 leading-none">Balance</p>
                        <p id="month-kpi-net" className="text-[11px] sm:text-base font-extrabold mt-0.5 leading-tight break-words">₹0</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1 sm:gap-2">
                      <div className="px-2 py-1 sm:p-2 rounded-lg sm:rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/60 dark:border-amber-900/40 flex items-center justify-between gap-1">
                        <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400 leading-none">Collect</p>
                        <p id="month-due-collect" className="text-[11px] sm:text-sm font-extrabold text-emerald-700 dark:text-emerald-400 leading-tight break-words">₹0</p>
                      </div>
                      <div className="px-2 py-1 sm:p-2 rounded-lg sm:rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/60 dark:border-amber-900/40 flex items-center justify-between gap-1">
                        <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400 leading-none">Pay</p>
                        <p id="month-due-pay" className="text-[11px] sm:text-sm font-extrabold text-rose-700 dark:text-rose-400 leading-tight break-words">₹0</p>
                      </div>
                    </div>
                  </div>

                  {/* 4. TODAY'S / SELECTED DATE SNAPSHOT */}
                  <div className="order-4 lg:order-4 lg:col-span-6 p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1 sm:space-y-2">
                    <p className="text-[11px] sm:text-xs font-extrabold leading-tight">
                      <span id="snapshot-title">Today&apos;s Snapshot</span> <span className="text-slate-400 font-semibold">•</span> <span id="snapshot-date" className="text-slate-500 dark:text-slate-400 font-semibold">Overview</span>
                    </p>
                    <div className="grid grid-cols-3 gap-1 sm:gap-2">
                      <div className="px-1.5 py-1 sm:p-2.5 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-800/60">
                        <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wide text-rose-600 dark:text-rose-400 leading-none">Input</p>
                        <p id="kpi-in" className="text-[11px] sm:text-base font-extrabold mt-0.5 leading-tight break-words">₹0</p>
                      </div>
                      <div className="px-1.5 py-1 sm:p-2.5 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-800/60">
                        <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400 leading-none">Output</p>
                        <p id="kpi-out" className="text-[11px] sm:text-base font-extrabold mt-0.5 leading-tight break-words">₹0</p>
                      </div>
                      <div className="px-1.5 py-1 sm:p-2.5 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-800/60">
                        <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wide text-slate-500 leading-none">Balance</p>
                        <p id="kpi-net" className="text-[11px] sm:text-base font-extrabold mt-0.5 leading-tight break-words">₹0</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1 sm:gap-2">
                      <div className="px-2 py-1 sm:p-2 rounded-lg sm:rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/60 dark:border-amber-900/40 flex items-center justify-between gap-1">
                        <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400 leading-none">Collect</p>
                        <p id="day-due-collect" className="text-[11px] sm:text-sm font-extrabold text-emerald-700 dark:text-emerald-400 leading-tight break-words">₹0</p>
                      </div>
                      <div className="px-2 py-1 sm:p-2 rounded-lg sm:rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/60 dark:border-amber-900/40 flex items-center justify-between gap-1">
                        <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400 leading-none">Pay</p>
                        <p id="day-due-pay" className="text-[11px] sm:text-sm font-extrabold text-rose-700 dark:text-rose-400 leading-tight break-words">₹0</p>
                      </div>
                    </div>
                  </div>
              </div>

              {/* 5. Sticky All / Sell / Purchase Switcher */}
              <div id="io-tab-nav" className="lg:hidden sticky top-[48px] sm:top-[57px] z-20 bg-slate-100/90 dark:bg-slate-950/90 backdrop-blur-md px-2 sm:px-4 py-1.5 border-b border-slate-200/70 dark:border-slate-800/70">
                <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-xl bg-slate-200/80 dark:bg-slate-800/80">
                  <button id="tab-all-btn" type="button" data-onclick="setLedgerTab('all')" className="py-1.5 rounded-lg text-[11px] font-bold transition flex items-center justify-center gap-1 cursor-pointer">
                    <span>All</span>
                  </button>
                  <button id="tab-out-btn" type="button" data-onclick="setLedgerTab('out')" className="py-1.5 rounded-lg text-[11px] font-bold transition flex items-center justify-center gap-1 cursor-pointer">
                    <span>Output</span>
                    <span id="out-tab-lock" className="hidden px-1 py-0.5 rounded-full text-[8px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">Locked</span>
                  </button>
                  <button id="tab-in-btn" type="button" data-onclick="setLedgerTab('in')" className="py-1.5 rounded-lg text-[11px] font-bold transition flex items-center justify-center gap-1 cursor-pointer">
                    <span>Input</span>
                  </button>
                </div>
              </div>

              {/* 6. SEARCH + ENTRIES */}
              <div className="px-2 sm:px-4 py-1.5 sm:py-3 space-y-1.5 sm:space-y-2.5">
                {/* SEARCH BAR (searches all dates automatically) */}
                <div className="space-y-1">
                  <div className="relative">
                    <svg className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" /></svg>
                    <input id="ledger-search" type="text" data-oninput="renderLedger()" placeholder="Search party, item, amount (all dates)..." className="w-full pl-8 pr-8 py-1.5 sm:py-2 text-xs sm:text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm" />
                    <button id="ledger-search-clear" type="button" data-onclick="clearLedgerSearch()" aria-label="Clear search" className="hidden absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center text-base leading-none cursor-pointer">&times;</button>
                  </div>
                  <p id="ledger-search-meta" className="hidden px-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400"></p>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                    <button id="ledger-kind-all" type="button" data-onclick="setLedgerKindFilter('all')" className="px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 bg-slate-900 text-white dark:bg-white dark:text-slate-900 transition cursor-pointer">All Types</button>
                    <button id="ledger-kind-product" type="button" data-onclick="setLedgerKindFilter('product')" className="px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer">Product</button>
                    <button id="ledger-kind-service" type="button" data-onclick="setLedgerKindFilter('service')" className="px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer">Service</button>
                    <button id="ledger-kind-cash" type="button" data-onclick="setLedgerKindFilter('cash')" className="px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer">Personal Udhaar</button>
                  </div>
                </div>

                {/* LEDGER LIST */}
                <div id="ledger-list" className="space-y-1.5 sm:space-y-2"></div>
              </div>
            </section>
    </>
  );
}
