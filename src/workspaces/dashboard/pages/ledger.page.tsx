export default function LedgerPage() {
  return (
    <>
      {/* VIEW: LEDGER (INPUT / OUTPUT) */}
            <section id="view-ledger" className="view-section">
              {/* TODAY'S SNAPSHOT */}
              <div className="px-3 sm:px-4 pt-3 pb-1 lg:pb-0">
                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                  <div>
                    <p className="text-sm font-extrabold">Today&apos;s Snapshot</p>
                    <p id="snapshot-date" className="text-[11px] text-slate-500">Overview</p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">In</p>
                      <p id="kpi-in" className="text-sm sm:text-base font-extrabold mt-0.5 truncate">₹0</p>
                    </div>
                    <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Out</p>
                      <p id="kpi-out" className="text-sm sm:text-base font-extrabold mt-0.5 truncate">₹0</p>
                    </div>
                    <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Balance</p>
                      <p id="kpi-net" className="text-sm sm:text-base font-extrabold mt-0.5 truncate">₹0</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sticky All / Input / Output Switcher */}
              <div id="io-tab-nav" className="lg:hidden sticky top-[57px] z-20 bg-slate-100/90 dark:bg-slate-950/90 backdrop-blur-md px-3 sm:px-4 pt-2 pb-2.5 border-b border-slate-200/70 dark:border-slate-800/70">
                <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-200/80 dark:bg-slate-800/80">
                  <button id="tab-all-btn" type="button" data-onclick="setLedgerTab('all')" className="py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer">
                    <span>All</span>
                  </button>
                  <button id="tab-in-btn" type="button" data-onclick="setLedgerTab('in')" className="py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer">
                    <span>Input</span>
                  </button>
                  <button id="tab-out-btn" type="button" data-onclick="setLedgerTab('out')" className="py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer">
                    <span>Output</span>
                    <span id="out-tab-lock" className="hidden px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">Locked</span>
                  </button>
                </div>
              </div>
      
              <div className="p-3 sm:p-4 space-y-4">
                {/* SEARCH BAR */}
                <div className="relative">
                  <svg className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" /></svg>
                  <input id="ledger-search" type="text" data-oninput="renderLedger()" placeholder="Search party, item, or notes..." className="w-full pl-10 pr-4 py-2.5 text-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm" />
                </div>
      
                {/* LEDGER LIST */}
                <div id="ledger-list" className="space-y-2.5"></div>
              </div>
            </section>
    </>
  );
}
