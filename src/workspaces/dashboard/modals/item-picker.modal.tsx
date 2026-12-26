export default function ItemPickerModal() {
  return (
    <>
      {/* ================= MODAL: ITEM PICKER ================= */}
        <div id="item-picker-modal" className="fixed inset-0 z-[70] hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md sm:max-w-lg lg:max-w-2xl max-h-[88vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-sm font-bold">Select Stock Item</h3>
              <div className="flex items-center gap-1.5">
                <button type="button" data-onclick="openNewItemInPicker()" className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold transition cursor-pointer shrink-0">
                  <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                  <span>New</span>
                </button>
                <button type="button" data-onclick="closeModal('item-picker-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-lg leading-none cursor-pointer">&times;</button>
              </div>
            </div>
            <div className="p-3.5 space-y-2.5 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="flex items-stretch gap-2">
                <input id="item-picker-search" type="text" data-oninput="renderItemPicker()" placeholder="Search name, company, SKU, or barcode..." className="flex-1 min-w-0 px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                <button
                  type="button"
                  data-onclick="openBarcodeScanner('picker')"
                  title="Scan barcode to select product"
                  aria-label="Scan barcode to select product"
                  className="px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 transition cursor-pointer"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M3 7V5a2 2 0 0 1 2-2h2" />
                    <path d="M17 3h2a2 2 0 0 1 2 2v2" />
                    <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
                    <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                    <path d="M8 7v10" />
                    <path d="M12 7v10" />
                    <path d="M16 7v10" />
                  </svg>
                </button>
              </div>
              <div id="item-picker-cats" className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"></div>
            </div>
            <form id="item-picker-new-form" data-onsubmit="submitNewItemInPicker(event)" className="hidden p-3.5 space-y-2.5 bg-emerald-50/50 dark:bg-emerald-950/20 border-b border-emerald-200/70 dark:border-emerald-900/50 shrink-0 overflow-y-auto max-h-[60vh]">
              <input id="ip-new-source-type" type="hidden" value="local" />
              <input id="ip-new-packaging-type" type="hidden" value="loose" />
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">Add New Item to Stock</p>
                <button type="button" data-onclick="closeNewItemInPicker()" className="text-[11px] font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer">Cancel</button>
              </div>
              <input id="ip-new-name" type="text" required placeholder="Item name (e.g. Basmati Rice)" className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />

              <div className="grid grid-cols-2 gap-2">
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <button id="ip-src-local" type="button" data-onclick="setPickerNewSourceType('local')" className="py-1 rounded-lg text-[10px] font-bold transition bg-emerald-600 text-white cursor-pointer">Local</button>
                  <button id="ip-src-company" type="button" data-onclick="setPickerNewSourceType('company')" className="py-1 rounded-lg text-[10px] font-bold transition text-slate-500 cursor-pointer">Company</button>
                </div>
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <button id="ip-pkg-loose" type="button" data-onclick="setPickerNewPackagingType('loose')" className="py-1 rounded-lg text-[10px] font-bold transition bg-emerald-600 text-white cursor-pointer">Loose</button>
                  <button id="ip-pkg-packaged" type="button" data-onclick="setPickerNewPackagingType('packaged')" className="py-1 rounded-lg text-[10px] font-bold transition text-slate-500 cursor-pointer">Packaged</button>
                </div>
              </div>

              <div id="ip-new-mfg-wrap" className="hidden">
                <input id="ip-new-manufacturer" type="text" list="manufacturer-datalist" placeholder="Manufacturing company / brand" className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label htmlFor="ip-new-cat" className="block text-[10px] font-bold text-slate-500 mb-0.5">Category</label>
                  <select id="ip-new-cat" className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"></select>
                </div>
                <div>
                  <label id="ip-new-unit-label" htmlFor="ip-new-unit" className="block text-[10px] font-bold text-slate-500 mb-0.5">Unit</label>
                  <select id="ip-new-unit" data-onchange="syncPickerUnitLabels()" className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500">
                    <option value="pcs">pcs</option>
                    <option value="kg">kg</option>
                    <option value="g">g</option>
                    <option value="ltr">ltr</option>
                    <option value="ml">ml</option>
                    <option value="box">box</option>
                    <option value="bag">bag</option>
                  </select>
                </div>
                <div id="ip-new-packsize-wrap" className="hidden">
                  <label htmlFor="ip-new-pack-size" className="block text-[10px] font-bold text-slate-500 mb-0.5">Pack Size (opt.)</label>
                  <div className="flex items-stretch rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden focus-within:ring-2 focus-within:ring-emerald-500">
                    <input id="ip-new-pack-size" type="number" step="0.001" min="0.001" defaultValue="1" placeholder="1" data-oninput="syncPickerUnitLabels()" className="flex-1 min-w-0 px-2 py-1.5 text-xs font-bold bg-transparent focus:outline-none" />
                    <span id="ip-new-pack-size-unit" className="px-2 py-1.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-l border-slate-200 dark:border-slate-700 flex items-center shrink-0">pcs</span>
                  </div>
                </div>
                <div id="ip-new-packunit-wrap" className="hidden">
                  <label htmlFor="ip-new-pack-unit" className="block text-[10px] font-bold text-slate-500 mb-0.5">Pack Type</label>
                  <select id="ip-new-pack-unit" data-onchange="syncPickerUnitLabels()" className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500">
                    <option value="pouch">pouch</option>
                    <option value="packet">packet</option>
                    <option value="bottle">bottle</option>
                    <option value="jar">jar</option>
                    <option value="box">box</option>
                    <option value="bag">bag</option>
                    <option value="carton">carton</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label htmlFor="ip-new-purchase-price" className="block text-[10px] font-bold text-emerald-700 dark:text-emerald-300 mb-0.5">Purchase ₹/<span id="ip-new-pur-unit">pcs</span></label>
                  <input id="ip-new-purchase-price" type="number" step="0.01" min="0" required placeholder="0" className="w-full px-2 py-1.5 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
                <div>
                  <label htmlFor="ip-new-price" className="block text-[10px] font-bold text-indigo-700 dark:text-indigo-300 mb-0.5">Selling ₹/<span id="ip-new-sell-unit">pcs</span></label>
                  <input id="ip-new-price" type="number" step="0.01" min="0" placeholder="Same as cost" className="w-full px-2 py-1.5 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
                <div>
                  <label htmlFor="ip-new-qty" className="block text-[10px] font-bold text-slate-500 mb-0.5">Qty (<span id="ip-new-qty-unit">pcs</span>)</label>
                  <input id="ip-new-qty" type="number" step="0.001" min="0.001" required defaultValue="1" className="w-full px-2 py-1.5 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
                <div>
                  <label htmlFor="ip-new-expiry" className="block text-[10px] font-bold text-slate-500 mb-0.5">Expiry (opt.)</label>
                  <input id="ip-new-expiry" type="date" className="w-full px-1.5 py-1.5 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
              </div>

              <p id="ip-new-hint" className="text-[10px] text-emerald-700 dark:text-emerald-300">Auto-creates product &amp; batch.</p>
              <button type="submit" className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer">Add Item</button>
            </form>
            <div id="item-picker-list" className="p-3 space-y-2 overflow-y-auto flex-1"></div>
          </div>
        </div>
    </>
  );
}
