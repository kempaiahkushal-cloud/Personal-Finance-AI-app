import { useEffect, useMemo, useState, useCallback } from 'react';
import AppShell from '../components/AppShell.jsx';
import { api } from '../api.js';
import { catColor, catLabel, money } from '../lib.js';
import { getCurrency } from '../lib.js';
import {
  IconEdit, IconTrash, IconCheck, IconX, IconAlert, IconWallet, IconPlus,
} from '../components/Icons.jsx';
import './Budgets.css';
import './Transactions.css'; // reuse .select, .tx-input, .toast, .btn-sm, .field

const thisMonth = () => new Date().toISOString().slice(0, 7);

function monthName(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

export default function Budgets() {
  const [month, setMonth] = useState(thisMonth());
  const [budgets, setBudgets] = useState([]);
  const [totals, setTotals] = useState({ limit: 0, spent: 0, remaining: 0 });
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // set-budget form
  const [newCat, setNewCat] = useState('');
  const [newLimit, setNewLimit] = useState('');
  // inline edit
  const [editId, setEditId] = useState(null);
  const [editVal, setEditVal] = useState('');

  const flash = (msg, kind = 'ok') => { setToast({ msg, kind }); setTimeout(() => setToast(null), 2400); };

  const loadBudgets = useCallback(async (m) => {
    setLoading(true);
    try {
      const res = await api.listBudgets(m);
      setBudgets(res.data);
      setTotals(res.totals);
    } catch (e) { flash(e.message, 'err'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadBudgets(month); }, [month, loadBudgets]);
  useEffect(() => { api.listCategories().then((c) => setCategories(c.data)).catch(() => {}); }, []);

  // Expense categories that don't yet have a budget → available to add.
  const available = useMemo(() => {
    const have = new Set(budgets.map((b) => b.category));
    return categories.filter((c) => c.type === 'expense' && !have.has(c.name));
  }, [categories, budgets]);

  const addBudget = async (e) => {
    e.preventDefault();
    if (!newCat || !newLimit || Number(newLimit) < 0) return flash('Pick a category and amount', 'err');
    try {
      await api.upsertBudget({ category: newCat, monthlyLimit: Number(newLimit) });
      setNewCat(''); setNewLimit('');
      flash('Budget set');
      await loadBudgets(month);
    } catch (e) { flash(e.message, 'err'); }
  };

  const saveEdit = async (b) => {
    try {
      await api.updateBudget(b._id, { monthlyLimit: Number(editVal) });
      setEditId(null);
      flash('Budget updated');
      await loadBudgets(month);
    } catch (e) { flash(e.message, 'err'); }
  };

  const remove = async (b) => {
    if (!window.confirm(`Remove the ${catLabel(b.category)} budget?`)) return;
    try {
      await api.deleteBudget(b._id);
      flash('Budget removed');
      await loadBudgets(month);
    } catch (e) { flash(e.message, 'err'); }
  };

  const overallPct = totals.limit > 0 ? Math.min(100, (totals.spent / totals.limit) * 100) : 0;
  const overallColor = totals.spent > totals.limit ? 'var(--danger)'
    : overallPct >= 75 ? 'var(--primary)' : 'var(--success)';

  return (
    <AppShell>
      <div className="bud-top">
        <label className="bud-month">
          <IconWallet size={15} />
          <input type="month" value={month} max={thisMonth()} onChange={(e) => setMonth(e.target.value)} />
        </label>
        <span style={{ color: 'var(--fg-muted)', fontSize: 13 }}>
          Budgets in {getCurrency()} · {monthName(month)}
        </span>
      </div>

      {/* summary */}
      <section className="card" style={{ padding: 'var(--sp-5)' }}>
        <div className="bud-summary">
          <div>
            <div className="eyebrow">Spent this month</div>
            <div className="bud-summary__spent">{money(totals.spent)} <small>of {money(totals.limit)}</small></div>
          </div>
          <div className="bud-summary__meta">
            <div className="eyebrow">Remaining</div>
            <div className={`bud-summary__rem ${totals.remaining < 0 ? 'neg' : 'pos'}`}>
              {money(totals.remaining)}
            </div>
          </div>
          <div className="bud-bar">
            <span style={{ width: `${overallPct}%`, background: overallColor }} />
          </div>
        </div>
      </section>

      {/* set a budget */}
      <section className="card" style={{ padding: 'var(--sp-4) var(--sp-5)', margin: 'var(--sp-4) 0' }}>
        <form className="bud-set" onSubmit={addBudget}>
          <div className="field">
            <label className="field__label">Add a budget for…</label>
            <select className="select" value={newCat} onChange={(e) => setNewCat(e.target.value)}>
              <option value="">Choose category…</option>
              {available.map((c) => <option key={c._id} value={c.name}>{catLabel(c.name)}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field__label">Monthly limit</label>
            <input className="tx-input" type="number" min="0" step="1" placeholder="0"
              value={newLimit} onChange={(e) => setNewLimit(e.target.value)} />
          </div>
          <button className="btn-sm btn-primary" type="submit" disabled={!available.length}>
            <IconPlus size={15} /> Set budget
          </button>
        </form>
      </section>

      {/* budget cards */}
      {loading ? (
        <div className="tx-empty">Loading…</div>
      ) : budgets.length === 0 ? (
        <div className="card tx-empty">No budgets yet. Add one above to start tracking.</div>
      ) : (
        <div className="bud-grid">
          {budgets.map((b) => {
            const pct = Math.min(100, b.pct);
            const cls = b.over ? 'over' : b.pct >= 75 ? 'warn' : 'ok';
            return (
              <div className="card bud-card" key={b._id}>
                <div className="bud-card__head">
                  <span className="bud-card__cat">
                    <span className="bud-card__dot" style={{ background: catColor(b.category) }} />
                    {catLabel(b.category)}
                  </span>
                  <span className="bud-card__actions">
                    {editId === b._id ? null : (
                      <>
                        <button className="icon-btn" aria-label="Edit"
                          onClick={() => { setEditId(b._id); setEditVal(String(b.monthlyLimit)); }}>
                          <IconEdit size={15} />
                        </button>
                        <button className="icon-btn danger" aria-label="Remove" onClick={() => remove(b)}>
                          <IconTrash size={15} />
                        </button>
                      </>
                    )}
                  </span>
                </div>

                <div className="bud-card__nums">
                  <span className="bud-card__spent">{money(b.spent)}</span>
                  {editId === b._id ? (
                    <span className="bud-edit">
                      <input type="number" min="0" value={editVal} autoFocus
                        onChange={(e) => setEditVal(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && saveEdit(b)} />
                      <button className="icon-btn" onClick={() => saveEdit(b)} aria-label="Save"><IconCheck size={15} /></button>
                      <button className="icon-btn" onClick={() => setEditId(null)} aria-label="Cancel"><IconX size={15} /></button>
                    </span>
                  ) : (
                    <span className="bud-card__limit">of {money(b.monthlyLimit)}</span>
                  )}
                </div>

                <div className="bud-prog">
                  <span className={cls} style={{ width: `${pct}%` }} />
                </div>

                <div className={`bud-card__foot ${b.over ? 'over' : 'ok'}`}>
                  {b.over
                    ? <><IconAlert size={13} /> Over by {money(Math.abs(b.remaining))}</>
                    : <>{money(b.remaining)} left · {b.pct}% used</>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {toast && (
        <div className={`toast ${toast.kind}`} role="status">
          {toast.kind === 'ok' ? <IconCheck size={15} /> : <IconAlert size={15} />} {toast.msg}
        </div>
      )}
    </AppShell>
  );
}
