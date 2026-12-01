import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { API } from '../schoolApi';
import '../styles/SchoolPortal.css';

function VerificationForm({ token }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const validToken = !token || /^[a-f0-9]{64}$/.test(token);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  const submit = async event => {
    event.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const response = await fetch(`${API}/api/auth/${token ? `verify-email/${token}` : 'send-verification'}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(token ? {} : { email: email.trim().toLowerCase(), password })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Email verification request failed');
      setMessage(data.message);
      setPassword('');
      if (!token) setCooldown(60);
    } catch (failure) {
      setError(failure instanceof TypeError || failure instanceof SyntaxError
        ? 'Unable to confirm the request. It may have completed. Try signing in; request another link if verification is still required.'
        : failure.message);
    } finally { setBusy(false); }
  };
  return <main className="school-onboarding">
    <section className="school-card">
      <h1>Verify your SchoolSphere email</h1>
      <p>Verification confirms your mailbox only. It never approves school membership, changes a role or signs you in automatically.</p>
      {!validToken && <p className="school-message error" role="alert">This verification link has an invalid format. Request a new link below.</p>}
      {error && <p className="school-message error" role="alert">{error}</p>}
      {message && <p className="school-message" role="status">{message}</p>}
      <form className="school-form" onSubmit={submit}>
        {!token && <>
          <label htmlFor="verification-email">Account email</label>
          <input id="verification-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />
          <label htmlFor="verification-password">Account password</label>
          <input id="verification-password" type="password" autoComplete="current-password" required maxLength={4096} value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
          <p>Use your existing account password, including a temporary password supplied by your administrator. Links expire after 24 hours; requesting a new link invalidates the previous one.</p>
        </>}
        <button className="school-primary" disabled={busy || cooldown > 0 || !validToken || (Boolean(token) && Boolean(message))}>
          {busy ? 'Please wait...' : cooldown ? `Request another link in ${cooldown}s` : token ? 'Verify email address' : 'Send verification link'}
        </button>
      </form>
      {token && <p><Link to="/verify-email">Request another verification link</Link></p>}
      <p><Link to="/signin">Sign in</Link> | <Link to="/school">Create or join a school</Link></p>
    </section>
  </main>;
}

export default function EmailVerification() {
  const { token } = useParams();
  return <VerificationForm key={token || 'request'} token={token} />;
}
