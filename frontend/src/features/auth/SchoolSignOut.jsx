import React, { useEffect, useState } from 'react';
import { API } from '../../shared/schoolApi';
import '../../workspaces/SchoolPortal.css';

export function beginSignOut() {
  const token = localStorage.getItem('authToken');
  for (const key of ['authToken', 'user', 'userStats', 'quiz-progress', 'quiz-results', 'quiz-current']) {
    localStorage.removeItem(key);
  }
  return token;
}

const returnHome = () => window.location.replace('/');

export default function SchoolSignOut({ token, onComplete = returnHome }) {
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    setError('');
    const revoke = async () => {
      try {
        if (token) {
          const response = await fetch(`${API}/api/auth/logout`, {
            method: 'POST', headers: { Authorization: `Bearer ${token}` },
            keepalive: true, signal: controller.signal
          });
          if (response.status !== 401) {
            if (!response.ok || (await response.json()).success !== true) throw new Error('Server revocation was not confirmed');
          }
        }
        if (!active) return;
        if (localStorage.getItem('authToken')) {
          setError('A newer session is open. Use Sign in to return to its workspace.');
          return;
        }
        onComplete();
      } catch {
        if (active) setError('You are signed out on this browser, but server session revocation could not be confirmed. Check your connection and retry. A previously copied token might still work until it expires or is revoked.');
      } finally { clearTimeout(timer); }
    };
    revoke();
    return () => { active = false; clearTimeout(timer); };
  }, [token, retry, onComplete]);
  return <main className="school-onboarding"><section className="school-card">
    <h1>{localStorage.getItem('authToken') ? 'Your session has changed' : error ? 'Signed out on this browser' : 'Signing out securely'}</h1>
    {error ? <><p className="school-message error" role="alert">{error}</p>{!localStorage.getItem('authToken') && <button className="school-primary" onClick={() => setRetry(value => value + 1)}>Retry server sign-out</button>}<p><a href="/signin">Sign in</a> · <a href="/">SchoolSphere home</a></p></>
      : <p role="status">Your saved sign-in has been removed. Confirming server session revocation...</p>}
  </section></main>;
}
