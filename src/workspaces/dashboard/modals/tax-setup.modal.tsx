export default function TaxSetupModal() {
  return (
    <>
      {/* ================= MODAL: TAX SETUP ================= */}
        <div id="tax-setup-modal" className="fixed inset-0 z-[60] hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm sm:max-w-md lg:max-w-xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold leading-tight">Tax Setup</h3>
                <p className="text-[11px] text-emerald-100 mt-0.5">Configure GST &amp; tax preferences</p>
              </div>
              <button type="button" data-onclick="closeModal('tax-setup-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xl leading-none transition">&times;</button>
            </div>
            <form data-onsubmit="saveTaxSetup(event)" className="p-5 space-y-3.5">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700">
                <div>
                  <span className="block text-xs font-bold text-slate-900 dark:text-white">Enable Tax on Bills</span>
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400">Show tax calculation &amp; GSTIN</span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input id="tax-enabled" type="checkbox" data-onchange="toggleTaxFields()" className="sr-only peer" />
                  <div className="w-10 h-5 bg-slate-300 dark:bg-slate-700 rounded-full peer peer-checked:bg-emerald-600 transition after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5"></div>
                </label>
              </div>
              <div id="tax-fields-wrap" className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="tax-label" className="block text-xs font-semibold text-slate-500 mb-1">Tax Label</label>
                    <input id="tax-label" type="text" placeholder="GST" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                  </div>
                  <div>
                    <label htmlFor="tax-supply-type" className="block text-xs font-semibold text-slate-500 mb-1">GST Type</label>
                    <select id="tax-supply-type" data-onchange="onTaxSupplyTypeChange()" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500">
                      <option value="intra">CGST + SGST</option>
                      <option value="inter">IGST</option>
                    </select>
                  </div>
                </div>
                <input id="tax-rate" type="hidden" defaultValue="18" />
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Default GST Rates (%)</span>
                    <span id="tax-total-rate-badge" className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Total: 18%</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label htmlFor="tax-cgst-rate" className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">CGST %</label>
                      <input id="tax-cgst-rate" type="number" step="0.01" min="0" max="100" placeholder="9" data-oninput="onTaxSplitRateInput()" className="w-full px-2.5 py-2 text-sm font-bold text-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-45" />
                    </div>
                    <div>
                      <label htmlFor="tax-sgst-rate" className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">SGST %</label>
                      <input id="tax-sgst-rate" type="number" step="0.01" min="0" max="100" placeholder="9" data-oninput="onTaxSplitRateInput()" className="w-full px-2.5 py-2 text-sm font-bold text-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-45" />
                    </div>
                    <div>
                      <label htmlFor="tax-igst-rate" className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">IGST %</label>
                      <input id="tax-igst-rate" type="number" step="0.01" min="0" max="100" placeholder="18" data-oninput="onTaxSplitRateInput()" className="w-full px-2.5 py-2 text-sm font-bold text-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-45" />
                    </div>
                  </div>
                </div>
                <div>
                  <label htmlFor="tax-mode" className="block text-xs font-semibold text-slate-500 mb-1">Tax Mode</label>
                  <select id="tax-mode" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500">
                    <option value="exclusive">Exclusive (Add on top of rate)</option>
                    <option value="inclusive">Inclusive (Included in rate)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="tax-number" className="block text-xs font-semibold text-slate-500 mb-1">GSTIN / Tax Number (Optional)</label>
                  <input id="tax-number" type="text" placeholder="e.g. 19ABCDE1234F1Z5" className="w-full px-3 py-2 text-sm font-mono uppercase rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
              </div>
              <div className="pt-1 flex gap-2.5">
                <button type="button" data-onclick="closeModal('tax-setup-modal')" className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition">Cancel</button>
                <button type="submit" className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition">Save</button>
              </div>
            </form>
          </div>
        </div>
    </>
  );
}
