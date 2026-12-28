export default function ProductModal() {
  return (
    <>
      {/* ================= MODAL: ADD / EDIT PRODUCT ================= */}
        <div id="product-modal" className="fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md sm:max-w-lg lg:max-w-2xl max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 id="prod-modal-title" className="text-base font-bold leading-tight">Add Product</h3>
                <p className="text-[11px] text-emerald-100 mt-0.5">Catalog &amp; batch stock</p>
              </div>
              <button type="button" data-onclick="closeModal('product-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xl leading-none cursor-pointer">&times;</button>
            </div>
            <form data-onsubmit="submitProduct(event)" className="p-5 space-y-3 overflow-y-auto">
              <input id="prod-edit-id" type="hidden" value="" />
              <input id="prod-source-type" type="hidden" value="local" />
              <input id="prod-packaging-type" type="hidden" value="loose" />

              <div>
                <label htmlFor="prod-name" className="block text-xs font-semibold text-slate-500 mb-1">Product Name</label>
                <input id="prod-name" type="text" required placeholder="e.g. Basmati Rice" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-500">Type / Source</label>
                  <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                    <button id="prod-src-local" type="button" data-onclick="setProductSourceType('local')" className="py-1.5 rounded-lg text-[11px] font-bold transition bg-white dark:bg-slate-900 text-emerald-600 shadow-sm cursor-pointer">Local</button>
                    <button id="prod-src-company" type="button" data-onclick="setProductSourceType('company')" className="py-1.5 rounded-lg text-[11px] font-bold transition text-slate-500 cursor-pointer">Company</button>
                    <button id="prod-src-self-made" type="button" data-onclick="setProductSourceType('self_made')" className="py-1.5 rounded-lg text-[11px] font-bold transition text-slate-500 cursor-pointer">Self-Made</button>
                    <button id="prod-src-service" type="button" data-onclick="setProductSourceType('service')" className="py-1.5 rounded-lg text-[11px] font-bold transition text-slate-500 cursor-pointer">Service</button>
                  </div>
                </div>
                <div id="prod-packaging-wrap" className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-500">Packaging</label>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                    <button id="prod-pkg-loose" type="button" data-onclick="setProductPackagingType('loose')" className="py-1.5 rounded-lg text-xs font-bold transition bg-white dark:bg-slate-900 text-emerald-600 shadow-sm cursor-pointer">Loose</button>
                    <button id="prod-pkg-packaged" type="button" data-onclick="setProductPackagingType('packaged')" className="py-1.5 rounded-lg text-xs font-bold transition text-slate-500 cursor-pointer">Packaged</button>
                  </div>
                </div>
              </div>

              <div id="prod-manufacturer-wrap" className="hidden">
                <label htmlFor="prod-manufacturer" className="block text-xs font-semibold text-slate-500 mb-1">Manufacturing Company / Brand</label>
                <input id="prod-manufacturer" type="text" list="manufacturer-datalist" placeholder="e.g. India Gate, Fortune, Tata" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                <datalist id="manufacturer-datalist"></datalist>
              </div>

              <div id="prod-ingredients-wrap" className="hidden p-3 rounded-2xl bg-violet-50/70 dark:bg-violet-950/20 border border-violet-200/80 dark:border-violet-900/50 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p id="prod-ing-heading" className="text-[10px] font-extrabold uppercase tracking-wider text-violet-700 dark:text-violet-300">Ingredients / Recipe (optional)</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">Qty used per 1 <span id="prod-ing-parent-unit">pcs</span></p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span id="prod-ing-cost-preview" className="text-[10px] font-extrabold text-violet-700 dark:text-violet-300 tabular-nums"></span>
                    <button id="prod-ing-use-cost-btn" type="button" data-onclick="applyIngredientCostToPurchase()" className="hidden px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[9px] font-bold transition cursor-pointer">Use cost</button>
                  </div>
                </div>
                <div id="prod-ingredients-list" className="space-y-1.5"></div>
                <div className="flex items-stretch gap-1.5">
                  <select id="prod-ingredient-select" className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"></select>
                  <input id="prod-ingredient-qty" type="number" step="0.001" min="0.001" defaultValue="1" placeholder="Qty" className="w-16 px-2 py-1.5 text-xs font-bold text-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500" />
                  <button type="button" data-onclick="addModalIngredient()" className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-bold shrink-0 transition cursor-pointer">+ Add</button>
                </div>
                <label className="flex items-center gap-2 pt-0.5 cursor-pointer select-none">
                  <input id="prod-auto-deduct-ingredients" type="checkbox" defaultChecked className="w-3.5 h-3.5 rounded border-slate-300 text-violet-600 focus:ring-violet-500" />
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Deduct ingredients from stock on sale (can toggle per sale)</span>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="prod-cat" className="block text-xs font-semibold text-slate-500 mb-1">Category</label>
                  <select id="prod-cat" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"></select>
                </div>
                <div>
                  <label id="prod-unit-label" htmlFor="prod-unit" className="block text-xs font-semibold text-slate-500 mb-1">Unit</label>
                  <select id="prod-unit" data-onchange="syncProductUnitLabels()" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500">
                    <option value="pcs">pcs</option>
                    <option value="kg">kg</option>
                    <option value="g">g</option>
                    <option value="ltr">ltr</option>
                    <option value="ml">ml</option>
                    <option value="box">box</option>
                    <option value="bag">bag</option>
                    <option value="service">service</option>
                    <option value="hr">hr</option>
                    <option value="day">day</option>
                    <option value="visit">visit</option>
                    <option value="job">job</option>
                  </select>
                </div>
                <div id="prod-reorder-wrap" className="col-span-2 sm:col-span-1">
                  <label htmlFor="prod-reorder" className="block text-xs font-semibold text-slate-500 mb-1">Low Stock Alert (<span id="prod-reorder-unit">pcs</span>)</label>
                  <input id="prod-reorder" type="number" step="1" min="0" defaultValue="5" placeholder="5" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
              </div>

              <div id="prod-pack-wrap" className="hidden grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div>
                  <label htmlFor="prod-pack-size" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Pack Size (opt.)</label>
                  <div className="flex items-stretch rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 overflow-hidden focus-within:ring-2 focus-within:ring-emerald-500">
                    <input id="prod-pack-size" type="number" step="0.001" min="0.001" defaultValue="1" placeholder="1" data-oninput="syncProductUnitLabels()" className="flex-1 min-w-0 px-2.5 py-1.5 text-sm font-bold bg-transparent focus:outline-none" />
                    <span id="prod-pack-size-unit" className="px-2.5 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-l border-slate-200 dark:border-slate-700 flex items-center shrink-0">pcs</span>
                  </div>
                </div>
                <div>
                  <label htmlFor="prod-pack-unit" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Pack Type</label>
                  <select id="prod-pack-unit" data-onchange="syncProductUnitLabels()" className="w-full px-2.5 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500">
                    <option value="pouch">pouch</option>
                    <option value="packet">packet</option>
                    <option value="bottle">bottle</option>
                    <option value="jar">jar</option>
                    <option value="box">box</option>
                    <option value="bag">bag</option>
                    <option value="carton">carton</option>
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label htmlFor="prod-mrp" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">MRP (₹)</label>
                  <input id="prod-mrp" type="number" step="0.01" min="0" placeholder="0" className="w-full px-2.5 py-1.5 text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
                <p id="prod-pack-summary" className="col-span-2 sm:col-span-3 text-[10px] font-medium text-slate-500 dark:text-slate-400">Stock &amp; rates are counted per pouch (1 pcs pouch).</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="prod-sku" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">SKU (auto if blank)</label>
                  <input id="prod-sku" type="text" placeholder="Auto-generated" className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
                <div>
                  <label htmlFor="prod-barcode" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Barcode (optional)</label>
                  <div className="flex items-stretch gap-1.5">
                    <input id="prod-barcode" type="text" placeholder="EAN / UPC" className="flex-1 min-w-0 px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                    <button
                      type="button"
                      data-onclick="openBarcodeScanner('product')"
                      title="Scan barcode"
                      aria-label="Scan barcode"
                      className="px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 transition cursor-pointer"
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
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label htmlFor="prod-hsn" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">HSN / GST %</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input id="prod-hsn" type="text" placeholder="HSN" className="w-full px-2 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                    <input id="prod-tax-rate" type="number" step="0.1" min="0" max="100" placeholder="0%" className="w-full px-2 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                  </div>
                </div>
              </div>

              <div id="prod-price-qty-wrap" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50">
                <div>
                  <label htmlFor="prod-purchase-price" className="block text-[10px] font-bold text-emerald-700 dark:text-emerald-300 mb-1">Purchase ₹/<span id="prod-pur-unit">pcs</span></label>
                  <input id="prod-purchase-price" type="number" step="0.01" min="0" placeholder="0" className="w-full px-2.5 py-2 text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
                <div>
                  <label htmlFor="prod-price" className="block text-[10px] font-bold text-indigo-700 dark:text-indigo-300 mb-1">Selling ₹/<span id="prod-sell-unit">pcs</span></label>
                  <input id="prod-price" type="number" step="0.01" min="0" placeholder="0" className="w-full px-2.5 py-2 text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
                <div id="prod-qty-wrap">
                  <label htmlFor="prod-qty" className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">Opening Qty (<span id="prod-qty-unit">pcs</span>)</label>
                  <input id="prod-qty" type="number" step="0.001" min="0" placeholder="0" className="w-full px-2.5 py-2 text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
                <div id="prod-expiry-wrap">
                  <label htmlFor="prod-expiry" className="block text-[10px] font-bold text-slate-500 mb-1">Expiry (opt.)</label>
                  <input id="prod-expiry" type="date" className="w-full px-2 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Product Images <span id="prod-img-count" className="text-emerald-600 dark:text-emerald-400"></span></p>
                    <p className="text-[10px] text-slate-400">Tap Change to swap</p>
                  </div>
                  <button
                    id="prod-fetch-imgs-btn"
                    type="button"
                    data-onclick="fetchProductImagesForModal()"
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white text-[10px] font-bold shrink-0 transition cursor-pointer"
                  >
                    Fetch 3
                  </button>
                </div>
                <div id="prod-img-slots" className="grid grid-cols-3 gap-2"></div>
                <p id="prod-unsplash-attr" className="hidden text-[9px] text-slate-400">
                  Photos from <a href="https://unsplash.com/?utm_source=denapawna&utm_medium=referral" target="_blank" rel="noopener noreferrer" className="underline hover:text-emerald-600">Unsplash</a> &amp; <a href="https://pixabay.com/" target="_blank" rel="noopener noreferrer" className="underline hover:text-emerald-600">Pixabay</a>.
                </p>
              </div>

              <div className="pt-1 flex gap-2">
                <button type="button" data-onclick="closeModal('product-modal')" className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer">Cancel</button>
                <button type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer">Save Product</button>
              </div>
            </form>
          </div>
        </div>
    </>
  );
}
