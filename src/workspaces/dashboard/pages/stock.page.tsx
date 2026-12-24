import SecondaryPageLayout from './secondary-page-layout';

export default function StockPage() {
  return (
    <SecondaryPageLayout
      id="view-stock"
      title="Stock & Inventory"
      subtitle="Manage items, rates & stock ledger"
      backView="ledger"
      actions={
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
      }
    >
      {/* Category Toggle Bar with Inline + Add Pill */}
      <div id="stock-category-bar" className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"></div>

      {/* Stock Grid */}
      <div id="stock-grid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"></div>
    </SecondaryPageLayout>
  );
}
