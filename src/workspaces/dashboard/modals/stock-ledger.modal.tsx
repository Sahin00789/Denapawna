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
