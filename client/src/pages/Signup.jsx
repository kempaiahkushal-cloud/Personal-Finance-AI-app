import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import AuthLayout from './AuthLayout.jsx';
import { IconUser, IconMail, IconLock, IconAlert } from '../components/Icons.jsx';

export default function Signup() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [show, setShow] = useState(false);
  const [fieldErr, setFieldErr] = useState({});
  const [formErr, setFormErr] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Enter your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'Enter a valid email address.';
    if (form.password.length < 6) e.password = 'Password must be at least 6 characters.';
    setFieldErr(e);
    return Object.keys(e).length === 0;
  };

  const onSubmit = async (ev) => {
    ev.preventDefault();
    setFormErr('');
    if (!validate()) return;
    setBusy(true);
    try {
      await signup(form.name.trim(), form.email.trim(), form.password);
      navigate('/', { replace: true });
    } catch (err) {
      setFormErr(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <h2 className="auth__title">Create your account</h2>
      <p className="auth__sub">Start tracking and forecasting your finances.</p>

      {formErr && (
        <div className="auth__alert" role="alert">
          <IconAlert size={16} /> <span>{formErr}</span>
        </div>
      )}

      <form onSubmit={onSubmit} noValidate>
        <div className="field">
          <label className="field__label" htmlFor="name">Full name</label>
          <div className="field__wrap">
            <span className="field__icon"><IconUser size={16} /></span>
            <input
              id="name" type="text" className={`input ${fieldErr.name ? 'is-invalid' : ''}`}
              placeholder="Jordan Lee" autoComplete="name" value={form.name}
              onChange={set('name')} onBlur={validate}
              aria-invalid={!!fieldErr.name}
              aria-describedby={fieldErr.name ? 'name-error' : undefined}
            />
          </div>
          {fieldErr.name && (
            <p className="field__error" id="name-error"><IconAlert size={13} /> {fieldErr.name}</p>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="email">Email</label>
          <div className="field__wrap">
            <span className="field__icon"><IconMail size={16} /></span>
            <input
              id="email" type="email" className={`input ${fieldErr.email ? 'is-invalid' : ''}`}
              placeholder="you@example.com" autoComplete="email" value={form.email}
              onChange={set('email')} onBlur={validate}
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
              placeholder="At least 6 characters" autoComplete="new-password" value={form.password}
              onChange={set('password')} onBlur={validate}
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
          {busy ? <><span className="btn__spin" /> Creating account…</> : 'Create account'}
        </button>
      </form>

      <p className="auth__swap">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
