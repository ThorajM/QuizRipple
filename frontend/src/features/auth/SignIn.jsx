import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import SchoolIllustration from '../../shared/CampusGlobe';
import { AppearanceButton, SchoolMark } from '../../shared/SiteFrame';
import { API } from '../../shared/schoolApi';
import './SignIn.css';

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
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 65000);
    try {
      const response = await fetch(`${API}/api/auth/signin`, {
        method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.email.trim().toLowerCase(), password: form.password })
      });
      if (response.status >= 502) throw new Error('The school service is temporarily unavailable. Wait a minute and try again.');
      const data = await response.json().catch(() => {
        throw new Error('The sign-in service returned an unexpected response. Ask your administrator to check the API address.');
      });
      if (response.status === 401 || response.status === 404 || data.message === 'Invalid credentials') {
        throw new Error('Check your email and password. If you joined a local demo, ask your school administrator to add you to this site.');
      }
      if (!response.ok) throw new Error(data.message || 'Unable to sign in. Please try again.');
      if (typeof data.token !== 'string' || !data.token || !data.user?.id || !data.user?.role) {
        throw new Error('The server did not return a complete session. Please try again.');
      }
      localStorage.setItem('authToken', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      onSuccess?.(data);
      navigate(data.user.role === 'parent' ? '/parent' : data.user.role === 'superadmin' ? '/platform' : '/school', { replace: true });
    } catch (failure) {
      setError(failure.name === 'AbortError' ? 'The school service took too long to respond. Please try again.' :
        failure instanceof TypeError ? 'We could not reach your school. Check your connection and try again.' : failure.message);
    } finally { clearTimeout(timer); setBusy(false); }
  };
  return <main className="ss-auth">
    <section className="ss-auth-story">
      <Link to="/" className="ss-logo" aria-label="SchoolSphere home"><span><SchoolMark /></span>SchoolSphere</Link>
      <div className="ss-auth-story-copy"><p className="ss-kicker">SCHOOLSPHERE</p><h1>Your school,<br /><em>connected.</em></h1><p>One place for classes, exams and school updates.</p></div>
      <SchoolIllustration />

    </section>
    <section className="ss-auth-main">
      <div className="access-controls"><Link to="/" className="ss-auth-back"><span aria-hidden="true">←</span> Back to home</Link><AppearanceButton/></div>
      <div className="ss-auth-form-wrap">
        <span className="ss-auth-tag">YOUR SCHOOL WORKSPACE</span>
        <h2>Welcome back</h2><p className="ss-auth-description">Sign in with your school email and password.</p>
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
