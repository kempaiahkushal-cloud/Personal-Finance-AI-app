// Formatting + category metadata shared across components.

export const CATEGORY_META = {
  income:        { label: 'Income',        color: 'var(--success)' },
  rent:          { label: 'Rent/Housing',  color: 'var(--c-rent)' },
  groceries:     { label: 'Groceries',     color: 'var(--c-groceries)' },
  dining:        { label: 'Dining',        color: 'var(--c-dining)' },
  utilities:     { label: 'Utilities',     color: 'var(--c-utilities)' },
  subscriptions: { label: 'Subscriptions', color: 'var(--c-subscriptions)' },
  transport:     { label: 'Transport',     color: 'var(--c-transport)' },
  health:        { label: 'Health',        color: 'var(--c-health)' },
  shopping:      { label: 'Shopping',      color: 'var(--c-shopping)' },
  other:         { label: 'Other',         color: 'var(--c-other)' },
};

export const catLabel = (c) => CATEGORY_META[c]?.label ?? c;
export const catColor = (c) => CATEGORY_META[c]?.color ?? 'var(--fg-muted)';

// Raw hex palette — recharts sets colors as SVG *attributes*, where CSS var()
// does NOT resolve. Use these hex values for any recharts stroke/fill/stop.
export const HEX = {
  success: '#34D399', danger: '#F87171', primary: '#F59E0B', accent: '#8B5CF6',
  border: '#2f3b52', grid: '#2f3b52', axis: '#64748B',
  rent: '#8B5CF6', groceries: '#34D399', dining: '#F59E0B',
  utilities: '#38BDF8', subscriptions: '#F472B6', transport: '#FB923C',
  health: '#2DD4BF', shopping: '#A78BFA', other: '#94A3B8', income: '#34D399',
};
export const catHex = (c) => HEX[c] ?? '#94A3B8';

// Active currency — set once from the authenticated user (see auth.jsx). New
// users default to USD; the seeded demo user is INR (the Kaggle data's currency).
let CURRENCY = 'USD';
export const setCurrency = (c) => { CURRENCY = c || 'USD'; };
export const getCurrency = () => CURRENCY;

const fmt = (n, opts) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency: CURRENCY, ...opts }).format(n ?? 0);

export const money = (n) => fmt(n, { maximumFractionDigits: 0 });
export const money2 = (n) => fmt(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Just the active currency's symbol (e.g. "$", "₹") — for compact chart axes.
export const currencySymbol = () => {
  const parts = new Intl.NumberFormat(undefined, { style: 'currency', currency: CURRENCY })
    .formatToParts(0);
  return parts.find((p) => p.type === 'currency')?.value || '$';
};

// Compact axis label, e.g. "₹75k".
export const moneyK = (v) => `${currencySymbol()}${(v / 1000).toFixed(Math.abs(v) >= 1000 ? 0 : 1)}k`;

export const monthLabel = (ym) => {
  // "2026-08" -> "Aug"
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'short' });
};

export const shortDate = (d) =>
  new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
