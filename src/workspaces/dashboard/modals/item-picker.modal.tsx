export default function ItemPickerModal() {
  return (
    <>
      {/* ================= MODAL: ITEM PICKER ================= */}
        <div id="item-picker-modal" className="fixed inset-0 z-[70] hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md sm:max-w-lg lg:max-w-2xl max-h-[85vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold">Select Stock Item</h3>
              <button type="button" data-onclick="closeModal('item-picker-modal')" className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-lg leading-none">&times;</button>
            </div>
            <div className="p-3.5 space-y-2.5 border-b border-slate-100 dark:border-slate-800">
              <input id="item-picker-search" type="text" data-oninput="renderItemPicker()" placeholder="Search product..." className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              <div id="item-picker-cats" className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"></div>
            </div>
            <div id="item-picker-list" className="p-3 space-y-2 overflow-y-auto flex-1"></div>
          </div>
        </div>
    </>
  );
}
