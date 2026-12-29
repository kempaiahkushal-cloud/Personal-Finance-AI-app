import { useEffect, useState, useCallback } from 'react';
import AppShell from '../components/AppShell.jsx';
import { api } from '../api.js';
import { money } from '../lib.js';
import {
  IconTrash, IconCheck, IconAlert, IconPlus, IconTrendUp, IconSpark, IconX,
} from '../components/Icons.jsx';
import './Goals.css';
import './Transactions.css'; // reuse .select, .tx-input, .toast, .btn-sm, .field, .icon-btn

const DAYS_PER_MONTH = 30.44;

const monthsToGoal = (remaining, monthly) =>
  monthly > 0 ? remaining / monthly : Infinity;

function etaLabel(months) {
  if (!isFinite(months)) return '—';
  const d = new Date();
  d.setDate(d.getDate() + Math.round(months * DAYS_PER_MONTH));
  return d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
}

function GoalCard({ goal, suggestedMonthly, onUpdate, onDelete }) {
  const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
  const pct = goal.targetAmount > 0
    ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100)) : 0;
  const done = remaining === 0;

  const base = goal.monthlyContribution || 0;
  const baseForSim = base || suggestedMonthly || 0;
  const [extra, setExtra] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [addVal, setAddVal] = useState('');

  const monthsBase = monthsToGoal(remaining, baseForSim);
  const monthsNew = monthsToGoal(remaining, baseForSim + extra);
  const daysSaved = isFinite(monthsBase) ? Math.round((monthsBase - monthsNew) * DAYS_PER_MONTH) : null;

  const sliderMax = Math.max(2000, Math.round((baseForSim || 1000) * 1.5));
  const chips = [Math.round(sliderMax * 0.1), Math.round(sliderMax * 0.25), Math.round(sliderMax * 0.5)];

  const addSavings = () => {
    const amt = Number(addVal);
    if (!amt || amt <= 0) return;
    onUpdate(goal._id, { currentAmount: Math.min(goal.targetAmount, goal.currentAmount + amt) });
    setAddVal(''); setAddOpen(false);
  };

  return (
    <div className="card goal-card">
      <div className="goal-card__head">
        <div>
          <div className="goal-card__name">{goal.name}</div>
          {goal.deadline && (
            <div className="goal-card__deadline">
              Target date · {new Date(goal.deadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </div>
          )}
        </div>
        <span className="goal-card__actions">
          <button className="icon-btn danger" aria-label="Delete goal" onClick={() => onDelete(goal)}>
            <IconTrash size={15} />
          </button>
        </span>
      </div>

      <div className="goal-nums">
        <span className="goal-nums__cur">{money(goal.currentAmount)}</span>
        <span className="goal-nums__tgt">of {money(goal.targetAmount)}</span>
        <span className={`goal-pctbadge ${done ? 'done' : ''}`}>{done ? 'Reached 🎉' : `${pct}%`}</span>
      </div>

      <div className="goal-prog"><span className={done ? 'done' : ''} style={{ width: `${pct}%` }} /></div>

      {!done && (
        <div className="goal-eta">
          At <b>{money(baseForSim)}/mo</b> → done <b>{etaLabel(monthsBase)}</b>
          {!base && suggestedMonthly ? <span className="whatif__eta"> (using suggested rate)</span> : null}
        </div>
      )}

      {/* quick add to savings */}
      {addOpen ? (
        <div className="goal-contrib">
          <input type="number" min="0" placeholder="Amount" value={addVal} autoFocus
            onChange={(e) => setAddVal(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addSavings()} />
          <button className="icon-btn" onClick={addSavings} aria-label="Add"><IconCheck size={15} /></button>
          <button className="icon-btn" onClick={() => setAddOpen(false)} aria-label="Cancel"><IconX size={15} /></button>
        </div>
      ) : (
        !done && <button className="goal-add-btn" onClick={() => setAddOpen(true)}>+ Add to savings</button>
      )}

      {/* what-if simulator */}
      {!done && baseForSim > 0 && (
        <div className="whatif">
          <div className="whatif__title"><IconSpark size={13} /> What-if simulator</div>
          <div className="whatif__row">
            <span style={{ whiteSpace: 'nowrap' }}>Save extra</span>
            <input type="range" min="0" max={sliderMax} step="50" value={extra}
              onChange={(e) => setExtra(Number(e.target.value))} />
            <b style={{ minWidth: 64, textAlign: 'right' }}>{money(extra)}/mo</b>
          </div>
          <div className="whatif__chips">
            {chips.map((c) => (
              <button key={c} className={`whatif__chip ${extra === c ? 'is-active' : ''}`}
                onClick={() => setExtra(c)}>+{money(c)}</button>
            ))}
            <button className={`whatif__chip ${extra === 0 ? 'is-active' : ''}`} onClick={() => setExtra(0)}>reset</button>
          </div>
          <div className="whatif__result" style={{ marginTop: 10 }}>
            {extra > 0 && daysSaved > 0 ? (
              <>Cancel/trim <b>{money(extra)}/mo</b> of spending → reach this goal{' '}
                <b>{daysSaved} days sooner</b>.
                <div className="whatif__eta">New finish: {etaLabel(monthsNew)} (was {etaLabel(monthsBase)})</div>
              </>
            ) : (
              <span className="whatif__eta">Drag the slider to see how trimming spending speeds this up.</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Goals() {
  const [goals, setGoals] = useState([]);
  const [suggested, setSuggested] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', targetAmount: '', currentAmount: '', monthlyContribution: '', deadline: '' });

  const flash = (msg, kind = 'ok') => { setToast({ msg, kind }); setTimeout(() => setToast(null), 2400); };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listGoals();
      setGoals(res.data);
      setSuggested(res.suggestedMonthly || 0);
    } catch (e) { flash(e.message, 'err'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const create = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.targetAmount || Number(form.targetAmount) <= 0) {
      return flash('Enter a name and target amount', 'err');
    }
    try {
      await api.createGoal({
        name: form.name.trim(),
        targetAmount: Number(form.targetAmount),
        currentAmount: Number(form.currentAmount) || 0,
        monthlyContribution: Number(form.monthlyContribution) || 0,
        deadline: form.deadline || null,
      });
      setForm({ name: '', targetAmount: '', currentAmount: '', monthlyContribution: '', deadline: '' });
      setShowForm(false);
      flash('Goal created');
      await load();
    } catch (e) { flash(e.message, 'err'); }
  };

  const onUpdate = async (id, patch) => {
    try { await api.updateGoal(id, patch); flash('Saved'); await load(); }
    catch (e) { flash(e.message, 'err'); }
  };

  const onDelete = async (g) => {
    if (!window.confirm(`Delete the goal "${g.name}"?`)) return;
    try { await api.deleteGoal(g._id); flash('Goal deleted'); await load(); }
    catch (e) { flash(e.message, 'err'); }
  };

  const newBtn = (
    <button className="btn-sm btn-primary" onClick={() => setShowForm((s) => !s)}>
      <IconPlus size={15} /> New goal
    </button>
  );

  return (
    <AppShell actions={newBtn}>
      {showForm && (
        <section className="card" style={{ padding: 'var(--sp-5)', marginBottom: 'var(--sp-4)' }}>
          <form onSubmit={create}>
            <div className="tx-row2" style={{ marginBottom: 'var(--sp-3)' }}>
              <div className="field">
                <label className="field__label">Goal name</label>
                <input className="tx-input" placeholder="e.g. Emergency Fund" value={form.name} onChange={set('name')} />
              </div>
              <div className="field">
                <label className="field__label">Target amount</label>
                <input className="tx-input" type="number" min="0" placeholder="0" value={form.targetAmount} onChange={set('targetAmount')} />
              </div>
            </div>
            <div className="tx-row2" style={{ marginBottom: 'var(--sp-3)' }}>
              <div className="field">
                <label className="field__label">Already saved <span style={{ color: 'var(--fg-faint)' }}>(optional)</span></label>
                <input className="tx-input" type="number" min="0" placeholder="0" value={form.currentAmount} onChange={set('currentAmount')} />
              </div>
              <div className="field">
                <label className="field__label">Monthly saving <span style={{ color: 'var(--fg-faint)' }}>(optional)</span></label>
                <input className="tx-input" type="number" min="0" placeholder={suggested ? `${Math.round(suggested)} suggested` : '0'} value={form.monthlyContribution} onChange={set('monthlyContribution')} />
              </div>
            </div>
            <div className="field" style={{ marginBottom: 'var(--sp-4)' }}>
              <label className="field__label">Target date <span style={{ color: 'var(--fg-faint)' }}>(optional)</span></label>
              <input className="tx-input" type="date" value={form.deadline} onChange={set('deadline')} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn-sm btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
              <button type="submit" className="btn-sm btn-primary">Create goal</button>
            </div>
          </form>
        </section>
      )}

      {loading ? (
        <div className="tx-empty">Loading…</div>
      ) : goals.length === 0 ? (
        <div className="card dash-empty">
          <div className="dash-empty__icon"><IconTrendUp size={26} /></div>
          <h2 className="dash-empty__title">No goals yet</h2>
          <p className="dash-empty__sub">Create a savings goal and use the what-if simulator to see how small changes get you there faster.</p>
          <button className="btn-sm btn-primary" onClick={() => setShowForm(true)}><IconPlus size={16} /> Create a goal</button>
        </div>
      ) : (
        <div className="goal-grid">
          {goals.map((g) => (
            <GoalCard key={g._id} goal={g} suggestedMonthly={suggested} onUpdate={onUpdate} onDelete={onDelete} />
          ))}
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
