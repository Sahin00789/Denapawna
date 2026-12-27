import { amountInWordsINR, escapeHtml, formatBillDateRange, formatBillDateTime, formatINR, getInvoiceNumber, isMultiBill, type BillSnapshot } from './bills';

export interface BillSheetOptions {
  verifyCode?: string;
  fullUrl?: string;
}

function getLineTaxSplits(
  grossAmount: number,
  discountScale: number,
  itemTaxRate: unknown,
  tax: BillSnapshot['tax'],
) {
  const supplyType: 'intra' | 'inter' = tax?.supplyType === 'inter' ? 'inter' : 'intra';
  const isInclusive = tax?.mode === 'inclusive';
  const itemOverride = Number(itemTaxRate);
  const useItemOverride = Number.isFinite(itemOverride) && itemOverride > 0;
  const globalRate = Number(tax?.rate || 0);

  let cgstPct = 0;
  let sgstPct = 0;
  let igstPct = 0;
  if (useItemOverride) {
    if (supplyType === 'inter') igstPct = itemOverride;
    else {
      cgstPct = Math.round((itemOverride / 2) * 100) / 100;
      sgstPct = Math.round((itemOverride / 2) * 100) / 100;
    }
  } else if (supplyType === 'inter') {
    igstPct = tax?.igstRate !== undefined ? Number(tax.igstRate || 0) : globalRate;
  } else {
    const half = Math.round((globalRate / 2) * 100) / 100;
    cgstPct = tax?.cgstRate !== undefined ? Number(tax.cgstRate || 0) : half;
    sgstPct = tax?.sgstRate !== undefined ? Number(tax.sgstRate || 0) : half;
  }

  const totalPct = cgstPct + sgstPct + igstPct;
  const netBase = grossAmount * discountScale;
  const taxable = isInclusive && totalPct > 0 ? netBase / (1 + totalPct / 100) : netBase;
  const taxAmt = totalPct > 0 ? (isInclusive ? netBase - taxable : taxable * (totalPct / 100)) : 0;
  const cgst = totalPct > 0 ? taxAmt * (cgstPct / totalPct) : 0;
  const sgst = totalPct > 0 ? taxAmt * (sgstPct / totalPct) : 0;
  const igst = totalPct > 0 ? taxAmt * (igstPct / totalPct) : 0;
  const lineTotal = isInclusive ? netBase : taxable + taxAmt;
  return { taxable, taxAmt, cgst, sgst, igst, cgstPct, sgstPct, igstPct, totalPct, lineTotal };
}

export function getBillTotals(bill: BillSnapshot) {
  const multi = isMultiBill(bill);
  const totalIn = Number(bill.totalIn || 0);
  const totalOut = Number(bill.totalOut || 0);
  const netBalance = Number(bill.netBalance ?? (totalOut - totalIn));
  const isMixed = multi && totalIn > 0 && totalOut > 0;
  if (isMixed) {
    const absNet = Math.abs(netBalance);
    return { subtotal: absNet, grandTotal: absNet, taxHtml: '', hasTax: false, isMixed: true, totalIn, totalOut, netBalance };
  }
  const subtotal = Number(bill.amount || 0);
  const tax = bill.tax || { enabled: false, label: 'GST', rate: 0, mode: 'exclusive', number: '' };
  const globalTaxRate = Number(tax.rate || 0);
  const supplyType: 'intra' | 'inter' = tax.supplyType === 'inter' ? 'inter' : 'intra';
  const itemsList = Array.isArray(bill.items) ? bill.items : [];
  const hasAnyItemTax = itemsList.some((it) => Number(it.taxRate || 0) > 0);
  let grandTotal = subtotal;
  let taxHtml = '';
  let hasTax = false;
  if (tax.enabled && (globalTaxRate > 0 || hasAnyItemTax)) {
    hasTax = true;
    const isInclusive = tax.mode === 'inclusive';
    let taxableValue = 0;
    let totalTax = 0;
    let cgstAmt = 0;
    let sgstAmt = 0;
    let igstAmt = 0;
    const usedRates = new Set<number>();
    const usedCgstRates = new Set<number>();
    const usedSgstRates = new Set<number>();
    const usedIgstRates = new Set<number>();

    const accumulate = (res: ReturnType<typeof getLineTaxSplits>) => {
      taxableValue += res.taxable;
      totalTax += res.taxAmt;
      cgstAmt += res.cgst;
      sgstAmt += res.sgst;
      igstAmt += res.igst;
      usedRates.add(res.totalPct);
      usedCgstRates.add(res.cgstPct);
      usedSgstRates.add(res.sgstPct);
      usedIgstRates.add(res.igstPct);
    };

    if (itemsList.length > 0 && !multi) {
      const discAmt = Number(bill.discount?.amount || 0);
      const rawSubtotal = bill.subtotal !== undefined && Number(bill.subtotal) > 0 ? Number(bill.subtotal) : (subtotal + discAmt);
      const discountScale = rawSubtotal > 0 ? subtotal / rawSubtotal : 1;
      itemsList.forEach((it) => {
        accumulate(getLineTaxSplits(Number(it.price || 0) * Number(it.qty || 0), discountScale, it.taxRate, tax));
      });
    } else {
      accumulate(getLineTaxSplits(subtotal, 1, undefined, tax));
    }

    if (!isInclusive) grandTotal = subtotal + totalTax;
    const singleRate = usedRates.size === 1 ? Array.from(usedRates)[0] : null;
    const singleCgst = usedCgstRates.size === 1 ? Array.from(usedCgstRates)[0] : null;
    const singleSgst = usedSgstRates.size === 1 ? Array.from(usedSgstRates)[0] : null;
    const singleIgst = usedIgstRates.size === 1 ? Array.from(usedIgstRates)[0] : null;
    const taxTitle = escapeHtml(tax.label || 'GST');
    const rateBadge = singleRate !== null ? `${singleRate}%` : 'Item-wise';
    taxHtml = `
      <div class="p-2.5 rounded-lg bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 space-y-1 text-[11px]">
        <div class="flex items-center justify-between text-[9px] font-extrabold uppercase tracking-wider text-slate-400 pb-0.5 border-b border-slate-200/70 dark:border-slate-700/70">
          <span>${taxTitle} Breakdown (${rateBadge}${isInclusive ? ' Incl.' : ''})</span>
          <span>${supplyType === 'inter' ? 'Inter-State' : 'Intra-State'}</span>
        </div>
        <div class="flex justify-between text-slate-600 dark:text-slate-300"><span>Taxable Value</span><span class="font-semibold">${formatINR(taxableValue)}</span></div>
        ${supplyType === 'inter'
          ? `<div class="flex justify-between text-slate-600 dark:text-slate-300"><span>IGST${singleIgst !== null ? ` (${singleIgst}%)` : ''}</span><span class="font-semibold">${formatINR(igstAmt)}</span></div>`
          : `<div class="flex justify-between text-slate-600 dark:text-slate-300"><span>CGST${singleCgst !== null ? ` (${singleCgst}%)` : ''}</span><span class="font-semibold">${formatINR(cgstAmt)}</span></div>
             <div class="flex justify-between text-slate-600 dark:text-slate-300"><span>SGST${singleSgst !== null ? ` (${singleSgst}%)` : ''}</span><span class="font-semibold">${formatINR(sgstAmt)}</span></div>
             <div class="flex justify-between text-slate-400"><span>IGST (0%)</span><span>${formatINR(0)}</span></div>`}
        <div class="flex justify-between font-bold text-slate-800 dark:text-slate-100 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
          <span>Total ${taxTitle}${isInclusive ? ' (Included)' : ''}</span>
          <span>${formatINR(totalTax)}</span>
        </div>
      </div>`;
  }
  return { subtotal, grandTotal, taxHtml, hasTax, isMixed: false, totalIn, totalOut, netBalance };
}

function buildPaymentsSectionHtml(
  bill: BillSnapshot,
  grandTotal: number,
  theme: { borderCls: string; headBgCls: string; headTextCls: string },
): string {
  const rawPayments = Array.isArray(bill.payments)
    ? bill.payments.filter((p) => Number(p.amount) > 0).map((p) => ({
        date: String(p.date || bill.date || ''),
        time: String(p.time || ''),
        mode: String(p.mode || bill.mode || 'Cash'),
        amount: Number(p.amount || 0),
      }))
    : [];
  const paymentsList = rawPayments.length > 0
    ? rawPayments
    : [{
        date: String(bill.date || ''),
        time: String(bill.time || ''),
        mode: String(bill.mode || 'Cash'),
        amount: grandTotal,
      }];
  const isCreditMode = (mode: string) => String(mode || '').trim().toLowerCase() === 'credit';
  const totalPaid = paymentsList.reduce((s, p) => s + (isCreditMode(p.mode) ? 0 : p.amount), 0);
  const totalCredit = paymentsList.reduce((s, p) => s + (isCreditMode(p.mode) ? p.amount : 0), 0);

  if (paymentsList.length === 1) {
    const p = paymentsList[0];
    const isCredit = isCreditMode(p.mode);
    const payDateTime = p.date ? formatBillDateTime(p.date, p.time) : '';
    return `
      <div class="px-3 py-2 rounded-lg border ${theme.borderCls} ${theme.headBgCls} flex items-center justify-between gap-2 text-[11px]">
        <div class="min-w-0">
          <span class="font-bold uppercase tracking-wider text-[10px] ${theme.headTextCls}">Payment</span>
          ${payDateTime ? `<p class="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">${escapeHtml(payDateTime)}</p>` : ''}
        </div>
        <span class="font-extrabold shrink-0 ${isCredit ? 'text-amber-700 dark:text-amber-400' : 'text-slate-800 dark:text-slate-100'}">${escapeHtml(p.mode)}${isCredit ? ' (Due)' : ' • Paid'}</span>
      </div>`;
  }

  const rowsHtml = paymentsList.map((p, idx) => {
    const isCredit = isCreditMode(p.mode);
    return `
    <tr class="${idx % 2 === 1 ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''} border-t border-slate-100 dark:border-slate-800">
      <td class="py-1.5 pl-3 pr-2 text-slate-600 dark:text-slate-300 whitespace-nowrap font-medium">${p.date ? escapeHtml(formatBillDateTime(p.date, p.time)) : '—'}</td>
      <td class="py-1.5 px-2 font-bold ${isCredit ? 'text-amber-700 dark:text-amber-400' : 'text-slate-800 dark:text-slate-100'}">${escapeHtml(p.mode)}${isCredit ? ' <span class="text-[9px] font-semibold uppercase opacity-80">(Due)</span>' : ''}</td>
      <td class="py-1.5 pl-2 pr-3 text-right font-extrabold ${isCredit ? 'text-amber-700 dark:text-amber-400' : 'text-slate-900 dark:text-white'} whitespace-nowrap">${formatINR(p.amount)}</td>
    </tr>`;
  }).join('');

  return `
    <div class="rounded-lg border ${theme.borderCls} overflow-hidden">
      <div class="px-3 py-1.5 ${theme.headBgCls} flex flex-wrap items-center justify-between gap-2 text-[10px] font-extrabold ${theme.headTextCls}">
        <span class="uppercase tracking-wider">Payments (${paymentsList.length})</span>
        <div class="flex items-center gap-2">
          ${totalPaid > 0 ? `<span>Paid ${formatINR(totalPaid)}</span>` : ''}
          ${totalCredit > 0 ? `<span class="text-amber-700 dark:text-amber-400">Due ${formatINR(totalCredit)}</span>` : ''}
        </div>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-[11px]">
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
    headBgCls: string;
    headTextCls: string;
    itemLabel: string;
    rateLabel: string;
    emptyLabel: string;
    subtotal: number;
    rawSubtotal: number;
    hasTax: boolean;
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
        ? `<p class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">${ln.items.map((it) => `${escapeHtml(it.itemName)} × ${Number(it.qty || 0)}`).join(' • ')}</p>`
        : '';
      const noteSub = ln.notes
        ? `<p class="text-[10px] text-amber-700 dark:text-amber-300 mt-0.5 leading-snug">${escapeHtml(ln.notes)}</p>`
        : '';
      return `<tr class="${idx % 2 === 1 ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''} border-t border-slate-100 dark:border-slate-800 align-top">
        <td class="py-2 pl-2.5 pr-1.5 font-semibold text-slate-600 dark:text-slate-300 leading-snug">${escapeHtml(formatBillDateTime(ln.date, ln.time))}</td>
        <td class="py-2 pr-1.5 min-w-0 break-words">
          <span class="font-semibold text-slate-800 dark:text-slate-100">${escapeHtml(detailTitle)}</span>
          ${itemsSub}
          ${noteSub}
        </td>
        <td class="py-2 px-1 text-center text-slate-500 dark:text-slate-400 whitespace-nowrap">${escapeHtml(ln.mode || 'Cash')}</td>
        <td class="py-2 pl-1.5 pr-2.5 text-right font-bold whitespace-nowrap text-slate-900 dark:text-white">${formatINR(ln.amount)}</td>
      </tr>`;
    }).join('');
    return `
      <table class="w-full text-xs">
        <thead class="${opts.headBgCls}">
          <tr class="text-[10px] font-extrabold uppercase tracking-wider ${opts.headTextCls}">
            <th class="py-2 pl-2.5 pr-1.5 text-left">Date</th>
            <th class="py-2 pr-1.5 text-left">Details</th>
            <th class="py-2 px-1 text-center">Mode</th>
            <th class="py-2 pl-1.5 pr-2.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>${txRows}</tbody>
      </table>`;
  }

  const tax = bill.tax || { enabled: false, label: 'GST', rate: 0, mode: 'exclusive', number: '' };
  const globalTaxRate = Number(tax.rate || 0);
  const showItemTaxCols = opts.hasTax;
  const supplyType: 'intra' | 'inter' = tax.supplyType === 'inter' ? 'inter' : 'intra';
  const isInclusive = tax.mode === 'inclusive';
  const discountScale = opts.rawSubtotal > 0 ? opts.subtotal / opts.rawSubtotal : 1;

  if (showItemTaxCols) {
    let sumCgst = 0;
    let sumSgst = 0;
    let sumIgst = 0;
    let sumTotal = 0;
    const renderTaxCell = (amt: number, pct: number) => amt > 0.0001
      ? `<td class="py-2 px-1 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap leading-tight">${formatINR(amt)}<span class="block text-[8px] text-slate-400">${pct}%</span></td>`
      : `<td class="py-2 px-1 text-center text-slate-300 dark:text-slate-600">—</td>`;

    const taxRows = itemsList.length > 0
      ? itemsList.map((it, idx) => {
          const qty = Number(it.qty || 0);
          const rate = Number(it.price || 0);
          const t = getLineTaxSplits(rate * qty, discountScale, it.taxRate, tax);
          sumCgst += t.cgst;
          sumSgst += t.sgst;
          sumIgst += t.igst;
          sumTotal += t.lineTotal;
          return `<tr class="${idx % 2 === 1 ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''} border-t border-slate-100 dark:border-slate-800 text-[10px]">
            <td class="py-2 pl-2 pr-0.5 text-slate-400 font-semibold">${idx + 1}</td>
            <td class="py-2 pr-1 font-semibold text-slate-800 dark:text-slate-100 break-words">${escapeHtml(it.itemName)}${it.hsnCode ? `<span class="block text-[8px] font-mono text-slate-400">HSN ${escapeHtml(it.hsnCode)}</span>` : ''}</td>
            <td class="py-2 px-1 text-center text-slate-600 dark:text-slate-300 whitespace-nowrap">${qty}${it.unit ? ` <span class="text-[9px] text-slate-400">${escapeHtml(it.unit)}</span>` : ''}</td>
            <td class="py-2 px-1 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">${formatINR(rate)}</td>
            ${renderTaxCell(t.cgst, t.cgstPct)}
            ${renderTaxCell(t.sgst, t.sgstPct)}
            ${renderTaxCell(t.igst, t.igstPct)}
            <td class="py-2 pl-1 pr-2 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">${formatINR(t.lineTotal)}</td>
          </tr>`;
        }).join('')
      : (() => {
          const t = getLineTaxSplits(opts.subtotal, 1, undefined, tax);
          sumCgst = t.cgst;
          sumSgst = t.sgst;
          sumIgst = t.igst;
          sumTotal = t.lineTotal;
          return `<tr class="border-t border-slate-100 dark:border-slate-800 text-[10px]">
            <td class="py-2 pl-2 pr-0.5 text-slate-400 font-semibold">1</td>
            <td class="py-2 pr-1 font-semibold text-slate-700 dark:text-slate-200 break-words" colspan="3">${escapeHtml(opts.emptyLabel)}</td>
            ${renderTaxCell(t.cgst, t.cgstPct)}
            ${renderTaxCell(t.sgst, t.sgstPct)}
            ${renderTaxCell(t.igst, t.igstPct)}
            <td class="py-2 pl-1 pr-2 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">${formatINR(t.lineTotal)}</td>
          </tr>`;
        })();

    return `
      <table class="w-full text-[10px]">
        <thead class="${opts.headBgCls}">
          <tr class="text-[9px] font-extrabold uppercase tracking-wider ${opts.headTextCls}">
            <th class="py-2 pl-2 pr-0.5 text-left w-5">#</th>
            <th class="py-2 pr-1 text-left">${opts.itemLabel}</th>
            <th class="py-2 px-1 text-center">Qty</th>
            <th class="py-2 px-1 text-right">${opts.rateLabel}</th>
            <th class="py-2 px-1 text-right">CGST</th>
            <th class="py-2 px-1 text-right">SGST</th>
            <th class="py-2 px-1 text-right">IGST</th>
            <th class="py-2 pl-1 pr-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody>${taxRows}</tbody>
        <tfoot class="bg-slate-50/80 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 text-[9px] font-bold text-slate-600 dark:text-slate-300">
          <tr>
            <td class="py-1.5 pl-2 pr-1" colspan="2">${itemsList.length > 0 ? `${itemsList.length} ${itemsList.length === 1 ? 'item' : 'items'}` : 'Tax Total'}</td>
            <td class="py-1.5 px-1 text-center">${itemsList.length > 0 ? totalQty : ''}</td>
            <td class="py-1.5 px-1"></td>
            <td class="py-1.5 px-1 text-right whitespace-nowrap">${sumCgst > 0.0001 ? formatINR(sumCgst) : '—'}</td>
            <td class="py-1.5 px-1 text-right whitespace-nowrap">${sumSgst > 0.0001 ? formatINR(sumSgst) : '—'}</td>
            <td class="py-1.5 px-1 text-right whitespace-nowrap">${sumIgst > 0.0001 ? formatINR(sumIgst) : '—'}</td>
            <td class="py-1.5 pl-1 pr-2 text-right font-extrabold text-slate-900 dark:text-white whitespace-nowrap">${formatINR(sumTotal)}</td>
          </tr>
        </tfoot>
      </table>`;
  }

  const itemsRows = itemsList.length > 0
    ? itemsList.map((it, idx) => {
        const qty = Number(it.qty || 0);
        const rate = Number(it.price || 0);
        return `<tr class="${idx % 2 === 1 ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''} border-t border-slate-100 dark:border-slate-800">
          <td class="py-2 pl-2.5 pr-1 text-slate-400 font-semibold">${idx + 1}</td>
          <td class="py-2 pr-1.5 font-semibold text-slate-800 dark:text-slate-100 break-words">${escapeHtml(it.itemName)}</td>
          <td class="py-2 px-1 text-center text-slate-600 dark:text-slate-300 whitespace-nowrap">${qty}${it.unit ? ` <span class="text-[10px] text-slate-400">${escapeHtml(it.unit)}</span>` : ''}</td>
          <td class="py-2 px-1 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">${formatINR(rate)}</td>
          <td class="py-2 pl-1.5 pr-2.5 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">${formatINR(rate * qty)}</td>
        </tr>`;
      }).join('')
    : `<tr class="border-t border-slate-100 dark:border-slate-800">
        <td class="py-2 pl-2.5 pr-1 text-slate-400 font-semibold">1</td>
        <td class="py-2 pr-1.5 font-semibold text-slate-700 dark:text-slate-200 break-words" colspan="3">${escapeHtml(opts.emptyLabel)}</td>
        <td class="py-2 pl-1.5 pr-2.5 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">${formatINR(opts.subtotal)}</td>
      </tr>`;

  return `
    <table class="w-full text-xs">
      <thead class="${opts.headBgCls}">
        <tr class="text-[10px] font-extrabold uppercase tracking-wider ${opts.headTextCls}">
          <th class="py-2 pl-2.5 pr-1 text-left w-6">#</th>
          <th class="py-2 pr-1.5 text-left">${opts.itemLabel}</th>
          <th class="py-2 px-1 text-center">Qty</th>
          <th class="py-2 px-1 text-right">${opts.rateLabel}</th>
          <th class="py-2 pl-1.5 pr-2.5 text-right">Amount</th>
        </tr>
      </thead>
      <tbody>${itemsRows}</tbody>
      ${itemsList.length > 1 ? `<tfoot class="bg-slate-50/80 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-500">
        <tr>
          <td class="py-1.5 pl-2.5 pr-1.5" colspan="2">${itemsList.length} items</td>
          <td class="py-1.5 px-1 text-center">${totalQty}</td>
          <td class="py-1.5 pl-1.5 pr-2.5 text-right" colspan="2"></td>
        </tr>
      </tfoot>` : ''}
    </table>`;
}

function buildQrCornerHtml(accentCls: string, borderCls: string, bgCls: string): string {
  return `
    <div class="inline-flex flex-col items-center gap-1 p-1.5 rounded-xl ${bgCls} border ${borderCls} shrink-0">
      <div id="bill-qr" class="bill-qr w-[72px] h-[72px] rounded-lg bg-white p-0.5 border border-slate-100 flex items-center justify-center overflow-hidden [&>svg]:w-full [&>svg]:h-full [&>canvas]:w-full [&>canvas]:h-full"></div>
      <span class="text-[8px] font-extrabold uppercase tracking-wider ${accentCls} leading-none">Scan to verify</span>
    </div>`;
}

function buildInvoiceFooterHtml(): string {
  return `
    <div class="px-4 py-2 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-1.5 text-[10px] text-slate-400">
      <span>Powered by</span>
      <img src="/logo-banner.webp" alt="Denapawna" class="h-4 object-contain opacity-90 dark:bg-white/95 dark:rounded dark:px-1 dark:py-0.5" />
    </div>`;
}

function renderStandardBillSheetHtml(bill: BillSnapshot, isIn: boolean): string {
  const multi = isMultiBill(bill);
  const tax = bill.tax || { enabled: false, label: 'GST', rate: 0, mode: 'exclusive', number: '' };
  const { subtotal, grandTotal, taxHtml, hasTax } = getBillTotals(bill);
  const invNo = getInvoiceNumber(bill);
  const formattedDate = multi ? formatBillDateRange(bill) : formatBillDateTime(bill.date, bill.time);
  const wordsText = buildAmountWords(grandTotal);
  const discAmt = Number(bill.discount?.amount || 0);
  const rawSubtotal = bill.subtotal !== undefined && Number(bill.subtotal) > 0 ? Number(bill.subtotal) : (subtotal + discAmt);
  const showSubtotal = discAmt > 0 || hasTax;
  const partyEmail = bill.partyEmail && bill.partyEmail.trim().toLowerCase() !== String(bill.party || '').trim().toLowerCase()
    ? bill.partyEmail
    : '';

  const docTitle = isIn
    ? (tax.enabled ? 'PURCHASE TAX INVOICE' : multi ? 'COMBINED PURCHASE BILL' : 'PURCHASE BILL')
    : (tax.enabled ? 'TAX INVOICE' : multi ? 'COMBINED SALES INVOICE' : 'SALES INVOICE');

  const theme = isIn
    ? {
        border: 'border-rose-200 dark:border-rose-900/70',
        bar: 'from-rose-600 to-pink-600',
        headBg: 'bg-rose-50/50 dark:bg-rose-950/15 border-b border-rose-100 dark:border-rose-900/50',
        accent: 'text-rose-700 dark:text-rose-400',
        tblBorder: 'border-rose-200/80 dark:border-rose-900/50',
        tblHeadBg: 'bg-rose-50/80 dark:bg-rose-950/30',
        tblHeadText: 'text-rose-700 dark:text-rose-300',
        qrBg: 'bg-rose-50/60 dark:bg-rose-950/20',
        totalGrad: 'from-rose-600 to-pink-600',
        partyLabel: 'Supplier',
        itemLabel: 'Item',
        rateLabel: 'Rate',
        emptyLabel: 'Purchase',
        totalLabel: 'Total Purchase',
      }
    : {
        border: 'border-emerald-200 dark:border-emerald-900/70',
        bar: 'from-emerald-600 to-teal-600',
        headBg: 'bg-emerald-50/40 dark:bg-emerald-950/15 border-b border-emerald-100 dark:border-emerald-900/50',
        accent: 'text-emerald-700 dark:text-emerald-400',
        tblBorder: 'border-emerald-200/80 dark:border-emerald-900/50',
        tblHeadBg: 'bg-emerald-50/80 dark:bg-emerald-950/30',
        tblHeadText: 'text-emerald-700 dark:text-emerald-300',
        qrBg: 'bg-emerald-50/60 dark:bg-emerald-950/20',
        totalGrad: 'from-emerald-600 to-teal-600',
        partyLabel: 'Bill To',
        itemLabel: 'Item',
        rateLabel: 'Rate',
        emptyLabel: 'Sell',
        totalLabel: 'Total Amount',
      };

  const paymentsSectionHtml = buildPaymentsSectionHtml(bill, grandTotal, {
    borderCls: theme.tblBorder,
    headBgCls: theme.tblHeadBg,
    headTextCls: theme.tblHeadText,
  });

  const tableHtml = buildItemsTableHtml(bill, {
    multi,
    headBgCls: theme.tblHeadBg,
    headTextCls: theme.tblHeadText,
    itemLabel: theme.itemLabel,
    rateLabel: theme.rateLabel,
    emptyLabel: theme.emptyLabel,
    subtotal,
    rawSubtotal,
    hasTax,
  });

  const discountHtml = discAmt > 0
    ? `<div class="flex justify-between text-amber-700 dark:text-amber-400">
        <span>Discount${bill.discount?.type === 'percent' ? ` (${bill.discount.value}%)` : ''}</span>
        <span class="font-semibold">-${formatINR(discAmt)}</span>
      </div>`
    : '';

  return `
    <div class="bill-sheet rounded-2xl border ${theme.border} overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
      <div class="h-1.5 bg-gradient-to-r ${theme.bar}"></div>

      <div class="p-4 ${theme.headBg} flex items-start justify-between gap-3">
        <div class="min-w-0 flex-1 space-y-0.5">
          <h4 class="text-base font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight break-words">${escapeHtml(bill.business?.name || 'Denapawna')}</h4>
          ${bill.business?.address ? `<p class="text-[11px] text-slate-500 dark:text-slate-400 break-words">${escapeHtml(bill.business.address)}</p>` : ''}
          ${bill.business?.phone ? `<p class="text-[11px] text-slate-500 dark:text-slate-400 break-words">${escapeHtml(bill.business.phone)}</p>` : ''}
          ${tax.enabled && tax.number ? `<p class="text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300 pt-0.5 break-words">GSTIN: ${escapeHtml(tax.number)}</p>` : ''}
        </div>
        <div class="text-right shrink-0 max-w-[52%] space-y-0.5">
          <p class="text-[10px] font-extrabold tracking-[0.12em] ${theme.accent} break-words">${docTitle}</p>
          <p class="text-xs font-mono font-extrabold text-slate-900 dark:text-white">#${escapeHtml(invNo)}</p>
          <p class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 break-words">${escapeHtml(formattedDate)}</p>
          ${multi && bill.transactions?.length ? `<p class="text-[10px] font-bold text-slate-400">${bill.transactions.length} entries</p>` : ''}
        </div>
      </div>

      <div class="bill-pad p-4 space-y-3.5">
        <div class="px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
          <p class="text-[9px] font-extrabold uppercase tracking-wider ${theme.accent}">${theme.partyLabel}</p>
          <p class="text-sm font-extrabold text-slate-900 dark:text-white break-words">${escapeHtml(bill.party)}</p>
          ${partyEmail ? `<p class="text-[10px] text-slate-500 dark:text-slate-400 break-words">${escapeHtml(partyEmail)}</p>` : ''}
        </div>

        <div class="rounded-lg border ${theme.tblBorder} overflow-hidden">
          <div class="overflow-x-auto">${tableHtml}</div>
        </div>

        ${paymentsSectionHtml}

        <div class="bill-no-break space-y-2 pt-0.5">
          <div class="space-y-1.5 text-xs">
            ${showSubtotal ? `<div class="flex justify-between text-slate-600 dark:text-slate-300 px-1"><span>Subtotal</span><span class="font-semibold">${formatINR(discAmt > 0 ? rawSubtotal : subtotal)}</span></div>` : ''}
            ${discountHtml ? `<div class="px-1">${discountHtml}</div>` : ''}
            ${taxHtml}
            <div class="bill-total-banner p-3 rounded-xl bg-gradient-to-r ${theme.totalGrad} text-white shadow-sm flex items-center justify-between gap-2">
              <span class="text-[10px] font-extrabold uppercase tracking-wider">${theme.totalLabel}</span>
              <span class="text-lg font-extrabold whitespace-nowrap">${formatINR(grandTotal)}</span>
            </div>
          </div>

          <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div class="min-w-0 space-y-1.5">
              <div class="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                <p class="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Amount in Words</p>
                <p class="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-snug mt-0.5 break-words">${escapeHtml(wordsText)}</p>
              </div>
              ${bill.notes ? `<p class="text-[11px] text-slate-600 dark:text-slate-300 px-1 break-words"><span class="font-bold text-slate-700 dark:text-slate-200">Note:</span> ${escapeHtml(bill.notes)}</p>` : ''}
            </div>
            ${buildQrCornerHtml(theme.accent, theme.tblBorder, theme.qrBg)}
          </div>
        </div>
      </div>

      ${buildInvoiceFooterHtml()}
    </div>`;
}

/** Neutral Statement Bill UI for mixed combined multi-bills. */
function renderStatementBillSheetHtml(bill: BillSnapshot): string {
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
  const partyEmail = bill.partyEmail && bill.partyEmail.trim().toLowerCase() !== String(bill.party || '').trim().toLowerCase()
    ? bill.partyEmail
    : '';
  const txLines = bill.transactions || [];

  const txRows = txLines.map((ln, idx) => {
    const lnIn = ln.type === 'in';
    const detailTitle = ln.particulars || (lnIn ? 'Purchase' : 'Sell');
    const itemsSub = Array.isArray(ln.items) && ln.items.length > 1
      ? `<p class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">${ln.items.map((it) => `${escapeHtml(it.itemName)} × ${Number(it.qty || 0)}`).join(' • ')}</p>`
      : '';
    return `<tr class="${idx % 2 === 1 ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''} border-t border-slate-100 dark:border-slate-800 align-top">
      <td class="py-2 pl-2.5 pr-1.5 font-semibold text-slate-600 dark:text-slate-300 leading-snug">${escapeHtml(formatBillDateTime(ln.date, ln.time))}</td>
      <td class="py-2 pr-1.5 min-w-0 break-words">
        <div class="flex items-center gap-1.5 flex-wrap">
          <span class="px-1.5 py-0.5 rounded text-[8px] font-extrabold uppercase tracking-wider shrink-0 ${lnIn ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800' : 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'}">${lnIn ? 'PURCHASE' : 'SELL'}</span>
          <span class="font-semibold text-slate-800 dark:text-slate-100">${escapeHtml(detailTitle)}</span>
        </div>
        ${itemsSub}
      </td>
      <td class="py-2 px-1 text-center text-slate-500 dark:text-slate-400 whitespace-nowrap">${escapeHtml(ln.mode || 'Cash')}</td>
      <td class="py-2 pl-1.5 pr-2.5 text-right font-bold whitespace-nowrap ${lnIn ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}">${lnIn ? '-' : '+'}${formatINR(ln.amount)}</td>
    </tr>`;
  }).join('');

  return `
    <div class="bill-sheet rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
      <div class="h-1.5 bg-gradient-to-r from-slate-600 via-teal-600 to-slate-700"></div>

      <div class="p-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
        <div class="min-w-0 flex-1 space-y-0.5">
          <h4 class="text-base font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight break-words">${escapeHtml(bill.business?.name || 'Denapawna')}</h4>
          ${bill.business?.address ? `<p class="text-[11px] text-slate-500 dark:text-slate-400 break-words">${escapeHtml(bill.business.address)}</p>` : ''}
          ${bill.business?.phone ? `<p class="text-[11px] text-slate-500 dark:text-slate-400 break-words">${escapeHtml(bill.business.phone)}</p>` : ''}
          ${tax.enabled && tax.number ? `<p class="text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300 pt-0.5 break-words">GSTIN: ${escapeHtml(tax.number)}</p>` : ''}
        </div>
        <div class="text-right shrink-0 max-w-[52%] space-y-0.5">
          <p class="text-[10px] font-extrabold tracking-[0.12em] text-slate-600 dark:text-slate-300">STATEMENT</p>
          <p class="text-xs font-mono font-extrabold text-slate-900 dark:text-white">#${escapeHtml(invNo)}</p>
          <p class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 break-words">${escapeHtml(formattedDate)}</p>
          <p class="text-[10px] font-bold text-slate-400">${txLines.length} entries</p>
        </div>
      </div>

      <div class="bill-pad p-4 space-y-3.5">
        <div class="px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
          <p class="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Party</p>
          <p class="text-sm font-extrabold text-slate-900 dark:text-white break-words">${escapeHtml(bill.party)}</p>
          ${partyEmail ? `<p class="text-[10px] text-slate-500 dark:text-slate-400 break-words">${escapeHtml(partyEmail)}</p>` : ''}
        </div>

        <div class="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-xs">
              <thead class="bg-slate-50 dark:bg-slate-800/80">
                <tr class="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th class="py-2 pl-2.5 pr-1.5 text-left">Date</th>
                  <th class="py-2 pr-1.5 text-left">Details</th>
                  <th class="py-2 px-1 text-center">Mode</th>
                  <th class="py-2 pl-1.5 pr-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>${txRows}</tbody>
            </table>
          </div>
        </div>

        ${paymentsSectionHtml}

        <div class="bill-no-break space-y-2 pt-0.5">
          <div class="space-y-1.5 text-xs">
            <div class="flex justify-between text-rose-700 dark:text-rose-400 px-1"><span>Purchase</span><span class="font-bold">-${formatINR(totalIn)}</span></div>
            <div class="flex justify-between text-emerald-700 dark:text-emerald-400 px-1"><span>Sell</span><span class="font-bold">+${formatINR(totalOut)}</span></div>
            <div class="bill-total-banner p-3 rounded-xl bg-gradient-to-r from-slate-700 to-slate-800 text-white flex items-center justify-between gap-2 shadow-sm">
              <span class="text-[10px] font-extrabold uppercase tracking-wider">${netLabel}</span>
              <span class="text-lg font-extrabold whitespace-nowrap">${formatINR(grandTotal)}</span>
            </div>
          </div>

          <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div class="min-w-0 space-y-1.5">
              <div class="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                <p class="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Amount in Words</p>
                <p class="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-snug mt-0.5 break-words">${escapeHtml(wordsText)}</p>
              </div>
              ${bill.notes ? `<p class="text-[11px] text-slate-600 dark:text-slate-300 px-1 break-words"><span class="font-bold text-slate-700 dark:text-slate-200">Note:</span> ${escapeHtml(bill.notes)}</p>` : ''}
            </div>
            ${buildQrCornerHtml('text-slate-600 dark:text-slate-300', 'border-slate-200 dark:border-slate-700', 'bg-slate-50/70 dark:bg-slate-800/40')}
          </div>
        </div>
      </div>

      ${buildInvoiceFooterHtml()}
    </div>`;
}

/** Renders distinct, professional digital bill UIs for Purchase, Sell, and mixed Statement bills. */
export function renderBillSheetHtml(bill: BillSnapshot, _opts?: BillSheetOptions): string {
  const { isMixed } = getBillTotals(bill);
  if (isMixed) return renderStatementBillSheetHtml(bill);
  return renderStandardBillSheetHtml(bill, bill.type === 'in');
}
