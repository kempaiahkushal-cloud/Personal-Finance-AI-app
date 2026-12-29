import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  BarChart, Bar, Cell,
} from 'recharts';
import { money, moneyK, monthLabel, catLabel, catHex, HEX } from '../lib.js';
import './Charts.css';

// recharts renders colors as SVG attributes -> must be hex, not CSS var().
const axisStyle = { fontSize: 12, fill: HEX.axis };

function CardHead({ title, hint }) {
  return (
    <div className="chart__head">
      <h3 className="chart__title">{title}</h3>
      {hint && <span className="chart__hint">{hint}</span>}
    </div>
  );
}

function MoneyTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="tt">
      <div className="tt__label">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="tt__row">
          <span className="tt__dot" style={{ background: p.color || p.fill }} />
          <span className="tt__nm">{p.name}</span>
          <span className="tt__val mono">{money(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

export function IncomeExpenseChart({ data }) {
  const rows = (data ?? []).map((d) => ({ ...d, m: monthLabel(d.month) }));
  return (
    <section className="card chart">
      <CardHead title="Income vs. spending" hint="Last 12 months" />
      <ResponsiveContainer width="100%" height={260}>
        <AreaChart data={rows} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id="gInc" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={HEX.success} stopOpacity={0.35} />
              <stop offset="100%" stopColor={HEX.success} stopOpacity={0} />
            </linearGradient>
            <linearGradient id="gExp" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={HEX.danger} stopOpacity={0.30} />
              <stop offset="100%" stopColor={HEX.danger} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={HEX.grid} vertical={false} />
          <XAxis dataKey="m" tick={axisStyle} axisLine={false} tickLine={false} />
          <YAxis tick={axisStyle} axisLine={false} tickLine={false}
            tickFormatter={moneyK} width={48} />
          <Tooltip content={<MoneyTooltip />} />
          <Area type="monotone" dataKey="income" name="Income" stroke={HEX.success}
            strokeWidth={2} fill="url(#gInc)" />
          <Area type="monotone" dataKey="expense" name="Spending" stroke={HEX.danger}
            strokeWidth={2} fill="url(#gExp)" />
        </AreaChart>
      </ResponsiveContainer>
      <div className="chart__legend">
        <span><i style={{ background: HEX.success }} /> Income</span>
        <span><i style={{ background: HEX.danger }} /> Spending</span>
      </div>
    </section>
  );
}

export function CategoryChart({ data }) {
  const rows = (data ?? [])
    .filter((d) => d.category !== 'income')
    .map((d) => ({ ...d, label: catLabel(d.category) }));
  return (
    <section className="card chart">
      <CardHead title="Spending by category" hint="All-time" />
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={HEX.grid} horizontal={false} />
          <XAxis type="number" tick={axisStyle} axisLine={false} tickLine={false}
            tickFormatter={moneyK} />
          <YAxis type="category" dataKey="label" tick={axisStyle} axisLine={false}
            tickLine={false} width={92} />
          <Tooltip content={<MoneyTooltip />} cursor={{ fill: 'rgba(255,255,255,.03)' }} />
          <Bar dataKey="total" name="Spent" radius={[0, 6, 6, 0]} barSize={18}>
            {rows.map((r) => <Cell key={r.category} fill={catHex(r.category)} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </section>
  );
}
