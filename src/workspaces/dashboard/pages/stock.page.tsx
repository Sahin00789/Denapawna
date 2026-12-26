import SecondaryPageLayout from './secondary-page-layout';

export default function StockPage() {
  return (
    <SecondaryPageLayout
      id="view-stock"
      title="Stock & Inventory"
      subtitle="Items, rates & batches"
      backView="ledger"
      actions={
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-onclick="openBarcodeScanner('stock')"
            aria-label="Scan barcode"
            title="Scan product barcode"
            className="w-9 h-9 lg:w-10 lg:h-10 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition shrink-0 cursor-pointer"
          >
            <svg className="w-4 h-4 lg:w-5 lg:h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 7V5a2 2 0 0 1 2-2h2" />
              <path d="M17 3h2a2 2 0 0 1 2 2v2" />
              <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
              <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
              <path d="M8 7v10" />
              <path d="M12 7v10" />
              <path d="M16 7v10" />
            </svg>
          </button>
          <button
            type="button"
            data-onclick="openProductModal('')"
            aria-label="Add product"
            title="Add product"
            className="w-9 h-9 lg:w-10 lg:h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shadow-sm transition shrink-0 cursor-pointer"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
          </button>
        </div>
      }
    >
      {/* Category Toggle Bar with Inline + Add Pill */}
      <div id="stock-category-bar" className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"></div>

      {/* Stock Grid */}
      <div id="stock-grid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"></div>
    </SecondaryPageLayout>
  );
}
