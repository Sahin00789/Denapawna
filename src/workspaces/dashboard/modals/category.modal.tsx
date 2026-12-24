export default function CategoryModal() {
  return (
    <>
      {/* ================= MODAL: ADD / EDIT / MANAGE CATEGORY ================= */}
      <div id="category-modal" className="fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
        <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm sm:max-w-md lg:max-w-xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in max-h-[85vh] flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
            <h3 id="cat-modal-title" className="text-sm font-bold">Add Category</h3>
            <button type="button" data-onclick="closeModal('category-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center text-lg leading-none transition cursor-pointer">&times;</button>
          </div>
          <form data-onsubmit="submitCategory(event)" className="p-4 space-y-3 shrink-0">
            <input id="cat-edit-name" type="hidden" />
            <input id="cat-name-input" type="text" required placeholder="e.g. Grocery, Hardware" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            <div className="flex items-center gap-2">
              <button id="cat-cancel-edit-btn" type="button" data-onclick="openCategoryModal()" className="hidden px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer">Cancel</button>
              <button id="cat-submit-btn" type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer">Add Category</button>
              <button id="cat-delete-btn" type="button" data-onclick="deleteCurrentCategory()" className="hidden px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 text-xs font-bold transition cursor-pointer">Delete</button>
            </div>
          </form>
          <div className="px-4 pb-4 space-y-2 overflow-y-auto min-h-0 flex-1 border-t border-slate-100 dark:border-slate-800 pt-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Manage Categories</p>
            <div id="cat-manage-list" className="space-y-1.5"></div>
          </div>
        </div>
      </div>
    </>
  );
}
