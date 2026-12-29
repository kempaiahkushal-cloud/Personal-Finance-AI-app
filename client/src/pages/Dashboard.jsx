import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import AppShell from '../components/AppShell.jsx';
import StatCards from '../components/StatCards.jsx';
import { IncomeExpenseChart, CategoryChart } from '../components/Charts.jsx';
import ForecastCard from '../components/ForecastCard.jsx';
import ExplanationPanel from '../components/ExplanationPanel.jsx';
import TransactionsTable from '../components/TransactionsTable.jsx';
import { IconAlert, IconPlus, IconList } from '../components/Icons.jsx';
import { money2, catLabel, shortDate } from '../lib.js';
import '../App.css';

function AnomalyAlerts({ items }) {
  if (!items?.length) return null;
  return (
    <section className="card anomaly">
      <div className="anomaly__head">
        <span className="pill anomaly__pill"><IconAlert size={14} /> Unusual spending</span>
        <span className="anomaly__count">{items.length} flagged</span>
      </div>
      <div className="anomaly__list">
        {items.slice(0, 4).map((a) => (
          <div className="anomaly__row" key={a._id}>
            <span className="anomaly__desc">{a.description || catLabel(a.category)}</span>
            <span className="anomaly__cat">{catLabel(a.category)}</span>
            <span className="anomaly__mult">{a.timesAvg}× usual</span>
            <span className="anomaly__date mono">{shortDate(a.date)}</span>
            <span className="anomaly__amt mono">{money2(a.amount)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [anomalies, setAnomalies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fcLoading, setFcLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setFcLoading(true); setError(null);
    try {
      // Materialize any due recurring transactions before loading data.
      await api.runRecurring().catch(() => {});

      const [sum, tx, anom] = await Promise.all([
        api.summary(),
        api.listTransactions({ limit: 2000 }),
        api.anomalies().catch(() => ({ data: [] })),
      ]);
      setSummary(sum);
      setTransactions(tx.data);
      setAnomalies(anom.data);
      setLoading(false);

      // Forecast needs transactions; a brand-new account has none (404).
      if (tx.data.length) {
        try {
          const fc = await api.forecast();
          setForecast(fc);
        } catch { setForecast(null); }
      } else {
        setForecast(null);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setFcLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const isEmpty = !loading && transactions.length === 0;

  const addAction = (
    <Link to="/transactions" className="btn-sm btn-primary">
      <IconPlus size={15} /> Add transaction
    </Link>
  );

  return (
    <AppShell actions={addAction}>
      {isEmpty ? (
        <div className="card dash-empty">
          <div className="dash-empty__icon"><IconList size={26} /></div>
          <h2 className="dash-empty__title">No transactions yet</h2>
          <p className="dash-empty__sub">
            Add your income and expenses to unlock spending charts and your
            explainable 30-day AI forecast.
          </p>
          <Link to="/transactions" className="btn-sm btn-primary">
            <IconPlus size={16} /> Add your first transaction
          </Link>
        </div>
      ) : (
        <>
          {error && (
            <div className="app__error card">
              <IconAlert size={18} /> <span>{error}</span>
            </div>
          )}

          <StatCards summary={summary} forecast={forecast} loading={loading} />

          <AnomalyAlerts items={anomalies} />

          <div className="app__grid">
            <div className="app__col-main">
              <IncomeExpenseChart data={summary?.byMonth} />
              <CategoryChart data={summary?.byCategory} />
              <TransactionsTable transactions={transactions} loading={loading} />
            </div>

            <aside className="app__col-side">
              <ForecastCard forecast={forecast} loading={fcLoading} />
              <ExplanationPanel forecast={forecast} loading={fcLoading} />
            </aside>
          </div>
        </>
      )}
    </AppShell>
  );
}
