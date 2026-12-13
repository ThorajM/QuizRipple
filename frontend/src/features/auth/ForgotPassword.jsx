import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import SchoolIllustration from '../../shared/SchoolArt';
import { AppearanceButton, SchoolMark } from '../../shared/SiteFrame';
import { API } from '../../shared/schoolApi';
import './SignIn.css';
import './RecoveryAuth.css';

export default function ForgotPassword({ onBack, onResetSent, onError }) {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const inputRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!cooldown) return;
    const timer = setInterval(() => setCooldown(value => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const submit = async event => {
    event?.preventDefault();
    setError('');
    setMessage('');
    const normalized = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) || normalized.length > 254) {
      setError('Please enter a valid email address.');
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`${API}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: normalized })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to send reset instructions.');
      setMessage(data.message || 'If an active account exists, check your email and spam folder for reset instructions.');
      setCooldown(60);
      onResetSent?.({ email: normalized, success: true });
    } catch (failure) {
      const nextError = failure instanceof TypeError
        ? 'Unable to reach your school. Check your connection and try again.'
        : failure.message;
      setError(nextError);
      onError?.({ message: nextError, email: normalized });
    } finally {
      setBusy(false);
    }
  };

  const back = () => onBack ? onBack() : navigate('/signin');

  return (
    <main className="ss-recovery">
      <section className="ss-recovery-story">
        <Link to="/" className="ss-logo" aria-label="SchoolSphere home"><span><SchoolMark /></span>SchoolSphere</Link>
        <div className="ss-recovery-copy">
          <p className="ss-auth-tag">ACCOUNT RECOVERY</p>
          <h1>Let’s get you<br /><em>back.</em></h1>
          <p>Use the email connected to your SchoolSphere account. We’ll send a secure, single-use recovery link.</p>
        </div>
        <SchoolIllustration />
      </section>
      <section className="ss-recovery-main">
        <div className="access-controls"><button type="button" className="ss-auth-back" onClick={back}><span aria-hidden="true">←</span> Back to sign in</button><AppearanceButton/></div>
        <div className="ss-recovery-form-wrap">
          <span className="ss-recovery-kicker">YOUR SCHOOL WORKSPACE</span>
          <h2>Reset password.</h2>
          <p className="ss-recovery-description">Enter your email address and we’ll send the next step to your inbox.</p>
          {message && <div className="ss-recovery-message" role="status">{message}</div>}
          {error && <div className="ss-recovery-error" role="alert">{error}</div>}
          <form className="ss-recovery-form" onSubmit={submit} noValidate>
            <label htmlFor="recovery-email">Email Address</label>
            <input ref={inputRef} id="recovery-email" type="email" name="email" autoComplete="email" maxLength={254} required value={email} disabled={busy} placeholder="you@yourschool.edu" onChange={event => { setEmail(event.target.value); setError(''); setMessage(''); }} />
            <button type="submit" className="ss-button ss-button-dark" disabled={busy || !email.trim()}>
              {busy ? 'Sending reset link...' : 'Send Reset Link'}<span aria-hidden="true">↗</span>
            </button>
          </form>
          <div className="ss-recovery-actions">
            <button type="button" onClick={() => submit()} disabled={cooldown > 0 || busy}>
              {cooldown > 0 ? `Resend in ${cooldown}s` : "Didn't receive the email? Resend"}
            </button>
            <Link to="/verify-email">Verify email</Link>
          </div>
        </div>
        <footer className="ss-recovery-foot"><span>Made for your school community.</span><span>Reset links expire after one hour.</span></footer>
      </section>
    </main>
  );
}
