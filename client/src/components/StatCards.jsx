import { money } from '../lib.js';
import { IconWallet, IconTrendUp, IconTrendDown, IconSpark } from './Icons.jsx';
import './StatCards.css';

function Stat({ icon, label, value, sub, tone = 'default' }) {
  return (
    <div className={`stat card stat--${tone}`}>
      <div className="stat__icon">{icon}</div>
      <div className="stat__body">
        <div className="eyebrow">{label}</div>
        <div className="stat__value mono">{value}</div>
        {sub && <div className="stat__sub">{sub}</div>}
      </div>
    </div>
  );
}

export default function StatCards({ summary, forecast, loading }) {
  // Latest month income/expense from the monthly summary.
  const months = summary?.byMonth ?? [];
  const last = months[months.length - 1];
  const income = last?.income ?? 0;
  const expense = last?.expense ?? 0;
  const net = income - expense;

  return (
    <div className="stats">
      <Stat tone="income" icon={<IconTrendUp />} label="Income · last month"
        value={loading ? '—' : money(income)} sub={last?.month && labelMonth(last.month)} />
      <Stat tone="expense" icon={<IconTrendDown />} label="Spending · last month"
        value={loading ? '—' : money(expense)} sub={last?.month && labelMonth(last.month)} />
      <Stat tone={net >= 0 ? 'income' : 'expense'} icon={<IconWallet />} label="Net cash flow"
        value={loading ? '—' : money(net)} sub={net >= 0 ? 'Saved' : 'Overspent'} />
      <Stat tone="forecast" icon={<IconSpark />} label="Forecast · next 30 days"
        value={forecast ? money(forecast.prediction) : '—'}
        sub={forecast ? 'AI · federated model' : 'computing…'} />
    </div>
  );
}

function labelMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
}
