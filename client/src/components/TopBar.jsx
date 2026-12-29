import { IconShield, IconSpark } from './Icons.jsx';
import './TopBar.css';

export default function TopBar({ users, activeId, onSelect }) {
  return (
    <header className="topbar">
      <div className="topbar__brand">
        <div className="topbar__logo"><IconSpark size={20} /></div>
        <div>
          <div className="topbar__name">FinanceAI</div>
          <div className="topbar__tag">Federated forecasting · Explainable insights</div>
        </div>
      </div>

      <div className="topbar__right">
        <span className="pill topbar__privacy" title="Data stays on each client device; only model updates are shared.">
          <IconShield size={14} /> Privacy-preserving (Federated)
        </span>

        <div className="userswitch" role="tablist" aria-label="Select user">
          {users.map((u) => (
            <button
              key={u.externalId}
              role="tab"
              aria-selected={u.externalId === activeId}
              className={`userswitch__btn ${u.externalId === activeId ? 'is-active' : ''}`}
              onClick={() => onSelect(u.externalId)}
            >
              <span className="userswitch__avatar" style={{ background: avatarColor(u.externalId) }}>
                {initials(u.name)}
              </span>
              <span className="userswitch__meta">
                <span className="userswitch__nm">{u.name.split(' ')[0]}</span>
                <span className="userswitch__role">{u.profileLabel}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}

function initials(name) {
  return name.split(/[\s&]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}
function avatarColor(id) {
  return { user_1: 'var(--accent)', user_2: 'var(--success)', user_3: 'var(--c-dining)' }[id] || 'var(--muted)';
}
