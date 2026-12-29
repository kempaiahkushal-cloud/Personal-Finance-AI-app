import { IconSpark, IconShield, IconBrain, IconTrendUp } from '../components/Icons.jsx';
import './Auth.css';

/** Shared left brand panel + right content slot for the Login/Signup screens. */
export default function AuthLayout({ children }) {
  return (
    <div className="auth">
      <aside className="auth__aside">
        <div className="auth__brand">
          <div className="auth__logo"><IconSpark size={20} /></div>
          <div>
            <div className="auth__brandname">FinanceAI</div>
            <div className="auth__brandtag">Federated forecasting · Explainable insights</div>
          </div>
        </div>

        <div className="auth__pitch">
          <h1>Your money, forecast with <em>explainable AI</em>.</h1>
          <p>
            Track spending, set budgets and goals, and get a 30-day forecast you
            can actually understand — every prediction comes with the reasons behind it.
          </p>
        </div>

        <div className="auth__points">
          <div className="auth__point"><IconTrendUp size={16} /> 30-day spending forecast</div>
          <div className="auth__point"><IconBrain size={16} /> SHAP explanations for every prediction</div>
          <div className="auth__point"><IconShield size={16} /> Privacy-preserving federated model</div>
        </div>
      </aside>

      <main className="auth__main">
        <div className="auth__card card" style={{ padding: 'var(--sp-6) var(--sp-6)' }}>
          {children}
        </div>
      </main>
    </div>
  );
}
