import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import SchoolIllustration from '../../shared/SchoolArt';
import { AppearanceButton, SchoolMark } from '../../shared/SiteFrame';
import { API } from '../../shared/schoolApi';
import './SignIn.css';
import './RecoveryAuth.css';

export default function ResetPassword({ onBack, onSuccess, onError }) {
  const { token: legacyToken } = useParams();
  // Private setup links keep the token out of the hosting provider's URL logs.
  const token = legacyToken || window.location.hash.slice(1);
  const [destination, setDestination] = useState('/signin');
  const navigate = useNavigate();
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const validToken = /^[a-f0-9]{64}$/.test(token || '');
  const byteLength = text => new Blob([text]).size;
  const passwordError = !form.password
    ? ''
    : form.password.length < 6
      ? 'Password must be at least 6 characters'
      : byteLength(form.password) > 72
        ? 'Password is too long (maximum 72 UTF-8 bytes)'
        : '';
  const confirmError = form.confirm && form.confirm !== form.password ? 'Passwords do not match' : '';

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => navigate(destination, { replace: true }), 3000);
    return () => clearTimeout(timer);
  }, [destination, message, navigate]);

  const submit = async event => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!validToken) {
      setError('This reset link is invalid or expired. Please request a new link.');
      return;
    }
    if (passwordError) {
      setError(passwordError);
      return;
    }
    if (confirmError) {
      setError(confirmError);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`${API}/api/auth/reset-password${legacyToken ? '/' + token : ''}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ newPassword: form.password, ...(!legacyToken && { token }) })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to reset your password.');
      if (data.verificationRequired) setDestination('/verify-email');
      setMessage(data.message || 'Password reset successful.');
      setForm({ password: '', confirm: '' });
      onSuccess?.(data);
    } catch (failure) {
      const nextError = failure instanceof TypeError
        ? 'Unable to reach your school. Check your connection and try again.'
        : failure.message;
      setError(nextError);
      onError?.({ message: nextError });
    } finally {
      setBusy(false);
    }
  };

  const strength = [form.password.length >= 6, /[a-z]/.test(form.password), /[A-Z]/.test(form.password), /\d/.test(form.password), /[^a-zA-Z0-9]/.test(form.password)].filter(Boolean).length;
  const back = () => onBack ? onBack() : navigate('/signin');

  return (
    <main className="ss-recovery">
      <section className="ss-recovery-story">
        <Link to="/" className="ss-logo" aria-label="SchoolSphere home"><span><SchoolMark /></span>SchoolSphere</Link>
        <div className="ss-recovery-copy">
          <p className="ss-auth-tag">ACCOUNT SECURITY</p>
          <h1>Choose a<br /><em>stronger password.</em></h1>
          <p>Use at least six characters. This reset link is single-use and expires after one hour.</p>
        </div>
        <SchoolIllustration />
      </section>
      <section className="ss-recovery-main">
        <div className="access-controls"><button type="button" className="ss-auth-back" onClick={back}><span aria-hidden="true">←</span> Back to sign in</button><AppearanceButton/></div>
        <div className="ss-recovery-form-wrap">
          <span className="ss-recovery-kicker">PASSWORD RESET</span>
          <h2>New password.</h2>
          <p className="ss-recovery-description">Create a new password for your SchoolSphere account.</p>
          {message && <div className="ss-recovery-message" role="status">{message}</div>}
          {(error || passwordError || confirmError) && <div className="ss-recovery-error" role="alert">{error || passwordError || confirmError}</div>}
          {!validToken && <div className="ss-recovery-error" role="alert">Invalid or missing reset token. Please request a new password reset.</div>}
          <form className="ss-recovery-form" onSubmit={submit}>
            <label htmlFor="new-password">New Password</label>
            <div className="ss-recovery-password">
              <input id="new-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={6} maxLength={72} required value={form.password} disabled={busy} onChange={event => { setForm({ ...form, password: event.target.value }); setError(''); }} />
              <button type="button" aria-label={showPassword ? 'Hide new password' : 'Show new password'} onClick={() => setShowPassword(value => !value)}>{showPassword ? 'Hide' : 'Show'}</button>
            </div>
            {form.password && <div className="ss-recovery-strength" aria-label={`Password strength ${strength} of 5`}><span style={{ width: `${strength * 20}%` }} /></div>}
            <label htmlFor="confirm-password">Confirm New Password</label>
            <div className="ss-recovery-password">
              <input id="confirm-password" name="confirm" type={showConfirm ? 'text' : 'password'} autoComplete="new-password" minLength={6} maxLength={72} required value={form.confirm} disabled={busy} onChange={event => { setForm({ ...form, confirm: event.target.value }); setError(''); }} />
              <button type="button" aria-label={showConfirm ? 'Hide confirmed password' : 'Show confirmed password'} onClick={() => setShowConfirm(value => !value)}>{showConfirm ? 'Hide' : 'Show'}</button>
            </div>
            <button type="submit" className="ss-button ss-button-dark" disabled={busy || !validToken || Boolean(message)}>
              {busy ? 'Resetting password...' : 'Reset Password'}<span aria-hidden="true">↗</span>
            </button>
          </form>
          <div className="ss-recovery-actions"><span>Link only works once.</span><Link to="/forgot-password">Request a new link</Link></div>
        </div>
        <footer className="ss-recovery-foot"><span>Made for your school community.</span><span>Your other sessions will be signed out.</span></footer>
      </section>
    </main>
  );
}
