export default function ItemPickerModal() {
  return (
    <>
      {/* ================= MODAL: ITEM PICKER (PREMIUM) ================= */}
        <div id="item-picker-modal" className="pm-backdrop fixed inset-0 z-[70] hidden items-center justify-center p-3 sm:p-4">
          <div className="pm-shell rounded-[26px] w-full max-w-md sm:max-w-lg lg:max-w-2xl max-h-[90vh] flex flex-col overflow-hidden fade-in">
            <div className="pm-header px-5 pt-4 pb-3.5 text-white shrink-0">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-white/18 border border-white/25 backdrop-blur-sm flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="m7.5 4.27 9 5.15M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="m3.3 7 8.7 5 8.7-5M12 22V12" /></svg>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-white/75">Stock Catalog</p>
                    <h3 className="text-lg font-extrabold leading-tight mt-0.5">Select Stock Item</h3>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button type="button" data-onclick="openNewItemInPicker()" className="pm-glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-extrabold">
                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                    <span>New Item</span>
                  </button>
                  <button type="button" data-onclick="closeModal('item-picker-modal')" aria-label="Close" className="pm-glass-btn w-9 h-9 rounded-xl flex items-center justify-center text-xl leading-none">&times;</button>
                </div>
              </div>
            </div>

            <div className="p-4 space-y-3 border-b border-slate-100 dark:border-slate-800 shrink-0 bg-white/60 dark:bg-slate-900/40">
              <div className="flex items-stretch gap-2">
                <div className="relative flex-1 min-w-0">
                  <svg className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                  <input id="item-picker-search" type="text" data-oninput="renderItemPicker()" placeholder="Search name, company, SKU, or barcode..." className="pm-field !pl-10" />
                </div>
                <button
                  type="button"
                  data-onclick="openBarcodeScanner('picker')"
                  title="Scan barcode to select product"
                  aria-label="Scan barcode to select product"
                  className="pm-primary px-3.5 rounded-xl flex items-center justify-center shrink-0"
                >
                  <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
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

            <form id="item-picker-new-form" data-onsubmit="submitNewItemInPicker(event)" className="hidden p-4 bg-slate-50/80 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 shrink-0 overflow-y-auto max-h-[60vh]">
              <div className="pm-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="pm-kicker">Quick Create</p>
                    <p className="text-sm font-extrabold text-slate-800 dark:text-slate-100">Add New Item to Stock</p>
                  </div>
                  <button type="button" data-onclick="closeNewItemInPicker()" className="text-[11px] font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer">Cancel</button>
                </div>
                <input id="ip-new-source-type" type="hidden" value="local" />
                <input id="ip-new-packaging-type" type="hidden" value="loose" />
                <div className="pm-input-group !items-center">
                  <input id="ip-new-name" type="text" required placeholder="Item name (e.g. Basmati Rice)" className="w-full px-3 py-2.5 text-sm font-semibold bg-transparent focus:outline-none" />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <span className="pm-label">Source</span>
                    <div className="pm-seg">
                      <button id="ip-src-local" type="button" data-onclick="setPickerNewSourceType('local')" data-active="true" className="pm-seg-btn">Local</button>
                      <button id="ip-src-company" type="button" data-onclick="setPickerNewSourceType('company')" data-active="false" className="pm-seg-btn">Company</button>
                    </div>
                  </div>
                  <div>
                    <span className="pm-label">Packaging</span>
                    <div className="pm-seg">
                      <button id="ip-pkg-loose" type="button" data-onclick="setPickerNewPackagingType('loose')" data-active="true" className="pm-seg-btn">Loose</button>
                      <button id="ip-pkg-packaged" type="button" data-onclick="setPickerNewPackagingType('packaged')" data-active="false" className="pm-seg-btn">Packaged</button>
                    </div>
                  </div>
                </div>

                <div id="ip-new-mfg-wrap" className="hidden">
                  <label htmlFor="ip-new-manufacturer" className="pm-label">Manufacturing company / brand</label>
                  <input id="ip-new-manufacturer" type="text" list="manufacturer-datalist" placeholder="e.g. Fortune, Tata..." className="pm-field !py-2 !text-xs" />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label htmlFor="ip-new-cat" className="pm-label">Category</label>
                    <select id="ip-new-cat" className="pm-field !px-2 !py-2 !text-xs"></select>
                  </div>
                  <div>
                    <label id="ip-new-unit-label" htmlFor="ip-new-unit" className="pm-label">Unit</label>
                    <select id="ip-new-unit" data-onchange="syncPickerUnitLabels()" className="pm-field !px-2 !py-2 !text-xs">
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
                    <label htmlFor="ip-new-pack-size" className="pm-label">Pack Size</label>
                    <div className="pm-input-group">
                      <input id="ip-new-pack-size" type="number" step="0.001" min="0.001" defaultValue="1" placeholder="1" data-oninput="syncPickerUnitLabels()" className="flex-1 min-w-0 px-2 py-2 text-xs font-bold bg-transparent focus:outline-none" />
                      <span id="ip-new-pack-size-unit" className="px-2 py-2 text-[10px] font-bold pm-accent-text bg-emerald-50 dark:bg-emerald-950/50 border-l border-slate-200 dark:border-slate-700 flex items-center shrink-0">pcs</span>
                    </div>
                  </div>
                  <div id="ip-new-packunit-wrap" className="hidden">
                    <label htmlFor="ip-new-pack-unit" className="pm-label">Pack Type</label>
                    <select id="ip-new-pack-unit" data-onchange="syncPickerUnitLabels()" className="pm-field !px-2 !py-2 !text-xs">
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

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label htmlFor="ip-new-purchase-price" className="pm-label">Purchase ₹/<span id="ip-new-pur-unit">pcs</span></label>
                    <input id="ip-new-purchase-price" type="number" step="0.01" min="0" required placeholder="0" className="pm-field !px-2 !py-2 !text-xs !font-bold" />
                  </div>
                  <div>
                    <label htmlFor="ip-new-price" className="pm-label">Selling ₹/<span id="ip-new-sell-unit">pcs</span></label>
                    <input id="ip-new-price" type="number" step="0.01" min="0" placeholder="Same as cost" className="pm-field !px-2 !py-2 !text-xs !font-bold" />
                  </div>
                  <div>
                    <label htmlFor="ip-new-qty" className="pm-label">Qty (<span id="ip-new-qty-unit">pcs</span>)</label>
                    <input id="ip-new-qty" type="number" step="0.001" min="0.001" required defaultValue="1" className="pm-field !px-2 !py-2 !text-xs !font-bold" />
                  </div>
                  <div>
                    <label htmlFor="ip-new-expiry" className="pm-label">Expiry</label>
                    <input id="ip-new-expiry" type="date" className="pm-field !px-1.5 !py-2 !text-[11px]" />
                  </div>
                </div>

                <p id="ip-new-hint" className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300">Auto-creates product &amp; batch.</p>
                <button type="submit" className="pm-primary w-full py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5" /></svg>
                  <span>Add Item</span>
                </button>
              </div>
            </form>
            <div id="item-picker-list" className="p-3.5 space-y-2.5 overflow-y-auto flex-1"></div>
          </div>
        </div>
    </>
  );
}
