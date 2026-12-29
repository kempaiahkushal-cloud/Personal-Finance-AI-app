import { useEffect, useState, useCallback } from 'react';
import AppShell from '../components/AppShell.jsx';
import { api } from '../api.js';
import { money } from '../lib.js';
import {
  IconWallet, IconPlus, IconEdit, IconTrash, IconCheck, IconX, IconAlert,
} from '../components/Icons.jsx';
import './Accounts.css';
import './Transactions.css'; // reuse .field, .tx-input, .select, .toast, .btn-sm, .icon-btn

const TYPES = ['bank', 'cash', 'credit', 'investment', 'other'];
const emptyForm = () => ({ name: '', type: 'bank', openingBalance: '', color: '#38BDF8' });

export default function Accounts() {
  const [accounts, setAccounts] = useState([]);
  const [combined, setCombined] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editVal, setEditVal] = useState('');

  const flash = (msg, kind = 'ok') => { setToast({ msg, kind }); setTimeout(() => setToast(null), 2400); };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listAccounts();
      setAccounts(res.data);
      setCombined(res.combined);
    } catch (e) { flash(e.message, 'err'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const create = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return flash('Enter an account name', 'err');
    try {
      await api.createAccount({
        name: form.name.trim(),
        type: form.type,
        openingBalance: Number(form.openingBalance) || 0,
        color: form.color,
      });
      setForm(emptyForm()); setShowForm(false);
      flash('Account added');
      await load();
    } catch (e) { flash(e.message, 'err'); }
  };

  const saveEdit = async (a) => {
    try {
      await api.updateAccount(a._id, { openingBalance: Number(editVal) });
      setEditId(null);
      flash('Account updated');
      await load();
    } catch (e) { flash(e.message, 'err'); }
  };

  const remove = async (a) => {
    if (!window.confirm(`Delete the "${a.name}" account?`)) return;
    try {
      await api.deleteAccount(a._id);
      flash('Account deleted');
      await load();
    } catch (e) { flash(e.message, 'err'); }
  };

  const newBtn = (
    <button className="btn-sm btn-primary" onClick={() => setShowForm((s) => !s)}>
      <IconPlus size={15} /> New account
    </button>
  );

  return (
    <AppShell actions={newBtn}>
      {/* combined balance */}
      <section className="card acc-combined">
        <div>
          <div className="acc-combined__label">Combined balance</div>
          <div className="acc-combined__val">{money(combined)}</div>
        </div>
        <div className="acc-combined__count">{accounts.length} account{accounts.length === 1 ? '' : 's'}</div>
      </section>

      {showForm && (
        <section className="card" style={{ padding: 'var(--sp-4) var(--sp-5)', marginBottom: 'var(--sp-4)' }}>
          <form className="acc-form" onSubmit={create}>
            <div className="field">
              <label className="field__label">Name</label>
              <input className="tx-input" placeholder="e.g. Savings" value={form.name} onChange={set('name')} />
            </div>
            <div className="field">
              <label className="field__label">Type</label>
              <select className="select" value={form.type} onChange={set('type')}>
                {TYPES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="field__label">Opening balance</label>
              <input className="tx-input" type="number" placeholder="0" value={form.openingBalance} onChange={set('openingBalance')} />
            </div>
            <button className="btn-sm btn-primary" type="submit"><IconPlus size={15} /> Add</button>
          </form>
        </section>
      )}

      {loading ? (
        <div className="tx-empty">Loading…</div>
      ) : accounts.length === 0 ? (
        <div className="card tx-empty">No accounts yet. Add one to start tracking balances.</div>
      ) : (
        <div className="acc-grid">
          {accounts.map((a) => (
            <div className="card acc-card" key={a._id}>
              <div className="acc-card__head">
                <span className="acc-card__icon" style={{ background: a.color }}><IconWallet size={19} /></span>
                <div>
                  <div className="acc-card__name">{a.name}</div>
                  <div className="acc-card__type">{a.type}</div>
                </div>
                <span className="acc-card__actions">
                  <button className="icon-btn" aria-label="Edit opening balance"
                    onClick={() => { setEditId(a._id); setEditVal(String(a.openingBalance)); }}>
                    <IconEdit size={15} />
                  </button>
                  <button className="icon-btn danger" aria-label="Delete" onClick={() => remove(a)}>
                    <IconTrash size={15} />
                  </button>
                </span>
              </div>

              <div className={`acc-card__bal ${a.balance < 0 ? 'neg' : ''}`}>{money(a.balance)}</div>

              {editId === a._id ? (
                <div className="acc-edit">
                  <span style={{ fontSize: 12, color: 'var(--fg-muted)' }}>Opening</span>
                  <input type="number" value={editVal} autoFocus onChange={(e) => setEditVal(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && saveEdit(a)} />
                  <button className="icon-btn" onClick={() => saveEdit(a)} aria-label="Save"><IconCheck size={15} /></button>
                  <button className="icon-btn" onClick={() => setEditId(null)} aria-label="Cancel"><IconX size={15} /></button>
                </div>
              ) : (
                <div className="acc-flow">
                  <span className="in"><em>In</em><b>{money(a.income)}</b></span>
                  <span className="out"><em>Out</em><b>{money(a.expense)}</b></span>
                  <span><em>Txns</em><b>{a.txnCount}</b></span>
                </div>
              )}
            </div>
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
