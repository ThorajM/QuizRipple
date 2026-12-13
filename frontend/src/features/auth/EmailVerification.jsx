import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { API } from '../../shared/schoolApi';
import SchoolIllustration from '../../shared/SchoolArt';
import { AppearanceButton, SchoolMark } from '../../shared/SiteFrame';
import './SignIn.css';
import './RecoveryAuth.css';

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
  return <main className="ss-recovery">
    <section className="ss-recovery-story">
      <Link to="/" className="ss-logo" aria-label="SchoolSphere home"><span><SchoolMark /></span>SchoolSphere</Link>
      <div className="ss-recovery-copy">
        <p className="ss-auth-tag">ACCOUNT VERIFICATION</p>
        <h1>Confirm your<br /><em>school email.</em></h1>
        <p>Verification confirms your mailbox only. It never changes your role or approves school membership automatically.</p>
      </div>
      <SchoolIllustration />
    </section>
    <section className="ss-recovery-main">
      <div className="access-controls"><Link to="/signin" className="ss-auth-back"><span aria-hidden="true">←</span> Back to sign in</Link><AppearanceButton/></div>
      <div className="ss-recovery-form-wrap">
        <span className="ss-recovery-kicker">EMAIL SECURITY</span>
        <h2>{token ? 'Verify email.' : 'Request verification.'}</h2>
        <p className="ss-recovery-description">Links expire after 24 hours. Requesting a new link invalidates the previous one.</p>
        {!validToken && <p className="ss-recovery-error" role="alert">This verification link has an invalid format. Request a new link below.</p>}
        {error && <p className="ss-recovery-error" role="alert">{error}</p>}
        {message && <p className="ss-recovery-message" role="status">{message}</p>}
        <form className="ss-recovery-form" onSubmit={submit}>
        {!token && <>
          <label htmlFor="verification-email">Account Email</label>
          <input id="verification-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />
          <label htmlFor="verification-password">Account Password</label>
          <input id="verification-password" type="password" autoComplete="current-password" required maxLength={4096} value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
        </>}
        <button className="ss-button ss-button-dark" disabled={busy || cooldown > 0 || !validToken || (Boolean(token) && Boolean(message))}>
          {busy ? 'Please wait...' : cooldown ? `Request another link in ${cooldown}s` : token ? 'Verify Email Address' : 'Send Verification Link'}<span aria-hidden="true">↗</span>
        </button>
        </form>
        <div className="ss-recovery-actions">
          {token && <Link to="/verify-email">Request another link</Link>}
          <Link to="/school">Create or join a school</Link>
        </div>
      </div>
      <footer className="ss-recovery-foot"><span>Made for your school community.</span><span>Verification never signs you in automatically.</span></footer>
    </section>
  </main>;
}

export default function EmailVerification() {
  const { token } = useParams();
  return <VerificationForm key={token || 'request'} token={token} />;
}
