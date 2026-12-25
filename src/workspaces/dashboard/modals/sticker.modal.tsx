export default function StickerModal() {
  return (
    <div id="sticker-modal" className="fixed inset-0 z-[65] hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm sm:max-w-md max-h-[92vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 id="sticker-modal-title" className="text-sm font-bold break-words">Product Price Sticker</h3>
            <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">4 × 6 in • 300 DPI • print-ready PNG</p>
          </div>
          <button type="button" data-onclick="closeModal('sticker-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center text-lg leading-none transition cursor-pointer">&times;</button>
        </div>
        <div className="p-4 overflow-y-auto flex-1 flex items-start justify-center bg-slate-50 dark:bg-slate-950/40">
          <img
            id="sticker-preview-img"
            alt="4 by 6 inch product price sticker preview"
            className="w-full max-w-[300px] aspect-[4/6] rounded-xl border border-slate-200 dark:border-slate-700 bg-white shadow-sm object-contain"
          />
        </div>
        <div className="px-3.5 sm:px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex gap-2 shrink-0">
          <button
            type="button"
            data-onclick="printCurrentProductSticker()"
            className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
          >
            Print 4×6
          </button>
          <button
            id="sticker-download-btn"
            type="button"
            data-onclick="downloadCurrentProductSticker()"
            className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
          >
            Download PNG
          </button>
        </div>
      </div>
    </div>
  );
}
