import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SchoolIllustration, SchoolMark } from './SchoolSphereLanding';
import '../styles/SignIn.css';

export default function SignIn({ onSuccess }) {
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const submit = async event => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const response = await fetch(`${process.env.REACT_APP_API_URL || 'http://localhost:5000'}/api/auth/signin`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.email.trim().toLowerCase(), password: form.password })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to sign in. Please try again.');
      if (typeof data.token !== 'string' || !data.token || !data.user?.id || !data.user?.role) {
        throw new Error('The server did not return a complete session. Please try again.');
      }
      localStorage.setItem('authToken', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      onSuccess?.(data);
      navigate(data.user.role === 'parent' ? '/parent' : data.user.role === 'superadmin' ? '/platform' : '/school', { replace: true });
    } catch (failure) {
      setError(failure instanceof TypeError ? 'We could not reach your school. Check your connection and try again.' : failure.message);
    } finally { setBusy(false); }
  };
  return <main className="ss-auth">
    <section className="ss-auth-story">
      <Link to="/" className="ss-logo" aria-label="SchoolSphere home"><span><SchoolMark /></span>SchoolSphere.</Link>
      <div className="ss-auth-story-copy"><p className="ss-kicker">YOUR SCHOOL. YOUR PEOPLE. YOUR PLACE.</p><h1>Good to have<br />you <em>back.</em></h1><p>A new day of learning, little discoveries<br />and big possibilities starts here.</p></div>
      <SchoolIllustration />
      <p className="ss-auth-story-bottom">A little more connected. A world of possibility.</p>
    </section>
    <section className="ss-auth-main">
      <Link to="/" className="ss-auth-back"><span aria-hidden="true">←</span> Back to home</Link>
      <div className="ss-auth-form-wrap">
        <span className="ss-auth-tag">YOUR SCHOOL WORKSPACE</span>
        <h2>Welcome back.</h2><p className="ss-auth-description">One account. Everything you need for your school day.</p>
        {error && <div className="ss-auth-error" role="alert">{error}</div>}
        <form onSubmit={submit} className="ss-auth-form">
          <label htmlFor="school-email">Email address</label>
          <input id="school-email" name="email" type="email" autoComplete="username" required maxLength={254} placeholder="you@yourschool.edu" value={form.email} disabled={busy} onChange={event => setForm({ ...form, email: event.target.value })} />
          <div className="ss-auth-label-row"><label htmlFor="school-password">Password</label><Link to="/forgot-password">Forgot password?</Link></div>
          <div className="ss-auth-password"><input id="school-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required placeholder="Enter your password" value={form.password} disabled={busy} onChange={event => setForm({ ...form, password: event.target.value })} /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Hide' : 'Show'}</button></div>
          <button type="submit" className="ss-button ss-button-dark" disabled={busy}>{busy ? 'Opening your workspace...' : 'Sign in'}<span aria-hidden="true">↗</span></button>
        </form>
        <p className="ss-auth-session-note"><span aria-hidden="true">◇</span> Your school role is recognized automatically.</p>
        <div className="ss-auth-join"><span>New to SchoolSphere?</span><Link to="/school">Create or join a school <span aria-hidden="true">↗</span></Link></div>
        <p className="ss-auth-help">Waiting for a verification email? <Link to="/verify-email">Verify your email</Link></p>
      </div>
      <footer className="ss-auth-footer"><span>Made for your school community.</span><div><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></div></footer>
    </section>
  </main>;
}
