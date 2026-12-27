/**
 * Shared bill identity, verification fingerprint & formatting helpers.
 * Used by both the dashboard bill modal and the public /bill/:id verification page.
 */

export interface BillItem {
  itemName: string;
  qty: number;
  price: number;
  unit?: string;
  itemId?: string;
  taxRate?: number;
  hsnCode?: string;
}

export interface BillPayment {
  mode: string;
  amount: number;
  date?: string;
  time?: string;
}

export interface BillTransactionLine {
  txId?: string;
  date: string;
  time?: string;
  type: 'in' | 'out';
  amount: number;
  mode: string;
  particulars?: string;
  items?: BillItem[];
  payments?: BillPayment[];
  notes?: string;
}

export interface BillDiscount {
  type: 'flat' | 'percent';
  value: number;
  amount: number;
}

export interface BillSnapshot {
  billId: string;
  type: 'in' | 'out';
  amount: number;
  subtotal?: number;
  discount?: BillDiscount;
  date: string;
  time?: string;
  dateFrom?: string;
  dateTo?: string;
  party: string;
  partyEmail?: string;
  items: BillItem[];
  payments: BillPayment[];
  mode: string;
  notes?: string;
  transactions?: BillTransactionLine[];
  totalIn?: number;
  totalOut?: number;
  netBalance?: number;
  business: { name: string; address: string; phone: string };
  tax: {
    enabled: boolean;
    label: string;
    rate: number;
    mode: string;
    number: string;
    supplyType?: 'intra' | 'inter';
    cgstRate?: number;
    sgstRate?: number;
    igstRate?: number;
  };
  createdAt: string;
}

export interface StoredBillRecord {
  id: string;
  billId: string;
  partyKey?: string;
  bill: BillSnapshot;
  billSig: string;
  createdAt: string;
}

export function isMultiBill(bill: BillSnapshot | null | undefined): boolean {
  return Boolean(bill && Array.isArray(bill.transactions) && bill.transactions.length > 0);
}

export function formatBillDateRange(bill: BillSnapshot): string {
  const from = String(bill?.dateFrom || '').trim();
  const to = String(bill?.dateTo || '').trim();
  if (from && to && from !== to) {
    return `${formatBillDate(from)} – ${formatBillDate(to)}`;
  }
  return formatBillDate(to || from || bill?.date || '');
}

export interface BillVerification {
  status: 'verified' | 'tampered' | 'unsigned';
  code: string;
  signature: string;
}

const BILL_SALT = 'denapawna:bill-verify:v1';

export function escapeHtml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatINR(n: unknown): string {
  return '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export function formatBillDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Date + optional 24h time (HH:mm), for entries that carry a time. */
export function formatBillDateTime(iso: string, time?: string): string {
  const date = formatBillDate(iso);
  const t = /^\d{1,2}:\d{2}$/.test(String(time || '').trim()) ? String(time).trim() : '';
  return t ? `${date}, ${t}` : date;
}

/** Current local time as HH:mm, used as the default for new entries. */
export function nowTimeHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Sort key combining an ISO date with an optional HH:mm time. */
export function dateTimeKey(date?: string, time?: string): string {
  const t = /^\d{1,2}:\d{2}$/.test(String(time || '').trim()) ? String(time).trim().padStart(5, '0') : '00:00';
  return `${String(date || '')}T${t}`;
}

export function amountInWordsINR(num: number): string {
  const n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return 'Zero';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const below100 = (x: number) => x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ' ' + ones[x % 10] : ''}`;
  const below1000 = (x: number) => {
    const h = Math.floor(x / 100);
    const r = x % 100;
    return `${h ? ones[h] + ' Hundred' : ''}${h && r ? ' ' : ''}${r ? below100(r) : ''}`;
  };
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${below1000(crore)} Crore`);
  if (lakh) parts.push(`${below100(lakh)} Lakh`);
  if (thousand) parts.push(`${below100(thousand)} Thousand`);
  if (rest) parts.push(below1000(rest));
  return parts.join(' ').trim();
}

/** Stable public bill ID derived from the transaction id for older (unsigned) bills. */
export function legacyBillId(tx: any): string {
  const raw = String(tx?.billId || tx?.bill?.billId || tx?.id || '');
  const alnum = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `DP-${alnum.slice(-8).padStart(8, '0')}`;
}

export function getBillId(tx: any): string {
  return String(tx?.bill?.billId || tx?.billId || legacyBillId(tx));
}

export function getInvoiceNumber(txOrBill: any): string {
  const id = getBillId(txOrBill);
  return `INV-${id.replace(/^DP-/, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()}`;
}

/** Full absolute URL containing the bill ID, encoded in the QR code. */
export function getBillUrl(billId: string, origin?: string): string {
  const base = (origin || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '');
  return `${base}/bill/${encodeURIComponent(String(billId || '').trim())}`;
}

export function createBillSnapshot(tx: any, state: any): BillSnapshot {
  const billId = getBillId(tx);
  const business = state?.business || {};
  const tax = state?.tax || {};
  const productsList = Array.isArray(state?.products) ? state.products : [];
  const findProdTax = (it: any) => {
    const prod = (it?.itemId ? productsList.find((p: any) => p?.id === it.itemId) : undefined)
      || productsList.find((p: any) => String(p?.name || '').trim().toLowerCase() === String(it?.itemName || '').trim().toLowerCase());
    const itemRate = Number(it?.taxRate);
    const prodRate = Number(prod?.taxRate);
    const taxRate = Number.isFinite(itemRate) && itemRate > 0 ? itemRate : (Number.isFinite(prodRate) && prodRate > 0 ? prodRate : 0);
    const hsnCode = String(it?.hsnCode || prod?.hsnCode || '').trim();
    return { taxRate, hsnCode };
  };
  const itemsList: BillItem[] = Array.isArray(tx?.items) && tx.items.length > 0
    ? tx.items.map((it: any) => {
        const { taxRate, hsnCode } = findProdTax(it);
        return {
          itemName: String(it.itemName ?? ''),
          qty: Number(it.qty || 0),
          price: Number(it.price || 0),
          unit: it.unit ? String(it.unit) : '',
          ...(it.itemId ? { itemId: String(it.itemId) } : {}),
          ...(taxRate > 0 ? { taxRate } : {}),
          ...(hsnCode ? { hsnCode } : {}),
        };
      })
    : (tx?.itemName
        ? (() => {
            const { taxRate, hsnCode } = findProdTax(tx);
            return [{
              itemName: String(tx.itemName),
              qty: Number(tx.itemQty) || 1,
              price: Number(tx.amount || 0) / (Number(tx.itemQty) || 1),
              ...(taxRate > 0 ? { taxRate } : {}),
              ...(hsnCode ? { hsnCode } : {}),
            }];
          })()
        : []);
  const payments: BillPayment[] = Array.isArray(tx?.payments) && tx.payments.length > 0
    ? tx.payments.filter((p: any) => Number(p.amount) > 0).map((p: any) => ({
        mode: String(p.mode ?? ''),
        amount: Number(p.amount || 0),
        ...(p.date ? { date: String(p.date) } : {}),
        ...(p.time ? { time: String(p.time) } : {}),
      }))
    : [{ mode: String(tx?.mode || 'Cash'), amount: Number(tx?.amount || 0) }];

  return {
    billId,
    type: tx?.type === 'in' ? 'in' : 'out',
    amount: Number(tx?.amount || 0),
    ...(tx?.subtotal !== undefined ? { subtotal: Number(tx.subtotal || 0) } : {}),
    ...(tx?.discount && Number(tx.discount.amount) > 0
      ? { discount: { type: tx.discount.type === 'percent' ? 'percent' : 'flat', value: Number(tx.discount.value || 0), amount: Number(tx.discount.amount || 0) } }
      : {}),
    date: String(tx?.date || ''),
    ...(tx?.time ? { time: String(tx.time) } : {}),
    party: String(tx?.party || ''),
    partyEmail: tx?.partyEmail ? String(tx.partyEmail) : '',
    items: itemsList,
    payments,
    mode: String(tx?.mode || ''),
    notes: tx?.notes ? String(tx.notes) : '',
    business: {
      name: String(business.name || 'Denapawna'),
      address: String(business.address || ''),
      phone: String(business.phone || ''),
    },
    tax: {
      enabled: Boolean(tax.enabled),
      label: String(tax.label || 'GST'),
      rate: Number(tax.rate || 0),
      mode: String(tax.mode || 'exclusive'),
      number: String(tax.number || ''),
      supplyType: tax.supplyType === 'inter' ? 'inter' : 'intra',
      ...(tax.cgstRate !== undefined ? { cgstRate: Number(tax.cgstRate || 0) } : {}),
      ...(tax.sgstRate !== undefined ? { sgstRate: Number(tax.sgstRate || 0) } : {}),
      ...(tax.igstRate !== undefined ? { igstRate: Number(tax.igstRate || 0) } : {}),
    },
    createdAt: String(tx?.createdAt || new Date().toISOString()),
  };
}

function generateMultiBillId(seed?: string): string {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    globalThis.crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    return `DP-${hex}`;
  }
  const alnum = String(seed || Date.now().toString(36)).replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `DP-${alnum.slice(-10).padStart(10, '0')}`;
}

export function createMultiBillSnapshot(
  txs: any[],
  state: any,
  opts?: { billId?: string; notes?: string; party?: string; partyEmail?: string },
): BillSnapshot {
  const sorted = [...txs].filter(Boolean).sort((a, b) => {
    const ka = dateTimeKey(a?.date, a?.time);
    const kb = dateTimeKey(b?.date, b?.time);
    if (ka !== kb) return ka.localeCompare(kb);
    return String(a?.createdAt || '').localeCompare(String(b?.createdAt || ''));
  });
  const business = state?.business || {};
  const tax = state?.tax || {};
  const createdAt = new Date().toISOString();
  const billId = opts?.billId || generateMultiBillId(`${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`);

  let totalIn = 0;
  let totalOut = 0;
  const allItems: BillItem[] = [];
  const paymentMap = new Map<string, number>();

  const lines: BillTransactionLine[] = sorted.map((tx: any) => {
    const type: 'in' | 'out' = tx?.type === 'in' ? 'in' : 'out';
    const amount = Number(tx?.amount || 0);
    if (type === 'in') totalIn += amount;
    else totalOut += amount;

    const items: BillItem[] = Array.isArray(tx?.items) && tx.items.length > 0
      ? tx.items.map((it: any) => ({
          itemName: String(it.itemName ?? ''),
          qty: Number(it.qty || 0),
          price: Number(it.price || 0),
          unit: it.unit ? String(it.unit) : '',
        }))
      : (tx?.itemName
          ? [{ itemName: String(tx.itemName), qty: Number(tx.itemQty) || 1, price: amount / (Number(tx.itemQty) || 1) }]
          : []);
    items.forEach((it) => allItems.push(it));

    const payments: BillPayment[] = Array.isArray(tx?.payments) && tx.payments.length > 0
      ? tx.payments.filter((p: any) => Number(p.amount) > 0).map((p: any) => ({
          mode: String(p.mode ?? ''),
          amount: Number(p.amount || 0),
          ...(p.date ? { date: String(p.date) } : {}),
          ...(p.time ? { time: String(p.time) } : {}),
        }))
      : [{ mode: String(tx?.mode || 'Cash'), amount }];
    payments.forEach((p) => {
      const m = p.mode || 'Cash';
      paymentMap.set(m, (paymentMap.get(m) || 0) + p.amount);
    });

    const particulars = items.length > 0
      ? items.map((it) => `${it.itemName}${it.qty ? ` × ${it.qty}` : ''}`).join(', ')
      : (tx?.isDueSettlement
          ? (tx?.settlementKind === 'collect' ? 'Due Collected' : tx?.settlementKind === 'pay' ? 'Due Paid' : 'Due Settlement')
          : (type === 'in' ? 'Purchase' : 'Sell'));

    return {
      txId: tx?.id ? String(tx.id) : '',
      date: String(tx?.date || ''),
      ...(tx?.time ? { time: String(tx.time) } : {}),
      type,
      amount,
      mode: String(tx?.mode || payments.map((p) => p.mode).join(', ') || 'Cash'),
      particulars,
      items,
      payments,
      notes: tx?.notes ? String(tx.notes) : '',
    };
  });

  const round2 = (n: number) => Math.round(n * 100) / 100;
  totalIn = round2(totalIn);
  totalOut = round2(totalOut);
  const netBalance = round2(totalOut - totalIn);
  const isMixed = totalIn > 0 && totalOut > 0;
  const dates = lines.map((l) => l.date).filter(Boolean).sort();
  const dateFrom = dates[0] || createdAt.slice(0, 10);
  const dateTo = dates[dates.length - 1] || dateFrom;
  const payments: BillPayment[] = Array.from(paymentMap.entries()).map(([mode, amount]) => ({
    mode,
    amount: round2(amount),
  }));
  const firstParty = sorted[0]?.party || '';
  const firstEmail = sorted.find((t) => t?.partyEmail)?.partyEmail || '';

  return {
    billId,
    type: totalIn >= totalOut ? 'in' : 'out',
    amount: isMixed ? Math.abs(netBalance) : (totalIn > 0 ? totalIn : totalOut),
    date: dateTo,
    ...(sorted[sorted.length - 1]?.time ? { time: String(sorted[sorted.length - 1].time) } : {}),
    dateFrom,
    dateTo,
    party: String(opts?.party || firstParty || 'Party'),
    partyEmail: String(opts?.partyEmail || firstEmail || ''),
    items: allItems,
    payments,
    mode: payments.map((p) => p.mode).join(', ') || 'Cash',
    notes: opts?.notes ? String(opts.notes).trim() : '',
    transactions: lines,
    totalIn,
    totalOut,
    netBalance,
    business: {
      name: String(business.name || 'Denapawna'),
      address: String(business.address || ''),
      phone: String(business.phone || ''),
    },
    tax: {
      enabled: Boolean(tax.enabled),
      label: String(tax.label || 'GST'),
      rate: Number(tax.rate || 0),
      mode: String(tax.mode || 'exclusive'),
      number: String(tax.number || ''),
      supplyType: tax.supplyType === 'inter' ? 'inter' : 'intra',
      ...(tax.cgstRate !== undefined ? { cgstRate: Number(tax.cgstRate || 0) } : {}),
      ...(tax.sgstRate !== undefined ? { sgstRate: Number(tax.sgstRate || 0) } : {}),
      ...(tax.igstRate !== undefined ? { igstRate: Number(tax.igstRate || 0) } : {}),
    },
    createdAt,
  };
}

export function createMultiBillRecord(
  txs: any[],
  state: any,
  opts?: { partyKey?: string; notes?: string; party?: string; partyEmail?: string },
): StoredBillRecord {
  const bill = createMultiBillSnapshot(txs, state, opts);
  const billSig = computeBillSignature(bill);
  return {
    id: `mb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    billId: bill.billId,
    partyKey: opts?.partyKey || '',
    bill,
    billSig,
    createdAt: bill.createdAt,
  };
}

function stableStringify(value: any): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

const rotr = (x: number, n: number) => ((x >>> n) | (x << (32 - n))) >>> 0;

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

/** Pure-JS SHA-256 so signatures work identically on https and plain-http LAN origins. */
export function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, '0')).join('');
}

export function computeBillSignature(snapshot: BillSnapshot): string {
  return sha256Hex(`${BILL_SALT}|${stableStringify(snapshot)}`);
}

/** Short human-comparable code printed on the bill and shown on the verification page. */
export function verificationCode(signature: string): string {
  const s = String(signature || '').toUpperCase().replace(/[^0-9A-F]/g, '');
  if (s.length < 8) return '—';
  return `${s.slice(0, 4)}-${s.slice(4, 8)}`;
}

/** Attaches a frozen bill snapshot + signature to a transaction (for new or legacy bills). Returns true when changed. */
export function ensureBillRecord(tx: any, state: any): boolean {
  if (!tx) return false;
  if (tx.bill && tx.billSig && tx.bill.billId === getBillId(tx)) return false;
  if (!tx.createdAt) tx.createdAt = new Date().toISOString();
  tx.billId = getBillId(tx);
  tx.bill = createBillSnapshot(tx, state);
  tx.billSig = computeBillSignature(tx.bill);
  return true;
}

export function verifyBillSnapshot(bill: BillSnapshot | undefined, signature: string | undefined): BillVerification {
  const sig = String(signature || '');
  if (!bill || !sig) {
    return { status: 'unsigned', code: '—', signature: '' };
  }
  const expected = computeBillSignature(bill);
  const valid = expected === sig;
  return {
    status: valid ? 'verified' : 'tampered',
    code: verificationCode(sig),
    signature: sig,
  };
}

export function verifyBillRecord(tx: any): BillVerification {
  return verifyBillSnapshot(tx?.bill, tx?.billSig);
}

/** Resolves a bill ID from a bare ID, invoice number, /bill/:id path, or full verification URL. */
export function normalizeBillLookup(input: string): string {
  let raw = String(input || '').trim();
  if (!raw) return '';
  try {
    if (/^https?:\/\//i.test(raw)) {
      const url = new URL(raw);
      raw = decodeURIComponent(url.pathname.replace(/^\/bill\/?/, '') || url.searchParams.get('id') || '');
    }
  } catch {}
  raw = raw.replace(/^\/bill\/?/, '').split(/[/?#]/)[0].trim().toUpperCase();
  return raw;
}

export function findTransactionByBillId(state: any, input: string): any | null {
  const query = normalizeBillLookup(input);
  if (!query || !Array.isArray(state?.transactions)) return null;
  const candidates = state.transactions;
  return (
    candidates.find((t: any) => getBillId(t).toUpperCase() === query) ||
    candidates.find((t: any) => String(t?.billId || '').toUpperCase() === query) ||
    candidates.find((t: any) => String(t?.id || '').toUpperCase() === query) ||
    candidates.find((t: any) => getInvoiceNumber(t).toUpperCase() === query) ||
    candidates.find((t: any) => legacyBillId(t).toUpperCase() === query) ||
    null
  );
}

export function findBillRecordById(
  state: any,
  input: string,
): { bill: BillSnapshot; billSig: string; record: any; isMulti: boolean } | null {
  const query = normalizeBillLookup(input);
  if (!query) return null;
  const savedBills = Array.isArray(state?.bills) ? state.bills : [];
  const multiHit =
    savedBills.find((b: any) => String(b?.billId || b?.bill?.billId || '').toUpperCase() === query) ||
    savedBills.find((b: any) => String(b?.id || '').toUpperCase() === query) ||
    savedBills.find((b: any) => b?.bill && getInvoiceNumber(b.bill).toUpperCase() === query);
  if (multiHit?.bill) {
    return { bill: multiHit.bill, billSig: String(multiHit.billSig || ''), record: multiHit, isMulti: true };
  }
  const tx = findTransactionByBillId(state, input);
  if (tx?.bill) {
    return { bill: tx.bill, billSig: String(tx.billSig || ''), record: tx, isMulti: false };
  }
  return null;
}
