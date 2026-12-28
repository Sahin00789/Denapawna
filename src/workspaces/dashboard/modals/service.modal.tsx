export default function ServiceModal() {
  return (
    <div id="service-modal" className="fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md sm:max-w-lg max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
        <div className="px-5 py-4 bg-gradient-to-r from-sky-600 to-cyan-600 text-white flex items-center justify-between shrink-0">
          <div>
            <h3 id="svc-modal-title" className="text-base font-bold leading-tight">Add Service</h3>
            <p className="text-[11px] text-sky-100 mt-0.5">Billing rate &amp; optional materials</p>
          </div>
          <button type="button" data-onclick="closeModal('service-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-xl leading-none cursor-pointer">&times;</button>
        </div>

        <form data-onsubmit="submitService(event)" className="p-5 space-y-3.5 overflow-y-auto">
          <input id="svc-edit-id" type="hidden" defaultValue="" />

          <div>
            <label htmlFor="svc-name" className="block text-xs font-semibold text-slate-500 mb-1">Service Name</label>
            <input id="svc-name" type="text" required placeholder="e.g. AC Repair, Haircut, Delivery" className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="svc-cat" className="block text-xs font-semibold text-slate-500 mb-1">Category</label>
              <select id="svc-cat" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"></select>
            </div>
            <div>
              <label htmlFor="svc-unit" className="block text-xs font-semibold text-slate-500 mb-1">Billing Unit</label>
              <select id="svc-unit" data-onchange="syncServiceUnitLabels()" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500">
                <option value="service">service</option>
                <option value="hr">hr</option>
                <option value="day">day</option>
                <option value="visit">visit</option>
                <option value="job">job</option>
                <option value="session">session</option>
                <option value="month">month</option>
                <option value="pcs">pcs</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 p-3 rounded-2xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-900/50">
            <div>
              <label htmlFor="svc-cost" className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">Cost ₹/<span id="svc-cost-unit">service</span> (opt.)</label>
              <input id="svc-cost" type="number" step="0.01" min="0" placeholder="0" className="w-full px-2.5 py-2 text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500" />
            </div>
            <div>
              <label htmlFor="svc-rate" className="block text-[10px] font-bold text-sky-700 dark:text-sky-300 mb-1">Service Rate ₹/<span id="svc-rate-unit">service</span></label>
              <input id="svc-rate" type="number" step="0.01" min="0" required placeholder="0" className="w-full px-2.5 py-2 text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="svc-hsn" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">SAC / HSN (opt.)</label>
              <input id="svc-hsn" type="text" placeholder="e.g. 9987" className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500" />
            </div>
            <div>
              <label htmlFor="svc-tax-rate" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">GST % (opt.)</label>
              <input id="svc-tax-rate" type="number" step="0.1" min="0" max="100" placeholder="0%" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500" />
            </div>
          </div>

          {/* Optional Materials / Parts */}
          <div className="p-3 rounded-2xl bg-violet-50/70 dark:bg-violet-950/20 border border-violet-200/80 dark:border-violet-900/50 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-violet-700 dark:text-violet-300">Materials / Parts (optional)</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">Qty used per 1 <span id="svc-mat-parent-unit">service</span></p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span id="svc-mat-cost-preview" className="text-[10px] font-extrabold text-violet-700 dark:text-violet-300 tabular-nums"></span>
                <button id="svc-mat-use-cost-btn" type="button" data-onclick="applyServiceMaterialCost()" className="hidden px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[9px] font-bold transition cursor-pointer">Use cost</button>
              </div>
            </div>
            <div id="svc-ingredients-list" className="space-y-1.5"></div>
            <div className="flex items-stretch gap-1.5">
              <select id="svc-ingredient-select" className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"></select>
              <input id="svc-ingredient-qty" type="number" step="0.001" min="0.001" defaultValue="1" placeholder="Qty" className="w-16 px-2 py-1.5 text-xs font-bold text-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500" />
              <button type="button" data-onclick="addServiceMaterial()" className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-bold shrink-0 transition cursor-pointer">+ Add</button>
            </div>
            <label className="flex items-center gap-2 pt-0.5 cursor-pointer select-none">
              <input id="svc-auto-deduct" type="checkbox" defaultChecked className="w-3.5 h-3.5 rounded border-slate-300 text-violet-600 focus:ring-violet-500" />
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Deduct materials from stock on output (toggleable)</span>
            </label>
          </div>

          <div className="pt-1 flex gap-2">
            <button type="button" data-onclick="closeModal('service-modal')" className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer">Cancel</button>
            <button type="submit" className="flex-1 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm transition cursor-pointer">Save Service</button>
          </div>
        </form>
      </div>
    </div>
  );
}
