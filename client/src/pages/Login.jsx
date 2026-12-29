import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import AuthLayout from './AuthLayout.jsx';
import { IconMail, IconLock, IconAlert } from '../components/Icons.jsx';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [fieldErr, setFieldErr] = useState({});
  const [formErr, setFormErr] = useState('');
  const [busy, setBusy] = useState(false);

  const validate = () => {
    const e = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = 'Enter a valid email address.';
    if (!password) e.password = 'Enter your password.';
    setFieldErr(e);
    return Object.keys(e).length === 0;
  };

  const onSubmit = async (ev) => {
    ev.preventDefault();
    setFormErr('');
    if (!validate()) return;
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setFormErr(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <h2 className="auth__title">Welcome back</h2>
      <p className="auth__sub">Sign in to your FinanceAI account.</p>

      {formErr && (
        <div className="auth__alert" role="alert">
          <IconAlert size={16} /> <span>{formErr}</span>
        </div>
      )}

      <form onSubmit={onSubmit} noValidate>
        <div className="field">
          <label className="field__label" htmlFor="email">Email</label>
          <div className="field__wrap">
            <span className="field__icon"><IconMail size={16} /></span>
            <input
              id="email" type="email" className={`input ${fieldErr.email ? 'is-invalid' : ''}`}
              placeholder="you@example.com" autoComplete="email" value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={validate}
              aria-invalid={!!fieldErr.email}
              aria-describedby={fieldErr.email ? 'email-error' : undefined}
            />
          </div>
          {fieldErr.email && (
            <p className="field__error" id="email-error"><IconAlert size={13} /> {fieldErr.email}</p>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="password">Password</label>
          <div className="field__wrap">
            <span className="field__icon"><IconLock size={16} /></span>
            <input
              id="password" type={show ? 'text' : 'password'}
              className={`input ${fieldErr.password ? 'is-invalid' : ''}`}
              placeholder="••••••••" autoComplete="current-password" value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={!!fieldErr.password}
              aria-describedby={fieldErr.password ? 'password-error' : undefined}
            />
            <button type="button" className="field__reveal" onClick={() => setShow((s) => !s)}
              aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? 'Hide' : 'Show'}
            </button>
          </div>
          {fieldErr.password && (
            <p className="field__error" id="password-error"><IconAlert size={13} /> {fieldErr.password}</p>
          )}
        </div>

        <button className="btn" type="submit" disabled={busy}>
          {busy ? <><span className="btn__spin" /> Signing in…</> : 'Sign in'}
        </button>
      </form>

      <p className="auth__swap">
        New here? <Link to="/signup">Create an account</Link>
      </p>
    </AuthLayout>
  );
}
