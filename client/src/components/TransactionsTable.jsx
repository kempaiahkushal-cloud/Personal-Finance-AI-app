import { money2, catLabel, catColor, shortDate } from '../lib.js';
import { IconAlert } from './Icons.jsx';
import './TransactionsTable.css';

export default function TransactionsTable({ transactions, loading }) {
  const rows = (transactions ?? []).slice(0, 12);
  return (
    <section className="card txn">
      <div className="txn__head">
        <h3 className="txn__title">Recent transactions</h3>
        <span className="txn__count">{loading ? '' : `${transactions?.length ?? 0} total`}</span>
      </div>
      <div className="txn__list" role="table">
        {loading && <div className="txn__empty">Loading…</div>}
        {rows.map((t) => (
          <div className={`txn__row ${t.isAnomaly ? 'is-anomaly' : ''}`} key={t._id} role="row">
            <span className="txn__dot" style={{ background: catColor(t.category) }} />
            <span className="txn__desc">
              {t.description || catLabel(t.category)}
              {t.isAnomaly && (
                <span className="txn__flag"><IconAlert size={12} /> unusual</span>
              )}
            </span>
            <span className="txn__cat">{catLabel(t.category)}</span>
            <span className="txn__date mono">{shortDate(t.date)}</span>
            <span className={`txn__amt mono ${t.type}`}>
              {t.type === 'income' ? '+' : '−'}{money2(t.amount)}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
