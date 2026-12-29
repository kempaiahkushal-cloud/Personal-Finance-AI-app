import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import {
  IconSpark, IconGrid, IconList, IconLogout, IconShield,
  IconWallet, IconTrendUp, IconTag, IconSettings,
} from './Icons.jsx';
import './AppShell.css';

// Nav items. `soon: true` marks features arriving in later phases (disabled).
const NAV = [
  { to: '/', label: 'Dashboard', icon: IconGrid, end: true },
  { to: '/transactions', label: 'Transactions', icon: IconList },
  { to: '/accounts', label: 'Accounts', icon: IconWallet },
  { to: '/budgets', label: 'Budgets', icon: IconTag },
  { to: '/goals', label: 'Goals', icon: IconTrendUp },
  { to: '/settings', label: 'Settings', icon: IconSettings },
];

const PAGE_META = {
  '/': { title: 'Dashboard', sub: 'Your spending, forecast and explanations' },
  '/transactions': { title: 'Transactions', sub: 'Add, edit and review your transactions' },
  '/accounts': { title: 'Accounts', sub: 'Balances across your cash, bank and cards' },
  '/budgets': { title: 'Budgets', sub: 'Track spending against your monthly limits' },
  '/goals': { title: 'Goals', sub: 'Savings goals and what-if planning' },
  '/settings': { title: 'Settings', sub: 'Profile, currency and data export' },
};

function initials(name = '') {
  return name.split(/[\s&]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'U';
}

export default function AppShell({ children, actions }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const meta = PAGE_META[location.pathname] || { title: '', sub: '' };

  return (
    <div className="shell">
      {open && <div className="side__backdrop" onClick={() => setOpen(false)} />}
      <aside className={`side ${open ? 'is-open' : ''}`}>
        <div className="side__brand">
          <div className="side__logo"><IconSpark size={18} /></div>
          <div>
            <div className="side__name">FinanceAI</div>
            <div className="side__tag">FL · XAI</div>
          </div>
        </div>

        <nav className="side__nav" onClick={() => setOpen(false)}>
          <div className="side__label">Overview</div>
          {NAV.map(({ to, label, icon: Icon, end, soon }) =>
            soon ? (
              <span key={to} className="navlink is-disabled" aria-disabled="true">
                <Icon size={18} /> {label}
                <span className="navlink__soon">soon</span>
              </span>
            ) : (
              <NavLink key={to} to={to} end={end}
                className={({ isActive }) => `navlink ${isActive ? 'is-active' : ''}`}>
                <Icon size={18} /> {label}
              </NavLink>
            )
          )}
        </nav>

        <div className="side__spacer" />

        <span className="pill" style={{ marginBottom: 'var(--sp-3)', justifyContent: 'center' }}>
          <IconShield size={13} /> Privacy-preserving
        </span>

        <div className="side__user">
          <div className="side__avatar">{initials(user?.name)}</div>
          <div className="side__umeta">
            <div className="side__uname">{user?.name}</div>
            <div className="side__uemail">{user?.email}</div>
          </div>
          <button className="side__logout" onClick={logout} aria-label="Sign out" title="Sign out">
            <IconLogout size={17} />
          </button>
        </div>
      </aside>

      <div className="shell__main">
        <header className="shell__topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button className="side__toggle" onClick={() => setOpen(true)} aria-label="Open menu">
              <IconList size={20} />
            </button>
            <div>
              <div className="shell__pagetitle">{meta.title}</div>
              {meta.sub && <div className="shell__pagesub">{meta.sub}</div>}
            </div>
          </div>
          {actions && <div className="shell__actions">{actions}</div>}
        </header>

        <main className="shell__body">{children}</main>
      </div>
    </div>
  );
}
