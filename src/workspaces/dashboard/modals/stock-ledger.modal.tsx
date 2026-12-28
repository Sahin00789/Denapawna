export default function StockLedgerModal() {
  return (
    <>
      {/* ================= MODAL: STOCK LEDGER (WITH SETTLE STOCK) ================= */}
        <div id="stock-ledger-modal" className="fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md sm:max-w-lg lg:max-w-2xl max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
            <div className="px-5 py-4 bg-gradient-to-r from-teal-600 to-emerald-600 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 id="sl-prod-name" className="text-base font-bold break-words">Stock Ledger</h3>
                <p id="sl-prod-meta" className="text-[11px] text-teal-100">Movements &amp; settlements</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button type="button" data-onclick="openAdjustStockModal(currentLedgerProdId)" className="px-2.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-900 text-[11px] font-extrabold transition">Settle Stock</button>
                <button type="button" data-onclick="closeModal('stock-ledger-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xl leading-none">&times;</button>
              </div>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto">
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40"><p className="text-[9px] font-bold text-emerald-600 uppercase">In</p><p id="sl-in" className="text-xs font-extrabold">0</p></div>
                <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40"><p className="text-[9px] font-bold text-rose-600 uppercase">Out</p><p id="sl-out" className="text-xs font-extrabold">0</p></div>
                <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40"><p className="text-[9px] font-bold text-amber-600 uppercase">Adjusted</p><p id="sl-adj" className="text-xs font-extrabold">0</p></div>
                <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800"><p className="text-[9px] font-bold text-slate-500 uppercase">Current</p><p id="sl-cur" className="text-xs font-extrabold">0</p></div>
              </div>
              <div id="sl-ingredients-section" className="hidden space-y-2 p-3 rounded-2xl bg-violet-50/70 dark:bg-violet-950/20 border border-violet-200/80 dark:border-violet-900/50">
                <div className="flex items-center justify-between gap-2">
                  <p id="sl-ing-heading" className="text-[10px] font-extrabold uppercase tracking-wider text-violet-700 dark:text-violet-300">Self-Made • Recipe</p>
                  <button id="sl-produce-toggle-btn" type="button" data-onclick="toggleProducePanel()" className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[10px] font-bold transition cursor-pointer">Produce Stock</button>
                </div>
                <div id="sl-ingredients-list" className="space-y-1"></div>
                <form id="sl-produce-panel" data-onsubmit="submitProduceStock(event)" className="hidden pt-2 border-t border-violet-200/70 dark:border-violet-900/50 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="sl-produce-qty" className="block text-[10px] font-bold text-slate-500 mb-0.5">Qty Produced (<span id="sl-produce-unit">pcs</span>)</label>
                      <input id="sl-produce-qty" type="number" step="0.001" min="0.001" defaultValue="1" required className="w-full px-2.5 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500" />
                    </div>
                    <div>
                      <label htmlFor="sl-produce-note" className="block text-[10px] font-bold text-slate-500 mb-0.5">Note (opt.)</label>
                      <input id="sl-produce-note" type="text" placeholder="e.g. Morning batch" className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500" />
                    </div>
                  </div>
                  <label id="sl-produce-deduct-wrap" className="flex items-center gap-2 cursor-pointer select-none">
                    <input id="sl-produce-deduct" type="checkbox" defaultChecked className="w-3.5 h-3.5 rounded border-slate-300 text-violet-600 focus:ring-violet-500" />
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Deduct ingredients from stock</span>
                  </label>
                  <button type="submit" className="w-full py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold transition cursor-pointer">Record Production</button>
                </form>
              </div>
              <div id="sl-batches-section" className="space-y-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-0.5">Batches (Purchase &amp; Selling Rates)</p>
                <div id="sl-batches-list" className="space-y-1.5"></div>
              </div>
              <div className="space-y-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-0.5">Stock Movements</p>
                <div id="sl-history-list" className="space-y-2"></div>
              </div>
            </div>
          </div>
        </div>
    </>
  );
}
