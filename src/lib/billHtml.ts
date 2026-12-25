import { amountInWordsINR, escapeHtml, formatBillDate, formatBillDateRange, formatINR, getInvoiceNumber, isMultiBill, type BillSnapshot } from './bills';

export interface BillSheetOptions {
  verifyCode: string;
  fullUrl: string;
}

export function getBillTotals(bill: BillSnapshot) {
  const multi = isMultiBill(bill);
  const totalIn = Number(bill.totalIn || 0);
  const totalOut = Number(bill.totalOut || 0);
  const netBalance = Number(bill.netBalance ?? (totalOut - totalIn));
  const isMixed = multi && totalIn > 0 && totalOut > 0;
  if (isMixed) {
    const absNet = Math.abs(netBalance);
    return { subtotal: absNet, grandTotal: absNet, taxHtml: '', isMixed: true, totalIn, totalOut, netBalance };
  }
  const subtotal = Number(bill.amount || 0);
  const tax = bill.tax || { enabled: false, label: 'GST', rate: 0, mode: 'exclusive', number: '' };
  const taxRate = Number(tax.rate || 0);
  let grandTotal = subtotal;
  let taxHtml = '';
  if (tax.enabled && taxRate > 0) {
    if (tax.mode === 'exclusive') {
      const taxAmt = subtotal * (taxRate / 100);
      grandTotal = subtotal + taxAmt;
      taxHtml = `<div class="flex justify-between text-slate-600 dark:text-slate-300"><span>${escapeHtml(tax.label)} (${taxRate}%)</span><span class="font-semibold">${formatINR(taxAmt)}</span></div>`;
    } else {
      const taxAmt = subtotal - (subtotal / (1 + taxRate / 100));
      taxHtml = `<div class="flex justify-between text-slate-500"><span>Includes ${escapeHtml(tax.label)} (${taxRate}%)</span><span>${formatINR(taxAmt)}</span></div>`;
    }
  }
  return { subtotal, grandTotal, taxHtml, isMixed: false, totalIn, totalOut, netBalance };
}

function buildPaymentsSectionHtml(
  bill: BillSnapshot,
  grandTotal: number,
  theme: { borderCls: string; headBgCls: string; headTextCls: string },
): string {
  const rawPayments = Array.isArray(bill.payments)
    ? bill.payments.filter((p) => Number(p.amount) > 0).map((p) => ({
        date: String(p.date || bill.date || ''),
        mode: String(p.mode || bill.mode || 'Cash'),
        amount: Number(p.amount || 0),
      }))
    : [];
  const paymentsList = rawPayments.length > 0
    ? rawPayments
    : [{
        date: String(bill.date || ''),
        mode: String(bill.mode || 'Cash'),
        amount: grandTotal,
      }];
  const isCreditMode = (mode: string) => String(mode || '').trim().toLowerCase() === 'credit';
  const totalPaid = paymentsList.reduce((s, p) => s + (isCreditMode(p.mode) ? 0 : p.amount), 0);
  const totalCredit = paymentsList.reduce((s, p) => s + (isCreditMode(p.mode) ? p.amount : 0), 0);
  const rowsHtml = paymentsList.map((p, idx) => {
    const isCredit = isCreditMode(p.mode);
    return `
    <tr class="${idx % 2 === 1 ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''} border-t border-slate-100 dark:border-slate-800">
      <td class="py-1.5 pl-3 pr-2 text-slate-600 dark:text-slate-300 whitespace-nowrap font-medium">${p.date ? escapeHtml(formatBillDate(p.date)) : '—'}</td>
      <td class="py-1.5 px-2 font-bold ${isCredit ? 'text-amber-700 dark:text-amber-400' : 'text-slate-800 dark:text-slate-100'}">${escapeHtml(p.mode)}${isCredit ? ' <span class="text-[9px] font-semibold uppercase tracking-wider opacity-80">(Due)</span>' : ''}</td>
      <td class="py-1.5 pl-2 pr-3 text-right font-extrabold ${isCredit ? 'text-amber-700 dark:text-amber-400' : 'text-slate-900 dark:text-white'} whitespace-nowrap">${formatINR(p.amount)}</td>
    </tr>`;
  }).join('');
  return `
    <div class="rounded-xl border ${theme.borderCls} overflow-hidden">
      <div class="px-3 py-1.5 ${theme.headBgCls} flex flex-wrap items-center justify-between gap-2">
        <p class="text-[10px] font-extrabold uppercase tracking-wider ${theme.headTextCls}">Payments (${paymentsList.length})</p>
        <div class="flex items-center gap-2 text-[10px] font-extrabold ${theme.headTextCls}">
          ${totalPaid > 0 ? `<span>Paid: ${formatINR(totalPaid)}</span>` : ''}
          ${totalCredit > 0 ? `<span class="text-amber-700 dark:text-amber-400">Due: ${formatINR(totalCredit)}</span>` : ''}
        </div>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-[11px]">
          <thead class="bg-slate-50/80 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800">
            <tr class="text-[9px] font-bold uppercase tracking-wider text-slate-400">
              <th class="py-1 pl-3 pr-2 text-left">Date</th>
              <th class="py-1 px-2 text-left">Mode</th>
              <th class="py-1 pl-2 pr-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>`;
}

function buildAmountWords(grandTotal: number): string {
  const paise = Math.round((grandTotal - Math.floor(grandTotal)) * 100);
  return `Rupees ${amountInWordsINR(grandTotal)}${paise > 0 ? ` and ${amountInWordsINR(paise)} Paise` : ''} Only`;
}

function buildItemsTableHtml(
  bill: BillSnapshot,
  opts: {
    multi: boolean;
    isIn: boolean;
    headBgCls: string;
    headTextCls: string;
    itemLabel: string;
    rateLabel: string;
    emptyLabel: string;
    formattedDate: string;
    hasDateRange: boolean;
    subtotal: number;
  },
): string {
  const itemsList = Array.isArray(bill.items) && bill.items.length > 0 ? bill.items : [];
  const totalQty = itemsList.reduce((s, it) => s + Number(it.qty || 0), 0);

  if (opts.multi) {
    const txLines = bill.transactions || [];
    const txRows = txLines.map((ln, idx) => {
      const lnIn = ln.type === 'in';
      const detailTitle = ln.particulars || (lnIn ? 'Purchase' : 'Sell');
      const itemsSub = Array.isArray(ln.items) && ln.items.length > 1
        ? `<p class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">${ln.items.map((it) => `${escapeHtml(it.itemName)} × ${Number(it.qty || 0)} (${formatINR(Number(it.price || 0) * Number(it.qty || 0))})`).join(' • ')}</p>`
        : '';
      const noteSub = ln.notes
        ? `<p class="text-[10px] text-amber-700 dark:text-amber-300 mt-0.5 leading-snug">Note: ${escapeHtml(ln.notes)}</p>`
        : '';
      return `<tr class="${idx % 2 === 1 ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''} border-t border-slate-100 dark:border-slate-800 align-top">
        <td class="py-2.5 pl-2.5 pr-1.5 whitespace-nowrap font-semibold text-slate-700 dark:text-slate-200">${escapeHtml(formatBillDate(ln.date))}</td>
        <td class="py-2.5 pr-2 min-w-0">
          <span class="font-semibold text-slate-800 dark:text-slate-100">${escapeHtml(detailTitle)}</span>
          ${itemsSub}
          ${noteSub}
        </td>
        <td class="py-2.5 px-1.5 text-center text-slate-600 dark:text-slate-300 whitespace-nowrap">${escapeHtml(ln.mode || 'Cash')}</td>
        <td class="py-2.5 pl-2 pr-2.5 text-right font-bold whitespace-nowrap text-slate-900 dark:text-white">${formatINR(ln.amount)}</td>
      </tr>`;
    }).join('');
    return `
      <table class="w-full text-xs">
        <thead class="${opts.headBgCls}">
          <tr class="text-[10px] font-extrabold uppercase tracking-wider ${opts.headTextCls}">
            <th class="py-2 pl-2.5 pr-1.5 text-left">Date</th>
            <th class="py-2 pr-2 text-left">Details</th>
            <th class="py-2 px-1.5 text-center">Mode</th>
            <th class="py-2 pl-2 pr-2.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>${txRows}</tbody>
        <tfoot class="bg-slate-50/80 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-500">
          <tr>
            <td class="py-1.5 pl-2.5 pr-2" colspan="2">${txLines.length} ${txLines.length === 1 ? 'entry' : 'entries'}${opts.hasDateRange ? ` • ${escapeHtml(opts.formattedDate)}` : ''}</td>
            <td class="py-1.5 px-1.5 text-center">${totalQty > 0 ? `Qty: ${totalQty}` : ''}</td>
            <td class="py-1.5 pl-2 pr-2.5 text-right"></td>
          </tr>
        </tfoot>
      </table>`;
  }

  const itemsRows = itemsList.length > 0
    ? itemsList.map((it, idx) => {
        const qty = Number(it.qty || 0);
        const rate = Number(it.price || 0);
        return `<tr class="${idx % 2 === 1 ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''} border-t border-slate-100 dark:border-slate-800">
          <td class="py-2.5 pl-2.5 pr-1 text-slate-400 font-semibold">${idx + 1}</td>
          <td class="py-2.5 pr-2 font-semibold text-slate-800 dark:text-slate-100">${escapeHtml(it.itemName)}</td>
          <td class="py-2.5 px-1.5 text-center text-slate-600 dark:text-slate-300 whitespace-nowrap">${qty}${it.unit ? ` <span class="text-[10px] text-slate-400">${escapeHtml(it.unit)}</span>` : ''}</td>
          <td class="py-2.5 px-1.5 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">${formatINR(rate)}</td>
          <td class="py-2.5 pl-2 pr-2.5 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">${formatINR(rate * qty)}</td>
        </tr>`;
      }).join('')
    : `<tr class="border-t border-slate-100 dark:border-slate-800">
        <td class="py-2.5 pl-2.5 pr-1 text-slate-400 font-semibold">1</td>
        <td class="py-2.5 pr-2 font-semibold text-slate-700 dark:text-slate-200" colspan="3">${escapeHtml(opts.emptyLabel)}</td>
        <td class="py-2.5 pl-2 pr-2.5 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">${formatINR(opts.subtotal)}</td>
      </tr>`;

  return `
    <table class="w-full text-xs">
      <thead class="${opts.headBgCls}">
        <tr class="text-[10px] font-extrabold uppercase tracking-wider ${opts.headTextCls}">
          <th class="py-2 pl-2.5 pr-1 text-left w-7">#</th>
          <th class="py-2 pr-2 text-left">${opts.itemLabel}</th>
          <th class="py-2 px-1.5 text-center">Qty</th>
          <th class="py-2 px-1.5 text-right">${opts.rateLabel}</th>
          <th class="py-2 pl-2 pr-2.5 text-right">Amount</th>
        </tr>
      </thead>
      <tbody>${itemsRows}</tbody>
      ${itemsList.length > 0 ? `<tfoot class="bg-slate-50/80 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-500">
        <tr>
          <td class="py-1.5 pl-2.5 pr-2" colspan="2">${itemsList.length} ${itemsList.length === 1 ? 'item' : 'items'}</td>
          <td class="py-1.5 px-1.5 text-center">Total Qty: ${totalQty}</td>
          <td class="py-1.5 pl-2 pr-2.5 text-right" colspan="2"></td>
        </tr>
      </tfoot>` : ''}
    </table>`;
}

/** Dedicated Purchase (Stock In) Bill UI — rose voucher theme, Supplier-first layout. */
function renderPurchaseBillSheetHtml(bill: BillSnapshot, opts: BillSheetOptions): string {
  const multi = isMultiBill(bill);
  const tax = bill.tax || { enabled: false, label: 'GST', rate: 0, mode: 'exclusive', number: '' };
  const { subtotal, grandTotal, taxHtml } = getBillTotals(bill);
  const docTitle = multi
    ? (tax.enabled ? 'PURCHASE TAX INVOICE' : 'COMBINED PURCHASE BILL')
    : (tax.enabled ? 'PURCHASE TAX INVOICE' : 'PURCHASE BILL');
  const invNo = getInvoiceNumber(bill);
  const hasDateRange = multi && bill.dateFrom && bill.dateTo && bill.dateFrom !== bill.dateTo;
  const formattedDate = multi ? formatBillDateRange(bill) : formatBillDate(bill.date);
  const paymentsSectionHtml = buildPaymentsSectionHtml(bill, grandTotal, {
    borderCls: 'border-rose-200/80 dark:border-rose-900/50',
    headBgCls: 'bg-rose-50/80 dark:bg-rose-950/30',
    headTextCls: 'text-rose-700 dark:text-rose-300',
  });
  const wordsText = buildAmountWords(grandTotal);
  const discAmt = Number(bill.discount?.amount || 0);
  const rawSubtotal = bill.subtotal !== undefined && Number(bill.subtotal) > 0 ? Number(bill.subtotal) : (subtotal + discAmt);

  const tableHtml = buildItemsTableHtml(bill, {
    multi,
    isIn: true,
    headBgCls: 'bg-rose-50/80 dark:bg-rose-950/30',
    headTextCls: 'text-rose-700 dark:text-rose-300',
    itemLabel: 'Item Purchased',
    rateLabel: 'Buy Rate',
    emptyLabel: 'General Purchase / Stock In',
    formattedDate,
    hasDateRange,
    subtotal,
  });

  const discountHtml = discAmt > 0
    ? `<div class="flex justify-between text-amber-700 dark:text-amber-400 px-1">
        <span>Discount${bill.discount?.type === 'percent' ? ` (${bill.discount.value}%)` : ''}</span>
        <span class="font-semibold">-${formatINR(discAmt)}</span>
      </div>`
    : '';

  return `
    <div class="bill-sheet rounded-2xl border-2 border-rose-200 dark:border-rose-900/70 overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
      <div class="px-4 sm:px-5 py-3 bg-gradient-to-r from-rose-600 to-pink-600 text-white flex items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="text-[10px] font-extrabold uppercase tracking-[0.18em] text-rose-100">${docTitle}</p>
          <p class="text-sm font-mono font-extrabold leading-tight">#${escapeHtml(invNo)}</p>
        </div>
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[10px] font-extrabold uppercase tracking-wider shrink-0">
          <span class="w-1.5 h-1.5 rounded-full bg-rose-200"></span>
          ${multi ? `Purchase • ${bill.transactions?.length || 0} txns` : 'Purchase • Stock In'}
        </span>
      </div>

      <div class="bill-pad p-4 sm:p-5 space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/50 space-y-0.5 min-w-0">
            <p class="text-[10px] font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300">Purchased From (Supplier)</p>
            <p class="text-sm font-extrabold text-slate-900 dark:text-white break-words">${escapeHtml(bill.party)}</p>
            ${bill.partyEmail ? `<p class="text-[10px] text-slate-600 dark:text-slate-400 break-words">${escapeHtml(bill.partyEmail)}</p>` : ''}
          </div>
          <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 space-y-0.5 min-w-0 sm:text-right">
            <p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Purchased By</p>
            <h4 class="text-sm font-extrabold text-slate-900 dark:text-white break-words">${escapeHtml(bill.business?.name || 'Denapawna')}</h4>
            ${bill.business?.address ? `<p class="text-[10px] text-slate-500 dark:text-slate-400 break-words">${escapeHtml(bill.business.address)}</p>` : ''}
            ${bill.business?.phone ? `<p class="text-[10px] text-slate-500 dark:text-slate-400">${escapeHtml(bill.business.phone)}</p>` : ''}
            ${tax.enabled && tax.number ? `<p class="inline-block mt-1 px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[9px] font-mono font-bold text-slate-600 dark:text-slate-300">GSTIN: ${escapeHtml(tax.number)}</p>` : ''}
          </div>
        </div>

        <div class="px-3.5 py-2.5 rounded-xl border border-dashed border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 flex items-center justify-between gap-2">
          <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">${hasDateRange ? 'Purchase Period' : 'Purchase Date'}</p>
          <p class="text-xs font-extrabold text-slate-800 dark:text-slate-100">${escapeHtml(formattedDate)}</p>
        </div>

        ${paymentsSectionHtml}

        <div class="rounded-xl border border-rose-200/80 dark:border-rose-900/50 overflow-hidden">
          <div class="overflow-x-auto">${tableHtml}</div>
        </div>

        <div class="bill-no-break grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
          <div class="space-y-2 order-2 sm:order-1">
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <p class="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Amount in Words</p>
              <p class="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-snug mt-0.5">${escapeHtml(wordsText)}</p>
            </div>
            ${bill.notes ? `<div class="p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40 text-[11px] text-slate-700 dark:text-slate-200"><span class="font-extrabold text-amber-700 dark:text-amber-300">Note:</span> ${escapeHtml(bill.notes)}</div>` : ''}
          </div>
          <div class="order-1 sm:order-2 space-y-1.5">
            <div class="flex justify-between text-slate-600 dark:text-slate-300 px-1">
              <span>Subtotal</span>
              <span class="font-semibold">${formatINR(discAmt > 0 ? rawSubtotal : subtotal)}</span>
            </div>
            ${discountHtml}
            ${taxHtml ? `<div class="px-1">${taxHtml}</div>` : ''}
            <div class="p-3 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-sm space-y-0.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-extrabold uppercase tracking-wider">Total Purchase</span>
                <span class="text-base sm:text-lg font-extrabold">-${formatINR(grandTotal)}</span>
              </div>
              <p class="text-[9px] font-bold text-rose-100 uppercase tracking-wider text-right">Deducted in ledger (Purchase)</p>
            </div>
          </div>
        </div>

        <div class="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 p-3 flex items-center gap-3">
          <div id="bill-qr" class="bill-qr w-[96px] h-[96px] shrink-0 rounded-xl bg-white p-1.5 border border-rose-100 flex items-center justify-center"></div>
          <div class="min-w-0 flex-1 space-y-1 text-[10px]">
            <p class="font-extrabold uppercase tracking-wider text-rose-800 dark:text-rose-300">Scan QR to verify purchase bill</p>
            <p class="text-slate-600 dark:text-slate-300">Bill ID: <span class="font-mono font-bold text-slate-900 dark:text-white">${escapeHtml(bill.billId)}</span></p>
            <p class="text-slate-600 dark:text-slate-300">Verify Code: <span class="font-mono font-bold text-rose-700 dark:text-rose-400">${escapeHtml(opts.verifyCode)}</span></p>
            <p class="text-slate-500 dark:text-slate-400 break-all leading-tight">${escapeHtml(opts.fullUrl)}</p>
          </div>
        </div>

        <div class="bill-no-break pt-4 grid grid-cols-2 gap-6 text-[10px] text-slate-400">
          <div class="pt-6 border-t border-dashed border-slate-300 dark:border-slate-700">
            <p class="font-semibold text-slate-500 dark:text-slate-400">Supplier&apos;s Signature</p>
          </div>
          <div class="pt-6 border-t border-dashed border-slate-300 dark:border-slate-700 text-right">
            <p class="font-semibold text-slate-500 dark:text-slate-400">Customer / ${escapeHtml(bill.business?.name || 'Denapawna')}</p>
          </div>
        </div>
      </div>

      <div class="px-4 py-2.5 bg-rose-50/50 dark:bg-rose-950/20 border-t border-rose-100 dark:border-rose-900/40 flex items-center justify-between gap-2">
        <p class="text-[10px] font-semibold text-rose-700/80 dark:text-rose-300/80">Recorded as Purchase (Stock In)</p>
        <div class="inline-flex items-center gap-1.5 text-[10px] text-slate-400 shrink-0">
          <span>Powered by</span>
          <img src="/logo-banner.webp" alt="Denapawna" class="h-4 object-contain opacity-90 dark:bg-white/95 dark:rounded dark:px-1 dark:py-0.5" />
        </div>
      </div>
    </div>`;
}

/** Dedicated Sell (Stock Out) Invoice UI — emerald retail invoice theme, Seller-first layout. */
function renderSellBillSheetHtml(bill: BillSnapshot, opts: BillSheetOptions): string {
  const multi = isMultiBill(bill);
  const tax = bill.tax || { enabled: false, label: 'GST', rate: 0, mode: 'exclusive', number: '' };
  const { subtotal, grandTotal, taxHtml } = getBillTotals(bill);
  const docTitle = multi
    ? (tax.enabled ? 'COMBINED TAX INVOICE' : 'COMBINED SALES INVOICE')
    : (tax.enabled ? 'TAX INVOICE' : 'SALES INVOICE');
  const invNo = getInvoiceNumber(bill);
  const hasDateRange = multi && bill.dateFrom && bill.dateTo && bill.dateFrom !== bill.dateTo;
  const formattedDate = multi ? formatBillDateRange(bill) : formatBillDate(bill.date);
  const paymentsSectionHtml = buildPaymentsSectionHtml(bill, grandTotal, {
    borderCls: 'border-emerald-200/80 dark:border-emerald-900/50',
    headBgCls: 'bg-emerald-50/80 dark:bg-emerald-950/30',
    headTextCls: 'text-emerald-700 dark:text-emerald-300',
  });
  const wordsText = buildAmountWords(grandTotal);
  const discAmt = Number(bill.discount?.amount || 0);
  const rawSubtotal = bill.subtotal !== undefined && Number(bill.subtotal) > 0 ? Number(bill.subtotal) : (subtotal + discAmt);

  const tableHtml = buildItemsTableHtml(bill, {
    multi,
    isIn: false,
    headBgCls: 'bg-emerald-50/80 dark:bg-emerald-950/30',
    headTextCls: 'text-emerald-700 dark:text-emerald-300',
    itemLabel: 'Item Sold',
    rateLabel: 'Sale Rate',
    emptyLabel: 'General Sell / Stock Out',
    formattedDate,
    hasDateRange,
    subtotal,
  });

  const discountHtml = discAmt > 0
    ? `<div class="flex justify-between text-amber-700 dark:text-amber-400 px-1">
        <span>Discount${bill.discount?.type === 'percent' ? ` (${bill.discount.value}%)` : ''}</span>
        <span class="font-semibold">-${formatINR(discAmt)}</span>
      </div>`
    : '';

  return `
    <div class="bill-sheet rounded-2xl border-2 border-emerald-200 dark:border-emerald-900/70 overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
      <div class="h-1.5 bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600"></div>

      <div class="p-4 sm:p-5 bg-emerald-50/40 dark:bg-emerald-950/15 border-b border-emerald-100 dark:border-emerald-900/50 flex items-start justify-between gap-4">
        <div class="min-w-0 space-y-0.5">
          <h4 class="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">${escapeHtml(bill.business?.name || 'Denapawna')}</h4>
          ${bill.business?.address ? `<p class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(bill.business.address)}</p>` : ''}
          ${bill.business?.phone ? `<p class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(bill.business.phone)}</p>` : ''}
          ${tax.enabled && tax.number ? `<p class="inline-block mt-1 px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-emerald-100 dark:border-emerald-900/50 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">GSTIN: ${escapeHtml(tax.number)}</p>` : ''}
        </div>
        <div class="text-right shrink-0 space-y-1">
          <p class="text-[10px] font-extrabold tracking-[0.16em] text-emerald-700 dark:text-emerald-400">${docTitle}</p>
          <p class="text-xs font-mono font-extrabold text-slate-800 dark:text-slate-100">#${escapeHtml(invNo)}</p>
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            ${multi ? `Sell • ${bill.transactions?.length || 0} txns` : 'Sell • Stock Out'}
          </span>
        </div>
      </div>

      <div class="bill-pad p-4 sm:p-5 space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 items-center">
          <div class="min-w-0 space-y-0.5">
            <p class="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Billed To (Customer)</p>
            <p class="text-sm font-extrabold text-slate-900 dark:text-white break-words">${escapeHtml(bill.party)}</p>
            ${bill.partyEmail ? `<p class="text-[10px] text-slate-500 dark:text-slate-400 break-words">${escapeHtml(bill.partyEmail)}</p>` : ''}
          </div>
          <div class="sm:text-right">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">${hasDateRange ? 'Invoice Period' : 'Invoice Date'}</p>
            <p class="text-xs font-extrabold text-slate-800 dark:text-slate-100">${escapeHtml(formattedDate)}</p>
          </div>
        </div>

        ${paymentsSectionHtml}

        <div class="rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 overflow-hidden">
          <div class="overflow-x-auto">${tableHtml}</div>
        </div>

        <div class="bill-no-break grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
          <div class="space-y-2 order-2 sm:order-1">
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <p class="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Amount in Words</p>
              <p class="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-snug mt-0.5">${escapeHtml(wordsText)}</p>
            </div>
            ${bill.notes ? `<div class="p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40 text-[11px] text-slate-700 dark:text-slate-200"><span class="font-extrabold text-amber-700 dark:text-amber-300">Note:</span> ${escapeHtml(bill.notes)}</div>` : ''}
          </div>
          <div class="order-1 sm:order-2 space-y-1.5">
            <div class="flex justify-between text-slate-600 dark:text-slate-300 px-1">
              <span>Subtotal</span>
              <span class="font-semibold">${formatINR(discAmt > 0 ? rawSubtotal : subtotal)}</span>
            </div>
            ${discountHtml}
            ${taxHtml ? `<div class="px-1">${taxHtml}</div>` : ''}
            <div class="p-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm space-y-0.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-extrabold uppercase tracking-wider">Grand Total</span>
                <span class="text-base sm:text-lg font-extrabold">+${formatINR(grandTotal)}</span>
              </div>
              <p class="text-[9px] font-bold text-emerald-100 uppercase tracking-wider text-right">Added in ledger (Sell)</p>
            </div>
          </div>
        </div>

        <div class="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 p-3 flex items-center gap-3">
          <div id="bill-qr" class="bill-qr w-[96px] h-[96px] shrink-0 rounded-xl bg-white p-1.5 border border-emerald-100 flex items-center justify-center"></div>
          <div class="min-w-0 flex-1 space-y-1 text-[10px]">
            <p class="font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">Scan QR to verify sales invoice</p>
            <p class="text-slate-600 dark:text-slate-300">Bill ID: <span class="font-mono font-bold text-slate-900 dark:text-white">${escapeHtml(bill.billId)}</span></p>
            <p class="text-slate-600 dark:text-slate-300">Verify Code: <span class="font-mono font-bold text-emerald-700 dark:text-emerald-400">${escapeHtml(opts.verifyCode)}</span></p>
            <p class="text-slate-500 dark:text-slate-400 break-all leading-tight">${escapeHtml(opts.fullUrl)}</p>
          </div>
        </div>

        <div class="bill-no-break pt-4 grid grid-cols-2 gap-6 text-[10px] text-slate-400">
          <div class="pt-6 border-t border-dashed border-slate-300 dark:border-slate-700">
            <p class="font-semibold text-slate-500 dark:text-slate-400">Customer&apos;s Signature</p>
          </div>
          <div class="pt-6 border-t border-dashed border-slate-300 dark:border-slate-700 text-right">
            <p class="font-semibold text-slate-500 dark:text-slate-400">For ${escapeHtml(bill.business?.name || 'Denapawna')}</p>
          </div>
        </div>
      </div>

      <div class="px-4 py-2.5 bg-emerald-50/50 dark:bg-emerald-950/20 border-t border-emerald-100 dark:border-emerald-900/40 flex items-center justify-between gap-2">
        <p class="text-[10px] font-medium text-emerald-800/80 dark:text-emerald-300/80">Thank you for your business!</p>
        <div class="inline-flex items-center gap-1.5 text-[10px] text-slate-400 shrink-0">
          <span>Powered by</span>
          <img src="/logo-banner.webp" alt="Denapawna" class="h-4 object-contain opacity-90 dark:bg-white/95 dark:rounded dark:px-1 dark:py-0.5" />
        </div>
      </div>
    </div>`;
}

/** Neutral Statement Bill UI for mixed combined multi-bills. */
function renderStatementBillSheetHtml(bill: BillSnapshot, opts: BillSheetOptions): string {
  const tax = bill.tax || { enabled: false, label: 'GST', rate: 0, mode: 'exclusive', number: '' };
  const { grandTotal, totalIn, totalOut, netBalance } = getBillTotals(bill);
  const invNo = getInvoiceNumber(bill);
  const formattedDate = formatBillDateRange(bill);
  const paymentsSectionHtml = buildPaymentsSectionHtml(bill, grandTotal, {
    borderCls: 'border-slate-200 dark:border-slate-700',
    headBgCls: 'bg-slate-100/80 dark:bg-slate-800/80',
    headTextCls: 'text-slate-600 dark:text-slate-300',
  });
  const wordsText = buildAmountWords(grandTotal);
  const netLabel = netBalance > 0.004 ? 'Net Sell' : (netBalance < -0.004 ? 'Net Purchase' : 'Net Settled');
  const netSign = netBalance > 0.004 ? '+' : (netBalance < -0.004 ? '-' : '');
  const txLines = bill.transactions || [];
  const totalQty = (Array.isArray(bill.items) ? bill.items : []).reduce((s, it) => s + Number(it.qty || 0), 0);

  const txRows = txLines.map((ln, idx) => {
    const lnIn = ln.type === 'in';
    const detailTitle = ln.particulars || (lnIn ? 'Purchase' : 'Sell');
    const itemsSub = Array.isArray(ln.items) && ln.items.length > 1
      ? `<p class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">${ln.items.map((it) => `${escapeHtml(it.itemName)} × ${Number(it.qty || 0)} (${formatINR(Number(it.price || 0) * Number(it.qty || 0))})`).join(' • ')}</p>`
      : '';
    const noteSub = ln.notes
      ? `<p class="text-[10px] text-amber-700 dark:text-amber-300 mt-0.5 leading-snug">Note: ${escapeHtml(ln.notes)}</p>`
      : '';
    return `<tr class="${idx % 2 === 1 ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''} border-t border-slate-100 dark:border-slate-800 align-top">
      <td class="py-2.5 pl-2.5 pr-1.5 whitespace-nowrap font-semibold text-slate-700 dark:text-slate-200">${escapeHtml(formatBillDate(ln.date))}</td>
      <td class="py-2.5 pr-2 min-w-0">
        <div class="flex items-center gap-1.5 flex-wrap">
          <span class="px-1.5 py-0.5 rounded-full text-[8px] font-extrabold uppercase tracking-wider shrink-0 ${lnIn ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800' : 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'}">${lnIn ? 'PURCHASE' : 'SELL'}</span>
          <span class="font-semibold text-slate-800 dark:text-slate-100">${escapeHtml(detailTitle)}</span>
        </div>
        ${itemsSub}
        ${noteSub}
      </td>
      <td class="py-2.5 px-1.5 text-center text-slate-600 dark:text-slate-300 whitespace-nowrap">${escapeHtml(ln.mode || 'Cash')}</td>
      <td class="py-2.5 pl-2 pr-2.5 text-right font-bold whitespace-nowrap ${lnIn ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}">${lnIn ? '-' : '+'}${formatINR(ln.amount)}</td>
    </tr>`;
  }).join('');

  return `
    <div class="bill-sheet rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
      <div class="h-1.5 bg-gradient-to-r from-slate-600 via-teal-600 to-slate-700"></div>

      <div class="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
        <div class="min-w-0 space-y-0.5">
          <h4 class="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">${escapeHtml(bill.business?.name || 'Denapawna')}</h4>
          ${bill.business?.address ? `<p class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(bill.business.address)}</p>` : ''}
          ${bill.business?.phone ? `<p class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(bill.business.phone)}</p>` : ''}
          ${tax.enabled && tax.number ? `<p class="inline-block mt-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">GSTIN: ${escapeHtml(tax.number)}</p>` : ''}
        </div>
        <div class="text-right shrink-0 space-y-1">
          <p class="text-[10px] font-extrabold tracking-[0.16em] text-slate-600 dark:text-slate-300">STATEMENT BILL</p>
          <p class="text-xs font-mono font-extrabold text-slate-800 dark:text-slate-100">#${escapeHtml(invNo)}</p>
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700">
            <span class="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
            ${txLines.length} txns
          </span>
        </div>
      </div>

      <div class="bill-pad p-4 sm:p-5 space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 items-center">
          <div class="min-w-0 space-y-0.5">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Party</p>
            <p class="text-sm font-extrabold text-slate-900 dark:text-white break-words">${escapeHtml(bill.party)}</p>
            ${bill.partyEmail ? `<p class="text-[10px] text-slate-500 dark:text-slate-400 break-words">${escapeHtml(bill.partyEmail)}</p>` : ''}
          </div>
          <div class="sm:text-right">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Period</p>
            <p class="text-xs font-extrabold text-slate-800 dark:text-slate-100">${escapeHtml(formattedDate)}</p>
          </div>
        </div>

        ${paymentsSectionHtml}

        <div class="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-xs">
              <thead class="bg-slate-50 dark:bg-slate-800/80">
                <tr class="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th class="py-2 pl-2.5 pr-1.5 text-left">Date</th>
                  <th class="py-2 pr-2 text-left">Details</th>
                  <th class="py-2 px-1.5 text-center">Mode</th>
                  <th class="py-2 pl-2 pr-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>${txRows}</tbody>
              <tfoot class="bg-slate-50/80 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-500">
                <tr>
                  <td class="py-1.5 pl-2.5 pr-2" colspan="2">${txLines.length} ${txLines.length === 1 ? 'transaction' : 'transactions'}</td>
                  <td class="py-1.5 px-1.5 text-center">${totalQty > 0 ? `Qty: ${totalQty}` : ''}</td>
                  <td class="py-1.5 pl-2 pr-2.5 text-right"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div class="bill-no-break grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
          <div class="space-y-2 order-2 sm:order-1">
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <p class="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Amount in Words</p>
              <p class="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-snug mt-0.5">${escapeHtml(wordsText)}</p>
            </div>
            ${bill.notes ? `<div class="p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40 text-[11px] text-slate-700 dark:text-slate-200"><span class="font-extrabold text-amber-700 dark:text-amber-300">Note:</span> ${escapeHtml(bill.notes)}</div>` : ''}
          </div>
          <div class="order-1 sm:order-2 space-y-1.5">
            <div class="flex justify-between text-rose-700 dark:text-rose-400 px-1">
              <span>Total Purchase</span>
              <span class="font-bold">-${formatINR(totalIn)}</span>
            </div>
            <div class="flex justify-between text-emerald-700 dark:text-emerald-400 px-1">
              <span>Total Sell</span>
              <span class="font-bold">+${formatINR(totalOut)}</span>
            </div>
            <div class="p-3 rounded-xl bg-gradient-to-r from-slate-700 to-slate-800 text-white flex items-center justify-between gap-2 shadow-sm">
              <span class="text-[11px] font-extrabold uppercase tracking-wider">${netLabel}</span>
              <span class="text-base sm:text-lg font-extrabold">${netSign}${formatINR(grandTotal)}</span>
            </div>
          </div>
        </div>

        <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3 flex items-center gap-3">
          <div id="bill-qr" class="bill-qr w-[96px] h-[96px] shrink-0 rounded-xl bg-white p-1.5 border border-slate-200 flex items-center justify-center"></div>
          <div class="min-w-0 flex-1 space-y-1 text-[10px]">
            <p class="font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">Scan QR to verify genuineness</p>
            <p class="text-slate-600 dark:text-slate-300">Bill ID: <span class="font-mono font-bold text-slate-900 dark:text-white">${escapeHtml(bill.billId)}</span></p>
            <p class="text-slate-600 dark:text-slate-300">Verify Code: <span class="font-mono font-bold text-teal-700 dark:text-teal-400">${escapeHtml(opts.verifyCode)}</span></p>
            <p class="text-slate-500 dark:text-slate-400 break-all leading-tight">${escapeHtml(opts.fullUrl)}</p>
          </div>
        </div>

        <div class="bill-no-break pt-4 grid grid-cols-2 gap-6 text-[10px] text-slate-400">
          <div class="pt-6 border-t border-dashed border-slate-300 dark:border-slate-700">
            <p class="font-semibold text-slate-500 dark:text-slate-400">Party&apos;s Signature</p>
          </div>
          <div class="pt-6 border-t border-dashed border-slate-300 dark:border-slate-700 text-right">
            <p class="font-semibold text-slate-500 dark:text-slate-400">For ${escapeHtml(bill.business?.name || 'Denapawna')}</p>
          </div>
        </div>
      </div>

      <div class="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <p class="text-[10px] font-medium text-slate-500 dark:text-slate-400">Thank you for your business!</p>
        <div class="inline-flex items-center gap-1.5 text-[10px] text-slate-400 shrink-0">
          <span>Powered by</span>
          <img src="/logo-banner.webp" alt="Denapawna" class="h-4 object-contain opacity-90 dark:bg-white/95 dark:rounded dark:px-1 dark:py-0.5" />
        </div>
      </div>
    </div>`;
}

/** Renders distinct bill UIs for Purchase, Sell, and mixed Statement bills. */
export function renderBillSheetHtml(bill: BillSnapshot, opts: BillSheetOptions): string {
  const { isMixed } = getBillTotals(bill);
  if (isMixed) return renderStatementBillSheetHtml(bill, opts);
  return bill.type === 'in'
    ? renderPurchaseBillSheetHtml(bill, opts)
    : renderSellBillSheetHtml(bill, opts);
}
