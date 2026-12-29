import { useEffect, useMemo, useState, useCallback } from 'react';
import { api } from '../api.js';
import AppShell from '../components/AppShell.jsx';
import { catColor, catLabel, money2, shortDate } from '../lib.js';
import {
  IconPlus, IconEdit, IconTrash, IconX, IconCheck, IconAlert, IconList,
} from '../components/Icons.jsx';
import './Transactions.css';

const todayISO = () => new Date().toISOString().slice(0, 10);
const emptyForm = () => ({
  type: 'expense', amount: '', category: '', date: todayISO(), description: '', account: '',
  isRecurring: false, frequency: 'monthly',
});

export default function Transactions() {
  const [categories, setCategories] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm());
  const [editingId, setEditingId] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [filterType, setFilterType] = useState('all');
  const [filterCat, setFilterCat] = useState('all');

  // inline "new category"
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCat, setNewCat] = useState('');

  const flash = (msg, kind = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 2600);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cats, tx, accs] = await Promise.all([
        api.listCategories(),
        api.listTransactions({ limit: 2000 }),
        api.listAccounts().catch(() => ({ data: [] })),
      ]);
      setCategories(cats.data);
      setTransactions(tx.data);
      setAccounts(accs.data);
    } catch (e) {
      flash(e.message, 'err');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Categories available for the currently-selected type.
  const typeCats = useMemo(
    () => categories.filter((c) => c.type === form.type),
    [categories, form.type]
  );

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const setType = (type) =>
    setForm((f) => ({ ...f, type, category: '' })); // reset category when type flips

  const validate = () => {
    const e = {};
    const amt = Number(form.amount);
    if (!form.amount || Number.isNaN(amt) || amt <= 0) e.amount = 'Enter an amount greater than 0.';
    if (!form.category) e.category = 'Choose a category.';
    if (!form.date) e.date = 'Pick a date.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const resetForm = () => { setForm(emptyForm()); setEditingId(null); setErrors({}); setShowNewCat(false); };

  const onSubmit = async (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    setBusy(true);
    const payload = {
      type: form.type,
      amount: Number(form.amount),
      category: form.category,
      date: form.date,
      description: form.description.trim(),
      accountId: form.account.trim() || null,
      recurring: { isRecurring: form.isRecurring, frequency: form.frequency },
    };
    try {
      if (editingId) {
        await api.updateTransaction(editingId, payload);
        flash('Transaction updated');
      } else {
        await api.createTransaction(payload);
        flash('Transaction added');
      }
      resetForm();
      await loadAll();
    } catch (e) {
      flash(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const onEdit = (t) => {
    setEditingId(t._id);
    setErrors({});
    setForm({
      type: t.type,
      amount: String(t.amount),
      category: t.category,
      date: new Date(t.date).toISOString().slice(0, 10),
      description: t.description || '',
      account: t.accountId || '',
      isRecurring: t.recurring?.isRecurring || false,
      frequency: t.recurring?.frequency || 'monthly',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onDelete = async (t) => {
    if (!window.confirm(`Delete this ${t.type} of ${money2(t.amount)}?`)) return;
    try {
      await api.deleteTransaction(t._id);
      if (editingId === t._id) resetForm();
      flash('Transaction deleted');
      await loadAll();
    } catch (e) {
      flash(e.message, 'err');
    }
  };

  const addCategory = async () => {
    const name = newCat.trim();
    if (!name) return;
    try {
      const cat = await api.createCategory({ name, type: form.type });
      setCategories((cs) => [...cs, cat]);
      setForm((f) => ({ ...f, category: cat.name }));
      setNewCat(''); setShowNewCat(false);
      flash('Category added');
    } catch (e) {
      flash(e.message, 'err');
    }
  };

  const visible = useMemo(() => transactions.filter((t) =>
    (filterType === 'all' || t.type === filterType) &&
    (filterCat === 'all' || t.category === filterCat)
  ), [transactions, filterType, filterCat]);

  const addBtn = (
    <button className="btn-sm btn-ghost" onClick={resetForm} disabled={!editingId}>
      <IconPlus size={15} /> New
    </button>
  );

  return (
    <AppShell actions={addBtn}>
      <div className="tx-layout">
        {/* ---- entry form ---- */}
        <form className="card tx-form" onSubmit={onSubmit} noValidate style={{ padding: 'var(--sp-5)' }}>
          <div className="tx-form__head">
            <span className="tx-form__title">{editingId ? 'Edit transaction' : 'Add transaction'}</span>
            {editingId && <span className="tx-form__editing"><IconEdit size={12} /> editing</span>}
          </div>

          <div className="seg" role="tablist" aria-label="Transaction type">
            <button type="button" role="tab" aria-selected={form.type === 'expense'}
              className={`seg__btn expense ${form.type === 'expense' ? 'is-active' : ''}`}
              onClick={() => setType('expense')}>Expense</button>
            <button type="button" role="tab" aria-selected={form.type === 'income'}
              className={`seg__btn income ${form.type === 'income' ? 'is-active' : ''}`}
              onClick={() => setType('income')}>Income</button>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="amount">Amount</label>
            <div className="tx-amount-wrap">
              <span className="tx-amount-cur">$</span>
              <input id="amount" type="number" step="0.01" min="0" inputMode="decimal"
                className={`tx-input tx-input--amount ${errors.amount ? 'is-invalid' : ''}`}
                placeholder="0.00" value={form.amount} onChange={set('amount')} onBlur={validate}
                aria-describedby={errors.amount ? 'amount-err' : undefined} />
            </div>
            {errors.amount && <p className="field__error" id="amount-err"><IconAlert size={13} /> {errors.amount}</p>}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="category">Category</label>
            <select id="category" className={`select ${errors.category ? 'is-invalid' : ''}`}
              value={form.category} onChange={set('category')}
              aria-describedby={errors.category ? 'cat-err' : undefined}>
              <option value="">Select a category…</option>
              {typeCats.map((c) => (
                <option key={c._id} value={c.name}>{catLabel(c.name)}</option>
              ))}
            </select>
            {errors.category && <p className="field__error" id="cat-err"><IconAlert size={13} /> {errors.category}</p>}

            {showNewCat ? (
              <div className="cat-add">
                <input className="tx-input" placeholder="New category name" value={newCat}
                  onChange={(e) => setNewCat(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCategory())} />
                <button type="button" className="icon-btn" onClick={addCategory} aria-label="Save category"><IconCheck size={16} /></button>
                <button type="button" className="icon-btn" onClick={() => { setShowNewCat(false); setNewCat(''); }} aria-label="Cancel"><IconX size={16} /></button>
              </div>
            ) : (
              <button type="button" className="link-btn" onClick={() => setShowNewCat(true)}>+ New category</button>
            )}
          </div>

          <div className="tx-row2">
            <div className="field">
              <label className="field__label" htmlFor="date">Date</label>
              <input id="date" type="date" className={`tx-input ${errors.date ? 'is-invalid' : ''}`}
                value={form.date} onChange={set('date')} max={todayISO()} />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="account">Account <span style={{ color: 'var(--fg-faint)' }}>(optional)</span></label>
              {accounts.length ? (
                <select id="account" className="select" value={form.account} onChange={set('account')}>
                  <option value="">None</option>
                  {accounts.map((a) => <option key={a._id} value={a.name}>{a.name}</option>)}
                </select>
              ) : (
                <input id="account" type="text" className="tx-input" placeholder="e.g. Cash"
                  value={form.account} onChange={set('account')} />
              )}
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="note">Note <span style={{ color: 'var(--fg-faint)' }}>(optional)</span></label>
            <input id="note" type="text" className="tx-input" placeholder="e.g. Weekly groceries"
              value={form.description} onChange={set('description')} />
          </div>

          <div className="tx-recur">
            <label className="tx-recur__toggle">
              <input type="checkbox" checked={form.isRecurring}
                onChange={(e) => setForm((f) => ({ ...f, isRecurring: e.target.checked }))} />
              <span>Repeat this transaction</span>
            </label>
            {form.isRecurring && (
              <select className="select" value={form.frequency}
                onChange={(e) => setForm((f) => ({ ...f, frequency: e.target.value }))}>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            )}
          </div>

          <div className="tx-form__actions">
            {editingId && (
              <button type="button" className="btn-sm btn-ghost" onClick={resetForm}>Cancel</button>
            )}
            <button type="submit" className="btn-sm btn-primary" disabled={busy}>
              {busy ? 'Saving…' : editingId ? 'Save changes' : 'Add transaction'}
            </button>
          </div>
        </form>

        {/* ---- list ---- */}
        <section className="card" style={{ padding: 'var(--sp-5)' }}>
          <div className="tx-list__head">
            <h3 className="tx-form__title">All transactions <span style={{ color: 'var(--fg-faint)', fontWeight: 400 }}>· {visible.length}</span></h3>
            <div className="tx-filters">
              <select className="select" value={filterType} onChange={(e) => setFilterType(e.target.value)} aria-label="Filter by type">
                <option value="all">All types</option>
                <option value="expense">Expenses</option>
                <option value="income">Income</option>
              </select>
              <select className="select" value={filterCat} onChange={(e) => setFilterCat(e.target.value)} aria-label="Filter by category">
                <option value="all">All categories</option>
                {categories.map((c) => <option key={c._id} value={c.name}>{catLabel(c.name)}</option>)}
              </select>
            </div>
          </div>

          <div className="tx-table">
            {loading ? (
              <div className="tx-empty">Loading…</div>
            ) : visible.length === 0 ? (
              <div className="tx-empty">
                <IconList size={22} style={{ opacity: .5, marginBottom: 8 }} /><br />
                No transactions match. Add one with the form.
              </div>
            ) : visible.map((t) => (
              <div className="tx-trow" key={t._id}>
                <span className="tx-dot" style={{ background: catColor(t.category) }} />
                <span className="tx-desc">
                  {t.description || catLabel(t.category)}
                  {t.recurring?.isRecurring && <span className="tx-recur-badge" title={`Repeats ${t.recurring.frequency}`}>↻</span>}
                  {t.accountId && <small>{t.accountId}</small>}
                </span>
                <span className="tx-cat">{catLabel(t.category)}</span>
                <span className="tx-date mono">{shortDate(t.date)}</span>
                <span className={`tx-amt mono ${t.type}`}>
                  {t.type === 'income' ? '+' : '−'}{money2(t.amount)}
                </span>
                <span className="tx-actions">
                  <button className="icon-btn" onClick={() => onEdit(t)} aria-label="Edit"><IconEdit size={15} /></button>
                  <button className="icon-btn danger" onClick={() => onDelete(t)} aria-label="Delete"><IconTrash size={15} /></button>
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {toast && (
        <div className={`toast ${toast.kind}`} role="status">
          {toast.kind === 'ok' ? <IconCheck size={15} /> : <IconAlert size={15} />} {toast.msg}
        </div>
      )}
    </AppShell>
  );
}
