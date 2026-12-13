import React, { useState } from 'react';
import { renewPasswordSession, schoolRequest } from '../../shared/schoolApi';

export default function SchoolAccount() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmation: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const change = event => {
    setForm({ ...form, [event.target.name]: event.target.value });
    setError('');
    setMessage('');
  };
  const save = async event => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (form.newPassword.length < 6 || new Blob([form.newPassword]).size > 72) {
      setError('New password must contain at least 6 characters and at most 72 UTF-8 bytes.');
      return;
    }
    if (form.newPassword !== form.confirmation) {
      setError('New passwords do not match.');
      return;
    }
    const previousToken = localStorage.getItem('authToken');
    setSaving(true);
    try {
      const result = await schoolRequest('/api/user/password', {
        method: 'PUT', body: { currentPassword: form.currentPassword, newPassword: form.newPassword }
      });
      renewPasswordSession(previousToken, result);
      setForm({ currentPassword: '', newPassword: '', confirmation: '' });
      setMessage('Password changed. Your current session is renewed; other sessions are signed out.');
    } catch (failure) {
      setError(failure instanceof TypeError || failure instanceof SyntaxError
        ? 'Unable to confirm the password change. It may have completed. Sign in with the new password; if that fails, try your previous password.'
        : failure.message);
    } finally {
      setSaving(false);
    }
  };
  return <section className="school-panel">
    <h2>Account security</h2>
    <p><a href="/verify-email">Verify your email address or request another verification link</a></p>
    <p>Change your school account password. Other signed-in devices and outstanding reset links will stop working; this session is renewed.</p>
    {error && <p className="school-message error" role="alert">{error}</p>}
    {message && <p className="school-message" role="status">{message}</p>}
    <form className="school-form" onSubmit={save}>
      <label htmlFor="account-current-password">Current password</label>
      <input id="account-current-password" name="currentPassword" type="password" autoComplete="current-password" required disabled={saving} value={form.currentPassword} onChange={change} />
      <label htmlFor="account-new-password">New password</label>
      <input id="account-new-password" name="newPassword" type="password" autoComplete="new-password" minLength={6} required disabled={saving} value={form.newPassword} onChange={change} aria-describedby="account-password-help" />
      <p id="account-password-help">Use at least 6 characters and at most 72 UTF-8 bytes. Choose a long, unique password.</p>
      <label htmlFor="account-confirm-password">Confirm new password</label>
      <input id="account-confirm-password" name="confirmation" type="password" autoComplete="new-password" required disabled={saving} value={form.confirmation} onChange={change} />
      <button className="school-primary" disabled={saving}>{saving ? 'Changing password...' : 'Change password'}</button>
    </form>
  </section>;
}
