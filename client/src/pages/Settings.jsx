import { useState } from 'react';
import AppShell from '../components/AppShell.jsx';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';
import { downloadTransactionsCSV, printSummaryReport } from '../export.js';
import {
  IconUser, IconCheck, IconAlert, IconLogout, IconList, IconWallet,
} from '../components/Icons.jsx';
import './Transactions.css'; // reuse .field, .tx-input, .select, .toast, .btn-sm
import './Settings.css';

const CURRENCIES = ['USD', 'INR', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD'];

export default function Settings() {
  const { user, logout, updateProfile } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [currency, setCurrency] = useState(user?.currency || 'USD');
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);

  const flash = (msg, kind = 'ok') => { setToast({ msg, kind }); setTimeout(() => setToast(null), 2400); };

  const saveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({ name: name.trim(), currency });
      flash('Profile saved');
    } catch (err) { flash(err.message, 'err'); }
    finally { setSaving(false); }
  };

  const exportCSV = async () => {
    setBusy(true);
    try {
      const { data } = await api.listTransactions({ limit: 5000 });
      downloadTransactionsCSV(data, `finance-transactions-${new Date().toISOString().slice(0, 10)}.csv`);
      flash(`Exported ${data.length} transactions`);
    } catch (err) { flash(err.message, 'err'); }
    finally { setBusy(false); }
  };

  const exportPDF = async () => {
    setBusy(true);
    try {
      const [summary, accounts, forecast] = await Promise.all([
        api.summary(),
        api.listAccounts().catch(() => null),
        api.latestInsight().catch(() => null),
      ]);
      printSummaryReport({ user, summary, accounts, forecast });
    } catch (err) { flash(err.message, 'err'); }
    finally { setBusy(false); }
  };

  return (
    <AppShell>
      <div className="settings">
        {/* profile */}
        <section className="card settings__card">
          <h3 className="settings__title"><IconUser size={16} /> Profile</h3>
          <form onSubmit={saveProfile}>
            <div className="field">
              <label className="field__label">Name</label>
              <input className="tx-input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <label className="field__label">Email</label>
              <input className="tx-input" value={user?.email || ''} disabled
                style={{ opacity: .6, cursor: 'not-allowed' }} />
            </div>
            <div className="field">
              <label className="field__label">Currency</label>
              <select className="select" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <p className="settings__hint">Changes how amounts are displayed across the app.</p>
            </div>
            <button className="btn-sm btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </form>
        </section>

        {/* export */}
        <section className="card settings__card">
          <h3 className="settings__title"><IconList size={16} /> Export</h3>
          <p className="settings__hint" style={{ marginBottom: 'var(--sp-4)' }}>
            Download your data or generate a printable summary report.
          </p>
          <div className="settings__row">
            <button className="btn-sm btn-ghost" onClick={exportCSV} disabled={busy}>
              <IconList size={15} /> Export transactions (CSV)
            </button>
            <button className="btn-sm btn-ghost" onClick={exportPDF} disabled={busy}>
              <IconWallet size={15} /> Summary report (PDF)
            </button>
          </div>
        </section>

        {/* account */}
        <section className="card settings__card">
          <h3 className="settings__title">Account</h3>
          <p className="settings__hint" style={{ marginBottom: 'var(--sp-4)' }}>
            Signed in as <b>{user?.email}</b>.
          </p>
          <button className="btn-sm settings__logout" onClick={logout}>
            <IconLogout size={15} /> Sign out
          </button>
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
