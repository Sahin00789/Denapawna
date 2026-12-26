import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { fetchPublicBillFromCloud, isSupabaseConfigured } from '../../../lib/supabase';
import {
  findBillRecordById,
  getBillUrl,
  normalizeBillLookup,
  verifyBillSnapshot,
} from '../../../lib/bills';
import { renderBillSheetHtml } from '../../../lib/billHtml';
import { mountBillQr } from '../../../lib/billQr';

const QrScanner = lazy(() => import('../../../components/QrScanner'));
const CURRENT_YEAR = new Date().getFullYear();

const STORAGE_KEY = 'denapawna_state_v2';

function readLocalState(): any {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function CheckIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
    </svg>
  );
}

function QrIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 7V5a2 2 0 0 1 2-2h2" />
      <path d="M17 3h2a2 2 0 0 1 2 2v2" />
      <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
      <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
      <rect x="7" y="7" width="4" height="4" rx="0.5" />
      <rect x="13" y="7" width="4" height="4" rx="0.5" />
      <rect x="7" y="13" width="4" height="4" rx="0.5" />
      <path d="M13 13h1v1h-1zM16 13v4M13 17h1" />
    </svg>
  );
}

export default function BillPage({ billId }: { billId: string }) {
  const [state, setState] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [networkError, setNetworkError] = useState(false);
  const [lookup, setLookup] = useState(normalizeBillLookup(billId));
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanError, setScanError] = useState('');
  const qrRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let loaded: any = null;
      if (isSupabaseConfigured() && billId) {
        try {
          const remote = await fetchPublicBillFromCloud(billId);
          if (remote?.bill && remote?.billSig) {
            loaded = {
              bills: [{ id: remote.billId, billId: remote.billId, bill: remote.bill, billSig: remote.billSig }],
              transactions: [],
            };
          }
        } catch (err) {
          console.warn('Could not load cloud bill:', err);
          if (!cancelled) setNetworkError(true);
        }
      }
      if (!loaded) loaded = readLocalState();
      if (cancelled) return;
      setState(loaded || {});
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [billId]);

  const found = !loading && billId ? findBillRecordById(state, billId) : null;
  const bill = found?.bill;
  const verification = found ? verifyBillSnapshot(found.bill, found.billSig) : null;
  const fullUrl = bill ? getBillUrl(bill.billId) : '';
  const sheetHtml = bill ? renderBillSheetHtml(bill) : '';

  useEffect(() => {
    if (!sheetHtml || !fullUrl) return;
    const el = qrRef.current?.querySelector('#bill-qr') as HTMLElement | null;
    const cleanup = mountBillQr(el, fullUrl, 72);
    return () => cleanup?.();
  }, [sheetHtml, fullUrl]);

  const goToBill = (e: React.FormEvent) => {
    e.preventDefault();
    setScanError('');
    const id = normalizeBillLookup(lookup);
    window.location.href = id ? getBillUrl(id) : '/bill';
  };

  const handleQrScan = (value: string) => {
    setScannerOpen(false);
    const id = normalizeBillLookup(value);
    if (!id) {
      setScanError('Not a valid Denapawna bill QR.');
      return;
    }
    setScanError('');
    window.location.href = getBillUrl(id);
  };

  const status = !billId
    ? 'lookup'
    : loading
      ? 'loading'
      : !found || !bill
        ? 'not-found'
        : verification?.status === 'verified'
          ? 'verified'
          : verification?.status === 'tampered'
            ? 'tampered'
            : 'unsigned';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
          <a href="/" className="flex items-center shrink-0">
            <img src="/logo-banner.webp" alt="Denapawna" className="h-8 w-auto object-contain" />
          </a>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => { setScanError(''); setScannerOpen(true); }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition cursor-pointer"
            >
              <QrIcon />
              <span>Scan QR</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-3xl px-3 py-4 sm:px-6 sm:py-6 space-y-3">
        {/* Compact Lookup Bar */}
        <div className="space-y-1.5">
          <form onSubmit={goToBill} className="rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm flex items-center gap-1.5">
            <input
              type="text"
              value={lookup}
              onChange={(e) => { setLookup(e.target.value); setScanError(''); }}
              placeholder="Bill ID or link"
              aria-label="Bill ID or link"
              className="flex-1 min-w-0 rounded-lg bg-transparent px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <button type="submit" className="shrink-0 rounded-lg bg-slate-900 hover:bg-slate-800 px-3.5 py-1.5 text-xs font-bold text-white transition cursor-pointer">
              Verify
            </button>
          </form>
          {scanError && (
            <p role="alert" className="px-2 text-xs font-semibold text-rose-600">{scanError}</p>
          )}
        </div>

        {status === 'loading' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500 shadow-sm">
            <div className="relative mx-auto mb-2.5 h-9 w-9 flex items-center justify-center">
              <div className="absolute inset-0 rounded-lg border-2 border-emerald-200 border-t-emerald-600 animate-spin" />
              <img src="/icons/icon-192.png" alt="" className="h-6 w-6 rounded object-contain" />
            </div>
            Loading bill...
          </div>
        )}

        {status === 'lookup' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm space-y-2.5">
            <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <ShieldIcon />
            </div>
            <h1 className="text-base font-extrabold">Verify a bill</h1>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              Scan the bill QR or enter the Bill ID above.
            </p>
            <button
              type="button"
              onClick={() => { setScanError(''); setScannerOpen(true); }}
              className="mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition cursor-pointer"
            >
              <QrIcon />
              Scan QR Code
            </button>
          </div>
        )}

        {status === 'not-found' && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 shadow-sm space-y-2 text-center">
            <h1 className="text-sm font-extrabold text-rose-800">
              {networkError ? 'Connection error' : 'Bill not found'}
            </h1>
            <p className="text-xs text-rose-700">
              {networkError
                ? `Could not verify ${normalizeBillLookup(billId)}.`
                : `No record matches ${normalizeBillLookup(billId)}.`}
            </p>
            {networkError && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {bill && (status === 'verified' || status === 'tampered' || status === 'unsigned') && (
          <div className="space-y-3">
            {/* Single compact status bar + Print button (no duplicate details grid) */}
            <div className={`rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
              status === 'verified'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : status === 'tampered'
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}>
              <div className="flex items-center gap-2 min-w-0">
                <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full shrink-0 text-white ${
                  status === 'verified' ? 'bg-emerald-600' : status === 'tampered' ? 'bg-rose-600' : 'bg-amber-500'
                }`}>
                  <CheckIcon />
                </span>
                <p className="text-xs font-extrabold break-words">
                  {status === 'verified'
                    ? 'Verified Genuine Bill'
                    : status === 'tampered'
                      ? 'Warning: Data Altered'
                      : 'Unsigned Legacy Bill'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg bg-white hover:bg-slate-50 border border-slate-200 px-3 py-1 text-[11px] font-bold text-slate-700 shadow-sm transition cursor-pointer shrink-0"
              >
                Print / PDF
              </button>
            </div>

            {/* Official Bill Sheet directly */}
            <div id="bill-print-area" ref={qrRef} dangerouslySetInnerHTML={{ __html: sheetHtml }} />
          </div>
        )}
      </main>

      {scannerOpen && (
        <Suspense fallback={null}>
          <QrScanner onScan={handleQrScan} onClose={() => setScannerOpen(false)} />
        </Suspense>
      )}

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3 py-4 sm:px-6 text-[11px] text-slate-500">
          <p>© {CURRENT_YEAR} Denapawna</p>
          <a href="/auth" className="font-semibold hover:text-emerald-700">Sign in</a>
        </div>
      </footer>
    </div>
  );
}
