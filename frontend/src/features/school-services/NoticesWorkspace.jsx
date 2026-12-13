import React, { useCallback, useEffect, useState } from 'react';
import { schoolRequest } from '../../shared/schoolApi';

export default function NoticesWorkspace({ schoolWide = false, openManager = false, onChange, role }) {
  const staff = (role === 'admin' || schoolWide) || role === 'teacher';
  const [view, setView] = useState(staff && openManager ? 'manage' : 'inbox');
  const [response, setResponse] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({ title: '', message: '', audience: 'all' });
  const key = `${role}:${view}`;
  const data = response?.key === key ? response.data : null;
  const load = useCallback(async (page = 1) => {
    const result = await schoolRequest(`/api/communications?${new URLSearchParams({ view, page })}`);
    setResponse({ key, data: result });
  }, [key, view]);
  useEffect(() => {
    let cancelled = false;
    setBusy(true); setError(''); setMessage('');
    schoolRequest(`/api/communications?${new URLSearchParams({ view, page: 1 })}`)
      .then(result => { if (!cancelled) setResponse({ key, data: result }); })
      .catch(error => { if (!cancelled) setError(error.message); })
      .finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  }, [key, view]);
  const perform = async (action, success) => {
    setBusy(true); setError(''); setMessage('');
    try { await action(); setMessage(success || ''); }
    catch (error) { setError(error.message); }
    finally { setBusy(false); }
  };
  const publish = event => {
    event.preventDefault();
    if (!window.confirm(`Publish "${form.title}" to ${form.audience === 'all' ? 'everyone in the school, including parents' : form.audience}?`)) return;
    perform(async () => {
      await schoolRequest('/api/school/announcements', { method: 'POST', body: form });
      onChange?.();
      setForm({ title: '', message: '', audience: 'all' });
      await load(1);
    }, 'School notice published. It is an in-app notice, not an email or SMS.');
  };
  return <section>
    <div className="school-module-tabs">
      {[['inbox', 'School notices'], ['history', 'Notice history'], ...(staff ? [['manage', 'Manage notices']] : [])].map(([value, label]) =>
        <button key={value} disabled={busy} className={view === value ? 'active' : ''} onClick={() => setView(value)}>{label}</button>)}
      <button disabled={busy} onClick={() => perform(() => load(data?.page || 1))}>Refresh notices</button>
    </div>
    {error && <p className="school-message error" role="alert">{error} If a publish response was interrupted, refresh before posting again.</p>}
    {message && <p className="school-message" role="status">{message}</p>}
    {busy && <p role="status">Loading or saving school notices...</p>}
    {staff && view === 'manage' && <form className="school-panel school-form compact" onSubmit={publish}>
      <h2>Publish school notice</h2>
      <p>These are school-wide role notices, not private class messages. Published text cannot be edited; archive and post a correction.</p>
      <fieldset disabled={busy}>
        <label>Notice title<input required maxLength={180} value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} /></label>
        <label>Notice message<textarea required rows={5} maxLength={3000} value={form.message} onChange={event => setForm({ ...form, message: event.target.value })} /></label>
        <label>Notice audience<select value={form.audience} onChange={event => setForm({ ...form, audience: event.target.value })}>
          <option value="all">Everyone, including parents</option><option value="teachers">Teachers</option><option value="students">Students</option>
          {(role === 'admin' || schoolWide) && <option value="parents">Parents</option>}
        </select></label>
        <button className="school-primary">Publish notice</button>
      </fieldset>
    </form>}
    {data && <section className="school-panel">
      <h2>{view === 'manage' ? 'Notice management history' : view === 'history' ? 'Received notice history' : 'School notice inbox'}</h2>
      <p>{data.total} notices; {data.unread} unread across this entire view.</p>
      {!data.records.length && <p>No notices are available in this view.</p>}
      {data.records.map(record => <article className="school-list-item" key={record._id}>
        <h3>{record.title}</h3>
        <p>Audience: {record.audience}. Posted {new Date(record.createdAt).toLocaleString()}.
          {record.archivedAt && ` Archived ${new Date(record.archivedAt).toLocaleString()}.`}</p>
        <p className="school-long-text">{record.message}</p>
        <p>{record.readAt ? `Read ${new Date(record.readAt).toLocaleString()}` : 'Unread'}</p>
        {!record.readAt && <button disabled={busy} onClick={() => perform(async () => {
          await schoolRequest(`/api/communications/${record._id}/read`, { method: 'POST', body: {} });
          await load(data.page);
        }, 'Notice marked as read for your account.')}>Mark as read</button>}
        {view === 'manage' && !record.archivedAt && <button disabled={busy} onClick={() => {
          if (!window.confirm(`Archive "${record.title}"? It will leave inboxes but remain in notice history.`)) return;
          perform(async () => {
            await schoolRequest(`/api/communications/${record._id}/archive`, { method: 'POST', body: { revision: record.revision } });
            onChange?.();
            await load(data.page);
          }, 'Notice archived; history and read confirmations retained.');
        }}>Archive notice</button>}
      </article>)}
      {data.total > 0 && <div className="school-module-tabs">
        <button disabled={busy || data.page <= 1} onClick={() => perform(() => load(data.page - 1))}>Previous notice page</button>
        <span>Page {data.page} of {data.totalPages}</span>
        <button disabled={busy || data.page >= data.totalPages} onClick={() => perform(() => load(data.page + 1))}>Next notice page</button>
      </div>}
    </section>}
  </section>;
}
