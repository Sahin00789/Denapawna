export default function PartyModal() {
  return (
    <>
      {/* ================= MODAL: ADD BUYER / SUPPLIER ================= */}
      <div id="party-modal" className="fixed inset-0 z-[60] hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
        <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm sm:max-w-md lg:max-w-xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
          <div id="party-modal-header" className="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between">
            <div>
              <h3 id="party-modal-title" className="text-base font-bold leading-tight">Add Buyer</h3>
              <p id="party-modal-subtitle" className="text-[11px] text-emerald-100 mt-0.5">Save a buyer to your directory</p>
            </div>
            <button type="button" data-onclick="closeModal('party-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xl leading-none transition cursor-pointer">&times;</button>
          </div>
          <form data-onsubmit="submitParty(event)" className="p-5 space-y-3.5">
            <input id="party-kind" type="hidden" value="buyers" />
            <input id="party-name" type="hidden" defaultValue="" />
            <input id="party-registered" type="hidden" defaultValue="false" />
            <div className="space-y-1.5">
              <label id="party-email-label" htmlFor="party-email" className="block text-xs font-semibold text-slate-500">Buyer Gmail</label>
              <div className="flex items-stretch rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus-within:ring-2 focus-within:ring-emerald-500 overflow-hidden">
                <input
                  id="party-email"
                  type="text"
                  autoComplete="off"
                  inputMode="email"
                  required
                  defaultValue=""
                  data-oninput="onPartyEmailInput()"
                  data-onblur="onPartyEmailBlur()"
                  placeholder="username"
                  className="flex-1 min-w-0 px-3 py-2 text-sm bg-transparent focus:outline-none"
                />
                <span className="px-3 py-2 text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-700/70 border-l border-slate-200 dark:border-slate-700 flex items-center select-none shrink-0">@gmail.com</span>
              </div>
              <div id="party-status" className="hidden"></div>
            </div>
            <div>
              <label htmlFor="party-notes" className="block text-xs font-semibold text-slate-500 mb-1">Notes (Optional)</label>
              <input id="party-notes" type="text" defaultValue="" placeholder="Optional note" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div className="pt-1 flex gap-2.5">
              <button type="button" data-onclick="closeModal('party-modal')" className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer">Cancel</button>
              <button id="party-submit-btn" type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer">Add Buyer</button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
