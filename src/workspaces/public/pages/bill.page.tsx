import { useEffect, useRef, useState } from 'react';
import { fetchPublicBillFromCloud, isSupabaseConfigured } from '../../../lib/supabase';
import {
  findBillRecordById,
  formatBillDateRange,
  formatINR,
  getBillUrl,
  getInvoiceNumber,
  isMultiBill,
  normalizeBillLookup,
  verifyBillSnapshot,
} from '../../../lib/bills';
import { getBillTotals, renderBillSheetHtml } from '../../../lib/billHtml';
import { mountBillQr } from '../../../lib/billQr';
import QrScanner from '../../../components/QrScanner';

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
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
    </svg>
  );
}

function QrIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3zM20 14v3M17 20h4M14 20h1" />
    </svg>
  );
}

export default function BillPage({ billId }: { billId: string }) {
  const [state, setState] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState<'cloud' | 'local'>('local');
  const [networkError, setNetworkError] = useState(false);
  const [lookup, setLookup] = useState(normalizeBillLookup(billId));
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanError, setScanError] = useState('');
  const qrRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let loaded: any = null;
      let from: 'cloud' | 'local' = 'local';
      if (isSupabaseConfigured() && billId) {
        try {
          const remote = await fetchPublicBillFromCloud(billId);
          if (remote?.bill && remote?.billSig) {
            loaded = {
              bills: [{ id: remote.billId, billId: remote.billId, bill: remote.bill, billSig: remote.billSig }],
              transactions: [],
            };
            from = 'cloud';
          }
        } catch (err) {
          console.warn('Could not load cloud bill:', err);
          if (!cancelled) setNetworkError(true);
        }
      }
      if (!loaded) loaded = readLocalState();
      if (cancelled) return;
      setState(loaded || {});
      setSource(from);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [billId]);

  const found = !loading && billId ? findBillRecordById(state, billId) : null;
  const bill = found?.bill;
  const verification = found ? verifyBillSnapshot(found.bill, found.billSig) : null;
  const fullUrl = bill ? getBillUrl(bill.billId) : '';
  const sheetHtml = bill && verification
    ? renderBillSheetHtml(bill, { verifyCode: verification.code, fullUrl })
    : '';

  useEffect(() => {
    if (!sheetHtml) return;
    const el = qrRef.current?.querySelector('#bill-qr') as HTMLElement | null;
    const cleanup = mountBillQr(el, fullUrl, 112);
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
      setScanError('That QR code does not contain a Denapawna bill link or Bill ID.');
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

  const { grandTotal, isMixed } = bill ? getBillTotals(bill) : { grandTotal: 0, isMixed: false };
  const multi = isMultiBill(bill);
  const hasDateRange = multi && bill?.dateFrom && bill?.dateTo && bill.dateFrom !== bill.dateTo;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <a href="/" className="flex items-center">
            <img src="/logo-banner.webp" alt="Denapawna" className="h-9 w-auto object-contain" />
          </a>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 border border-emerald-200">
            <ShieldIcon />
            Bill Verification
          </span>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8 space-y-5">
        <div className="space-y-2">
          <form onSubmit={goToBill} className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={lookup}
              onChange={(e) => { setLookup(e.target.value); setScanError(''); }}
              placeholder="Enter Bill ID, invoice number, or paste verification link"
              aria-label="Bill ID or verification link"
              className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
            <button type="submit" className="shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition">
              Verify Bill
            </button>
          </form>
          {scanError && (
            <p role="alert" className="px-3 text-xs font-semibold text-rose-600">{scanError}</p>
          )}
        </div>

        {status === 'loading' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
            <div className="relative mx-auto mb-3 h-10 w-10 flex items-center justify-center">
              <div className="absolute inset-0 rounded-xl border-2 border-emerald-200 border-t-emerald-600 animate-spin" />
              <img src="/icons/icon-192.png" alt="" className="h-7 w-7 rounded-lg object-contain" />
            </div>
            Checking bill authenticity...
          </div>
        )}

        {status === 'lookup' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-2">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <ShieldIcon />
            </div>
            <h1 className="text-lg font-extrabold">Check if a bill is genuine</h1>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-6">
              Scan the QR code on a Denapawna bill, or enter its Bill ID above to view the official record and verify its details. No sign-in required.
            </p>
            <button
              type="button"
              onClick={() => { setScanError(''); setScannerOpen(true); }}
              className="mt-3 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition cursor-pointer"
            >
              <QrIcon />
              Scan QR Code
            </button>
          </div>
        )}

        {status === 'not-found' && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 shadow-sm space-y-2">
            <h1 className="text-base font-extrabold text-rose-800">
              {networkError ? 'Verification server unreachable' : 'Bill not found'}
            </h1>
            <p className="text-sm text-rose-700 leading-6">
              {networkError ? (
                <>Could not reach the server to verify <span className="font-mono font-bold">{normalizeBillLookup(billId)}</span>. Check your connection and try again.</>
              ) : (
                <>No bill matches <span className="font-mono font-bold">{normalizeBillLookup(billId)}</span>. Check the ID or QR link, and make sure the bill has been synced by the business.</>
              )}
            </p>
            {networkError && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-2 inline-flex items-center px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {bill && verification && (status === 'verified' || status === 'tampered' || status === 'unsigned') && (
          <>
            <section
              className={`rounded-2xl border p-5 shadow-sm space-y-3 ${
                status === 'verified'
                  ? 'border-emerald-200 bg-emerald-50/80'
                  : status === 'tampered'
                    ? 'border-rose-200 bg-rose-50'
                    : 'border-amber-200 bg-amber-50'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className={`mt-0.5 inline-flex h-9 w-9 items-center justify-center rounded-xl shrink-0 ${
                  status === 'verified' ? 'bg-emerald-600 text-white' : status === 'tampered' ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'
                }`}>
                  <CheckIcon />
                </div>
                <div className="min-w-0 flex-1">
                  <h1 className={`text-base font-extrabold ${
                    status === 'verified' ? 'text-emerald-900' : status === 'tampered' ? 'text-rose-900' : 'text-amber-900'
                  }`}>
                    {status === 'verified' ? 'Genuine Bill — Verified' : status === 'tampered' ? 'Verification Failed — Data Altered' : 'Legacy Bill — Not Digitally Signed'}
                  </h1>
                  <p className={`text-xs mt-0.5 leading-5 ${
                    status === 'verified' ? 'text-emerald-800' : status === 'tampered' ? 'text-rose-800' : 'text-amber-800'
                  }`}>
                    {status === 'verified'
                      ? 'This bill matches the official Denapawna record. Compare the ID, verify code, amount, date and party below with your paper bill.'
                      : status === 'tampered'
                        ? 'The stored bill data does not match its official signature. Do not accept this bill.'
                        : 'This bill was created before digital signatures were enabled. Confirm the ID and details manually.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                {[
                  ['Bill ID', bill.billId],
                  ['Verify Code', verification.code],
                  ['Invoice No.', `#${getInvoiceNumber(bill)}`],
                  [isMixed ? 'Net Amount' : 'Amount', formatINR(grandTotal)],
                  [hasDateRange ? 'Period' : 'Date', formatBillDateRange(bill)],
                  ...(multi ? [['Transactions', `${bill.transactions?.length || 0} entries`]] : []),
                  ['Party', bill.party],
                  ['Business', bill.business?.name || 'Denapawna'],
                  ['Record Source', source === 'cloud' ? 'Denapawna Cloud' : 'This device only'],
                  ['Status', status === 'verified' ? 'Genuine ✓' : status === 'tampered' ? 'Altered ⚠' : 'Unsigned'],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-white/80 border border-slate-200/70 px-3 py-2 min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
                    <p className="text-xs font-extrabold text-slate-900 break-words" title={String(value)}>{value}</p>
                  </div>
                ))}
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h2 className="text-sm font-extrabold text-slate-700">Official Bill Record</h2>
              <button type="button" onClick={() => window.print()} className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 shadow-sm transition">
                Print / Save PDF
              </button>
            </div>

            <div id="bill-print-area" ref={qrRef} dangerouslySetInnerHTML={{ __html: sheetHtml }} />

            <p className="text-center text-[11px] text-slate-400">
              Need to check another bill? Enter its ID above. <a href="/dashboard" className="text-emerald-700 font-semibold hover:underline">Open Dashboard</a>
            </p>
          </>
        )}
      </main>

      {scannerOpen && <QrScanner onScan={handleQrScan} onClose={() => setScannerOpen(false)} />}

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-5 sm:px-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">© {new Date().getFullYear()} Denapawna. Simple digital khata &amp; inventory.</p>
          <div className="flex items-center gap-4 text-xs text-slate-500">
            <a href="/about" className="hover:text-emerald-700">About</a>
            <a href="/auth" className="hover:text-emerald-700">Sign in</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
