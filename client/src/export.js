// Client-side export helpers: CSV download + a printable (Save-as-PDF) report.
import { money, getCurrency, catLabel } from './lib.js';

function csvEscape(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Download the given transactions as a CSV file. */
export function downloadTransactionsCSV(transactions, filename = 'transactions.csv') {
  const header = ['date', 'type', 'category', 'amount', 'account', 'description'];
  const lines = [header.join(',')];
  for (const t of transactions) {
    lines.push([
      new Date(t.date).toISOString().slice(0, 10),
      t.type,
      t.category,
      t.amount,
      csvEscape(t.accountId || ''),
      csvEscape(t.description || ''),
    ].join(','));
  }
  triggerDownload(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }), filename);
}

/**
 * Open a clean, printable summary report in a new window and invoke print, so
 * the user can Save as PDF. Falls back gracefully if popups are blocked.
 */
export function printSummaryReport({ user, summary, accounts, forecast }) {
  const win = window.open('', '_blank', 'width=800,height=1000');
  if (!win) {
    alert('Please allow pop-ups to generate the PDF report.');
    return;
  }
  const cur = getCurrency();
  const byCat = (summary?.byCategory ?? []).slice().sort((a, b) => b.total - a.total);
  const catRows = byCat.map((c) =>
    `<tr><td>${catLabel(c.category)}</td><td class="r">${money(c.total)}</td></tr>`).join('');
  const acctRows = (accounts?.data ?? []).map((a) =>
    `<tr><td>${a.name}</td><td>${a.type}</td><td class="r">${money(a.balance)}</td></tr>`).join('');
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>FinanceAI Report</title>
  <style>
    * { font-family: -apple-system, Segoe UI, Roboto, sans-serif; }
    body { margin: 40px; color: #0f172a; }
    h1 { margin: 0 0 4px; font-size: 22px; }
    .muted { color: #64748b; font-size: 13px; }
    h2 { font-size: 14px; text-transform: uppercase; letter-spacing: .05em; color: #64748b; margin: 28px 0 8px; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    td, th { padding: 7px 4px; border-bottom: 1px solid #eef2f7; text-align: left; }
    .r { text-align: right; font-variant-numeric: tabular-nums; }
    .cur { color: #b45309; font-weight: 600; }
  </style></head><body>
    <h1>FinanceAI — Financial Summary</h1>
    <div class="muted">${user?.name || ''} · ${user?.email || ''} · Generated ${today} · Currency ${cur}</div>
    ${forecast ? `<h2>Next 30-day forecast</h2>
      <p class="cur" style="font-size:20px;margin:4px 0">${money(forecast.prediction)}</p>
      <div class="muted">${forecast.explanation || ''}</div>` : ''}
    <h2>Accounts</h2>
    <table><tr><th>Account</th><th>Type</th><th class="r">Balance</th></tr>${acctRows}
      ${accounts ? `<tr><td colspan="2"><b>Combined</b></td><td class="r"><b>${money(accounts.combined)}</b></td></tr>` : ''}</table>
    <h2>Spending by category (all time)</h2>
    <table><tr><th>Category</th><th class="r">Total</th></tr>${catRows}</table>
    <script>window.onload = () => { window.print(); };<\/script>
  </body></html>`);
  win.document.close();
}
