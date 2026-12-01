import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';

export default function SessionGate({ children }) {
  const [state, setState] = useState('checking');
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('authToken');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const check = async () => {
      if (!token) { setState('signed-out'); return; }
      setState('checking');
      try {
        const response = await fetch(`${process.env.REACT_APP_API_URL || 'http://localhost:5000'}/api/user/verify-token`, {
          headers: { Authorization: `Bearer ${token}` }, signal: controller.signal
        });
        if (!active) return;
        if (localStorage.getItem('authToken') !== token) { setAttempt(value => value + 1); return; }
        if (response.status === 401) {
          localStorage.removeItem('authToken');
          localStorage.removeItem('user');
          setState('signed-out');
          return;
        }
        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.message || 'Your school is temporarily unavailable. Please try again.');
        }
        const data = await response.json();
        if (!active) return;
        if (localStorage.getItem('authToken') !== token) { setAttempt(value => value + 1); return; }
        if (data.valid !== true || !data.user) throw new Error('Your session could not be confirmed. Please try again.');
        localStorage.setItem('user', JSON.stringify(data.user));
        setState('ready');
      } catch (error) {
        if (!active) return;
        setMessage(error instanceof TypeError || error.name === 'AbortError'
          ? 'We could not reach your school. Your sign-in has been kept. Check your connection and try again.'
          : error.message);
        setState('unavailable');
      } finally { clearTimeout(timeout); }
    };
    check();
    return () => { active = false; controller.abort(); clearTimeout(timeout); };
  }, [attempt]);
  if (state === 'ready') return children;
  if (state === 'signed-out') return <Navigate to="/signin" replace />;
  return <main className="ss-auth" style={{ display: 'grid', placeItems: 'center', padding: 24 }}>
    <section style={{ maxWidth: 420 }}>
      <p className="ss-kicker">SCHOOLSPHERE</p>
      <h1>{state === 'checking' ? 'Opening your workspace...' : 'Let’s reconnect.'}</h1>
      {state === 'unavailable' && <><p role="alert">{message}</p><button className="ss-button ss-button-dark" onClick={() => setAttempt(value => value + 1)}>Try again</button></>}
    </section>
  </main>;
}
