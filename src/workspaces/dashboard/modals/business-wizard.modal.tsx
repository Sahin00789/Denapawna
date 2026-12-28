export default function BusinessWizardModal() {
  return (
    <>
      {/* ================= MODAL: BUSINESS SETUP WIZARD ================= */}
        <div id="business-wizard-modal" className="fixed inset-0 z-[60] hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm sm:max-w-md lg:max-w-xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between">
              <div>
                <h3 id="bw-modal-title" className="text-base font-bold leading-tight">Business Setup Wizard</h3>
                <p id="bw-modal-subtitle" className="text-[11px] text-emerald-100">Do you have a business?</p>
              </div>
              <button type="button" data-onclick="closeModal('business-wizard-modal')" className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xl leading-none">&times;</button>
            </div>
            <div id="bw-step-1" className="p-5 space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">If you run a shop or business, we will enable <b>Sell entries</b> and <b>Stock &amp; Inventory</b>. Otherwise, you can keep it simple with personal Purchase entries only.</p>
              <button type="button" data-onclick="showBusinessWizardStep(2)" className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition">Set Up Business</button>
              <button type="button" data-onclick="setNoBusinessMode()" className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition">Personal Only</button>
            </div>
            <form id="bw-step-2" data-onsubmit="completeBusinessWizard(event)" className="p-5 space-y-3 hidden">
              <input id="bw-name" type="text" required placeholder="Shop / Business Name" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              <input id="bw-phone" type="text" placeholder="Business Phone" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              <input id="bw-address" type="text" placeholder="Address / Street / Landmark" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              <div className="grid grid-cols-2 gap-2.5">
                <input id="bw-city" type="text" placeholder="City / Area" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                <input id="bw-pincode" type="text" inputMode="numeric" maxLength={6} pattern="[0-9]{6}" placeholder="Pincode (6 digits)" className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div className="space-y-1">
                <input id="bw-map-url" type="url" placeholder="Google Maps Link (optional, e.g. https://maps.app.goo.gl/...)" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                <p className="text-[10px] text-slate-400 px-1">Enables Map button in store finder.</p>
              </div>
              <div className="space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-0.5">What do you offer?</p>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer select-none">
                    <input id="bw-offers-products" type="checkbox" defaultChecked className="w-4 h-4 rounded accent-emerald-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Products</span>
                  </label>
                  <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer select-none">
                    <input id="bw-offers-services" type="checkbox" defaultChecked className="w-4 h-4 rounded accent-sky-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Services</span>
                  </label>
                </div>
              </div>
              <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/50 cursor-pointer">
                <input id="bw-public-listed" type="checkbox" defaultChecked className="w-4 h-4 rounded accent-emerald-600 shrink-0" />
                <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">Show my in-stock products &amp; services on the public portal</span>
              </label>
              <div className="pt-1 flex gap-2">
                <button id="bw-back-btn" type="button" data-onclick="showBusinessWizardStep(1)" className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer">Back</button>
                <button id="bw-submit-btn" type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer">Enable</button>
              </div>
            </form>
          </div>
        </div>
    </>
  );
}
