import toast from 'react-hot-toast';

const escapeHtml = (val: unknown): string =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export type ReportPeriod = 'daily' | 'monthly' | 'yearly';

export interface PeriodReportRow {
  key: string; // YYYY-MM-DD | YYYY-MM | YYYY
  label: string;
  count: number;
  sellCount: number;
  purchaseCount: number;
  sellTotal: number;
  purchaseTotal: number;
  cogs: number;
  sellDiscounts: number;
  totalDiscounts: number;
  grossProfit: number;
  profitMargin: number;
  dueCollected: number;
  duePaid: number;
  pendingCollect: number;
  pendingPay: number;
  moneyIn: number;
  moneyOut: number;
  netCashflow: number;
  taxSell: number;
  taxPurchase: number;
}

export const formatINR = (n: number) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export const formatCompactINR = (n: number) => {
  const abs = Math.abs(n);
  if (abs >= 1e7) return `${(n / 1e7).toFixed(1)}Cr`;
  if (abs >= 1e5) return `${(n / 1e5).toFixed(1)}L`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return String(Math.round(n));
};

export const getTodayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const shiftDate = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const shiftMonth = (ym: string, months: number) => {
  const [yStr, mStr] = ym.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + months, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const ledgerSign = (t: any): 1 | -1 => {
  if (t?.isDueSettlement) {
    if (t.settlementKind === 'collect') return 1;
    if (t.settlementKind === 'pay') return -1;
    return t.type === 'in' ? 1 : -1;
  }
  return t?.type === 'in' ? -1 : 1;
};

export const getPendingDue = (t: any): number => {
  if (!t || t.isDueSettlement) return 0;
  const base = t.creditAmount !== undefined ? Math.max(0, Number(t.creditAmount) || 0) : 0;
  const settled = Math.max(0, Number(t.settledAmount) || 0);
  return Math.max(0, Math.round((base - settled) * 100) / 100);
};

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export function emptyPeriodRow(key: string, label: string): PeriodReportRow {
  return {
    key,
    label,
    count: 0,
    sellCount: 0,
    purchaseCount: 0,
    sellTotal: 0,
    purchaseTotal: 0,
    cogs: 0,
    sellDiscounts: 0,
    totalDiscounts: 0,
    grossProfit: 0,
    profitMargin: 0,
    dueCollected: 0,
    duePaid: 0,
    pendingCollect: 0,
    pendingPay: 0,
    moneyIn: 0,
    moneyOut: 0,
    netCashflow: 0,
    taxSell: 0,
    taxPurchase: 0,
  };
}

export function aggregateTransactions(
  transactions: any[],
  taxCfg: any,
  key: string,
  label: string,
): PeriodReportRow {
  const row = emptyPeriodRow(key, label);
  for (const t of transactions) {
    const amt = Number(t?.amount || 0);
    const sign = ledgerSign(t);
    const discAmt = Number(t?.discount?.amount || 0);
    const pending = getPendingDue(t);

    row.count += 1;
    row.totalDiscounts += discAmt;
    if (sign > 0) row.moneyIn += amt;
    else row.moneyOut += amt;

    if (t?.isDueSettlement) {
      if (sign > 0) row.dueCollected += amt;
      else row.duePaid += amt;
      continue;
    }

    const tTax = t?.bill?.tax || taxCfg;
    const tRate = Number(tTax?.rate || 0);
    const tTaxAmt = tTax?.enabled && tRate > 0
      ? (tTax.mode === 'exclusive' ? amt * (tRate / 100) : amt - amt / (1 + tRate / 100))
      : 0;

    if (t?.type === 'out') {
      row.sellTotal += amt;
      row.sellCount += 1;
      row.sellDiscounts += discAmt;
      row.pendingCollect += pending;
      row.taxSell += tTaxAmt;
      const items = Array.isArray(t.items) ? t.items : [];
      for (const it of items) {
        row.cogs += Number(it?.cogs || 0);
        row.grossProfit += Number(it?.profit || 0);
      }
    } else {
      row.purchaseTotal += amt;
      row.purchaseCount += 1;
      row.pendingPay += pending;
      row.taxPurchase += tTaxAmt;
    }
  }

  row.grossProfit = round2(row.grossProfit - row.sellDiscounts);
  row.sellTotal = round2(row.sellTotal);
  row.purchaseTotal = round2(row.purchaseTotal);
  row.cogs = round2(row.cogs);
  row.sellDiscounts = round2(row.sellDiscounts);
  row.totalDiscounts = round2(row.totalDiscounts);
  row.dueCollected = round2(row.dueCollected);
  row.duePaid = round2(row.duePaid);
  row.pendingCollect = round2(row.pendingCollect);
  row.pendingPay = round2(row.pendingPay);
  row.moneyIn = round2(row.moneyIn);
  row.moneyOut = round2(row.moneyOut);
  row.netCashflow = round2(row.moneyIn - row.moneyOut);
  row.taxSell = round2(row.taxSell);
  row.taxPurchase = round2(row.taxPurchase);
  row.profitMargin = row.sellTotal > 0 ? Math.round((row.grossProfit / row.sellTotal) * 1000) / 10 : 0;
  return row;
}

export function sumPeriodRows(rows: PeriodReportRow[], key: string, label: string): PeriodReportRow {
  const total = emptyPeriodRow(key, label);
  for (const r of rows) {
    total.count += r.count;
    total.sellCount += r.sellCount;
    total.purchaseCount += r.purchaseCount;
    total.sellTotal += r.sellTotal;
    total.purchaseTotal += r.purchaseTotal;
    total.cogs += r.cogs;
    total.sellDiscounts += r.sellDiscounts;
    total.totalDiscounts += r.totalDiscounts;
    total.grossProfit += r.grossProfit;
    total.dueCollected += r.dueCollected;
    total.duePaid += r.duePaid;
    total.pendingCollect += r.pendingCollect;
    total.pendingPay += r.pendingPay;
    total.moneyIn += r.moneyIn;
    total.moneyOut += r.moneyOut;
    total.taxSell += r.taxSell;
    total.taxPurchase += r.taxPurchase;
  }
  total.sellTotal = round2(total.sellTotal);
  total.purchaseTotal = round2(total.purchaseTotal);
  total.cogs = round2(total.cogs);
  total.sellDiscounts = round2(total.sellDiscounts);
  total.totalDiscounts = round2(total.totalDiscounts);
  total.grossProfit = round2(total.grossProfit);
  total.dueCollected = round2(total.dueCollected);
  total.duePaid = round2(total.duePaid);
  total.pendingCollect = round2(total.pendingCollect);
  total.pendingPay = round2(total.pendingPay);
  total.moneyIn = round2(total.moneyIn);
  total.moneyOut = round2(total.moneyOut);
  total.netCashflow = round2(total.moneyIn - total.moneyOut);
  total.taxSell = round2(total.taxSell);
  total.taxPurchase = round2(total.taxPurchase);
  total.profitMargin = total.sellTotal > 0 ? Math.round((total.grossProfit / total.sellTotal) * 1000) / 10 : 0;
  return total;
}

export function buildDailyBreakdown(
  transactions: any[],
  taxCfg: any,
  selectedMonth: string,
  today: string,
): PeriodReportRow[] {
  const currentMonth = today.slice(0, 7);
  const [yr, mo] = selectedMonth.split('-').map(Number);
  const maxDay = selectedMonth === currentMonth
    ? Number(today.slice(8, 10))
    : (yr && mo ? new Date(yr, mo, 0).getDate() : 30);

  const byDate = new Map<string, any[]>();
  for (const t of transactions) {
    const d = String(t?.date || '');
    if (!d.startsWith(selectedMonth) || d > today) continue;
    const arr = byDate.get(d);
    if (arr) arr.push(t);
    else byDate.set(d, [t]);
  }

  const rows: PeriodReportRow[] = [];
  for (let day = 1; day <= maxDay; day++) {
    const iso = `${selectedMonth}-${String(day).padStart(2, '0')}`;
    const list = byDate.get(iso);
    if (!list || list.length === 0) continue;
    const label = new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      weekday: 'short',
    });
    rows.push(aggregateTransactions(list, taxCfg, iso, label));
  }
  return rows;
}

export function buildMonthlyBreakdown(
  transactions: any[],
  taxCfg: any,
  selectedYear: string,
  today: string,
): PeriodReportRow[] {
  const currentYear = today.slice(0, 4);
  const maxMonth = selectedYear === currentYear ? Number(today.slice(5, 7)) : 12;

  const byMonth = new Map<string, any[]>();
  for (const t of transactions) {
    const d = String(t?.date || '');
    if (!d.startsWith(selectedYear) || d > today) continue;
    const ym = d.slice(0, 7);
    const arr = byMonth.get(ym);
    if (arr) arr.push(t);
    else byMonth.set(ym, [t]);
  }

  const rows: PeriodReportRow[] = [];
  for (let m = 1; m <= maxMonth; m++) {
    const ym = `${selectedYear}-${String(m).padStart(2, '0')}`;
    const list = byMonth.get(ym) || [];
    const label = new Date(Number(selectedYear), m - 1, 1).toLocaleDateString('en-IN', {
      month: 'short',
      year: 'numeric',
    });
    rows.push(aggregateTransactions(list, taxCfg, ym, label));
  }
  return rows;
}

export function buildYearlyBreakdown(
  transactions: any[],
  taxCfg: any,
  yearOptions: string[],
  today: string,
): PeriodReportRow[] {
  const byYear = new Map<string, any[]>();
  for (const t of transactions) {
    const d = String(t?.date || '');
    if (!d || d > today) continue;
    const yr = d.slice(0, 4);
    const arr = byYear.get(yr);
    if (arr) arr.push(t);
    else byYear.set(yr, [t]);
  }

  const curY = today.slice(0, 4);
  const years = Array.from(new Set([...yearOptions, ...Array.from(byYear.keys())]))
    .filter((y) => y >= '1970' && y <= curY)
    .sort((a, b) => a.localeCompare(b));

  return years.map((yr) => aggregateTransactions(byYear.get(yr) || [], taxCfg, yr, yr));
}

export const csvCell = (val: unknown): string => {
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
};

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  if (rows.length === 0) {
    toast.error('No data to export');
    return;
  }
  const lines = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast.success(`Exported ${filename}`);
}

export const BREAKDOWN_CSV_HEADERS = [
  'Period',
  'Entries',
  'Sell Count',
  'Sell Total',
  'Purchase Count',
  'Purchase Total',
  'COGS',
  'Sell Discounts',
  'Gross Profit',
  'Margin (%)',
  'Due Collected',
  'Due Paid',
  'Pending Collect',
  'Pending Pay',
  'Money In',
  'Money Out',
  'Net Cashflow',
  'Tax on Sell',
  'Tax on Purchase',
];

export function periodRowToCsv(r: PeriodReportRow): Array<unknown> {
  return [
    r.label,
    r.count,
    r.sellCount,
    r.sellTotal,
    r.purchaseCount,
    r.purchaseTotal,
    r.cogs,
    r.sellDiscounts,
    r.grossProfit,
    r.profitMargin,
    r.dueCollected,
    r.duePaid,
    r.pendingCollect,
    r.pendingPay,
    r.moneyIn,
    r.moneyOut,
    r.netCashflow,
    r.taxSell,
    r.taxPurchase,
  ];
}

export function exportPeriodSummaryCsv(filename: string, row: PeriodReportRow) {
  downloadCsv(
    filename,
    ['Metric', 'Value'],
    [
      ['Period', row.label],
      ['Total Entries', row.count],
      ['Sell Bills', row.sellCount],
      ['Total Sell', row.sellTotal],
      ['Purchase Bills', row.purchaseCount],
      ['Total Purchase', row.purchaseTotal],
      ['COGS', row.cogs],
      ['Sell Discounts', row.sellDiscounts],
      ['Gross Profit', row.grossProfit],
      ['Profit Margin (%)', row.profitMargin],
      ['Due Collected', row.dueCollected],
      ['Due Paid', row.duePaid],
      ['Pending Collect', row.pendingCollect],
      ['Pending Pay', row.pendingPay],
      ['Money In', row.moneyIn],
      ['Money Out', row.moneyOut],
      ['Net Cashflow', row.netCashflow],
      ['Tax on Sell', row.taxSell],
      ['Tax on Purchase', row.taxPurchase],
      ['Net Tax Payable', round2(row.taxSell - row.taxPurchase)],
    ],
  );
}

export function printPeriodReport(opts: {
  businessName: string;
  title: string;
  periodLabel: string;
  summary: PeriodReportRow;
  breakdownTitle?: string;
  rows?: PeriodReportRow[];
  taxLabel?: string;
}) {
  const { businessName, title, periodLabel, summary, breakdownTitle, rows, taxLabel = 'GST' } = opts;
  const generated = new Date().toLocaleString('en-IN');

  const tableHtml = rows && rows.length > 0
    ? `
      <h2>${escapeHtml(breakdownTitle || 'Breakdown')}</h2>
      <table>
        <thead>
          <tr>
            <th>Period</th>
            <th class="num">Entries</th>
            <th class="num">Sell (+)</th>
            <th class="num">Purchase (-)</th>
            <th class="num">Profit</th>
            <th class="num">Net</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((r) => `
            <tr>
              <td>${escapeHtml(r.label)}</td>
              <td class="num">${r.count}</td>
              <td class="num em">${escapeHtml(formatINR(r.sellTotal))}</td>
              <td class="num rs">${escapeHtml(formatINR(r.purchaseTotal))}</td>
              <td class="num ${r.grossProfit >= 0 ? 'em' : 'rs'}">${escapeHtml(formatINR(r.grossProfit))}</td>
              <td class="num ${r.netCashflow >= 0 ? 'em' : 'rs'}">${escapeHtml((r.netCashflow > 0 ? '+' : '') + formatINR(r.netCashflow))}</td>
            </tr>
          `).join('')}
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            <td class="num">${summary.count}</td>
            <td class="num em">${escapeHtml(formatINR(summary.sellTotal))}</td>
            <td class="num rs">${escapeHtml(formatINR(summary.purchaseTotal))}</td>
            <td class="num ${summary.grossProfit >= 0 ? 'em' : 'rs'}">${escapeHtml(formatINR(summary.grossProfit))}</td>
            <td class="num ${summary.netCashflow >= 0 ? 'em' : 'rs'}">${escapeHtml((summary.netCashflow > 0 ? '+' : '') + formatINR(summary.netCashflow))}</td>
          </tr>
        </tfoot>
      </table>
    `
    : '';

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)} - ${escapeHtml(periodLabel)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; margin: 24px; font-size: 12px; }
  header { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
  h1 { margin: 0; font-size: 20px; }
  h2 { margin: 18px 0 8px; font-size: 13px; text-transform: uppercase; letter-spacing: .04em; color: #475569; }
  .muted { color: #64748b; font-size: 11px; }
  .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
  .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; }
  .card .k { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 700; }
  .card .v { font-size: 15px; font-weight: 800; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th, td { border-bottom: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; color: #475569; }
  tfoot td { border-top: 2px solid #0f172a; border-bottom: none; font-weight: 800; background: #f8fafc; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .em { color: #059669; }
  .rs { color: #e11d48; }
  @media print { body { margin: 12px; } }
</style>
</head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(businessName || 'Denapawna')}</h1>
      <div class="muted">${escapeHtml(title)} • ${escapeHtml(periodLabel)}</div>
    </div>
    <div class="muted">Generated ${escapeHtml(generated)}</div>
  </header>
  <div class="grid">
    <div class="card"><div class="k">Total Sell (${summary.sellCount})</div><div class="v em">${escapeHtml(formatINR(summary.sellTotal))}</div></div>
    <div class="card"><div class="k">Total Purchase (${summary.purchaseCount})</div><div class="v rs">${escapeHtml(formatINR(summary.purchaseTotal))}</div></div>
    <div class="card"><div class="k">Gross Profit (${summary.profitMargin}%)</div><div class="v ${summary.grossProfit >= 0 ? 'em' : 'rs'}">${escapeHtml(formatINR(summary.grossProfit))}</div></div>
    <div class="card"><div class="k">Net Cashflow</div><div class="v ${summary.netCashflow >= 0 ? 'em' : 'rs'}">${escapeHtml((summary.netCashflow > 0 ? '+' : '') + formatINR(summary.netCashflow))}</div></div>
  </div>
  <div class="grid">
    <div class="card"><div class="k">Due Collected</div><div class="v em">${escapeHtml(formatINR(summary.dueCollected))}</div></div>
    <div class="card"><div class="k">Due Paid</div><div class="v rs">${escapeHtml(formatINR(summary.duePaid))}</div></div>
    <div class="card"><div class="k">Pending Collect</div><div class="v">${escapeHtml(formatINR(summary.pendingCollect))}</div></div>
    <div class="card"><div class="k">Pending Pay</div><div class="v">${escapeHtml(formatINR(summary.pendingPay))}</div></div>
  </div>
  <h2>${escapeHtml(taxLabel)} Summary</h2>
  <table>
    <tbody>
      <tr><td>Tax on Sell</td><td class="num">${escapeHtml(formatINR(summary.taxSell))}</td></tr>
      <tr><td>Tax on Purchase</td><td class="num">${escapeHtml(formatINR(summary.taxPurchase))}</td></tr>
      <tr><td><strong>Net Tax Payable</strong></td><td class="num"><strong>${escapeHtml(formatINR(summary.taxSell - summary.taxPurchase))}</strong></td></tr>
    </tbody>
  </table>
  ${tableHtml}
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    toast.error('Unable to open print preview');
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      toast.error('Print failed on this browser');
    } finally {
      window.setTimeout(() => iframe.remove(), 2000);
    }
  }, 150);
}
