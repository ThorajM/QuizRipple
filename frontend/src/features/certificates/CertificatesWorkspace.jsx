import React, { useCallback, useEffect, useState } from 'react';
import WorkspaceTable from '../../shared/WorkspaceTable';
import { schoolRequest } from '../../shared/schoolApi';

const types = ['bonafide', 'transfer', 'character', 'course', 'achievement'];
const emptyTemplate = { name: '', type: 'bonafide', title: '', body: 'This certifies that {studentName} belongs to {schoolName}, {className}.', signatoryName: '', signatoryTitle: 'Principal', status: 'active' };

export default function CertificatesWorkspace({ role, students = [], initialStudentId = '' }) {
  const admin = role === 'admin';
  const [studentId, setStudentId] = useState(initialStudentId);
  const [status, setStatus] = useState('all');
  const [templates, setTemplates] = useState(null);
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ ...emptyTemplate });
  const [editing, setEditing] = useState(null);
  const [issueForm, setIssueForm] = useState({ studentEmail: '', templateId: '', certificateNumber: '', issueDate: '' });
  const [revoking, setRevoking] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const load = useCallback(async (page = 1, templatePage = 1) => {
    const query = new URLSearchParams({ page, status, ...(role === 'parent' ? { studentId } : {}) });
    const [nextTemplates, nextData] = await Promise.all([
      admin ? schoolRequest(`/api/certificates/templates?page=${templatePage}`) : null,
      role === 'parent' && !studentId ? null : schoolRequest(`/api/certificates/records?${query}`)
    ]);
    setTemplates(nextTemplates); setData(nextData);
  }, [admin, role, studentId, status]);
  useEffect(() => {
    setData(null); setTemplates(null); setBusy(true); setError(''); setMessage('');
    load().catch(error => setError(error.message)).finally(() => setBusy(false));
  }, [load]);
  const perform = async (action, success = '') => {
    setBusy(true); setError(''); setMessage('');
    try { await action(); setMessage(success); }
    catch (error) { setError(error.message); } finally { setBusy(false); }
  };
  const saveTemplate = event => {
    event.preventDefault();
    perform(async () => {
      await schoolRequest(`/api/certificates/templates${editing ? `/${editing._id}` : ''}`, {
        method: editing ? 'PATCH' : 'POST', body: { ...form, ...(editing ? { revision: editing.__v } : {}) }
      });
      setEditing(null); setForm({ ...emptyTemplate }); await load(data?.page || 1, templates?.page || 1);
    }, 'Certificate template saved.');
  };
  const selectedTemplate = templates?.records.find(record => record._id === issueForm.templateId && record.status === 'active');
  const issue = event => {
    event.preventDefault();
    perform(async () => {
      if (!selectedTemplate) throw new Error('Select an active template from the displayed template page');
      await schoolRequest('/api/certificates/records', { method: 'POST', body: {
        ...issueForm, issueDate: issueForm.issueDate || data.schoolToday, templateRevision: selectedTemplate.__v
      } });
      setIssueForm({ ...issueForm, studentEmail: '', certificateNumber: '' }); await load(1, templates.page);
    }, 'Certificate issued. Open the saved copy to print or save as PDF.');
  };
  return <section>
    <h2>School certificates</h2>
    <p>Issued copies retain the saved school, student, enrollment and template text. Corrections require revocation and a new certificate number.</p>
    {error && <p className="school-message error" role="alert">{error}</p>}
    {message && <p className="school-message" role="status">{message}</p>}
    <fieldset disabled={busy} className="school-request-fields"><div className="school-module-tabs">
      <button onClick={() => perform(async () => { setEditing(null); setRevoking(null); setForm({ ...emptyTemplate }); await load(data?.page || 1, templates?.page || 1); })}>Refresh certificates</button>
      <a href="/certificates/verify" target="_blank" rel="noopener noreferrer">Verify a certificate code</a>
    </div><div className="school-form">
      {role === 'parent' && <label>Certificate child<select value={studentId} onChange={event => { setData(null); setStudentId(event.target.value); }}><option value="">Select verified child</option>{students.map(child => <option key={child._id} value={child._id}>{child.name}</option>)}</select></label>}
      <label>Certificate status<select value={status} onChange={event => { setData(null); setStatus(event.target.value); }}>{['all', 'issued', 'revoked'].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
    </div></fieldset>
    {admin && <>
      <form className="school-panel school-form" onSubmit={saveTemplate}>
        <h3>{editing ? 'Edit certificate template' : 'Create certificate template'}</h3>
        <fieldset disabled={busy} className="school-request-fields">
          <label>Template name<input required maxLength={80} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label>
          <label>Certificate type<select value={form.type} onChange={event => setForm({ ...form, type: event.target.value })}>{types.map(type => <option key={type} value={type}>{type}</option>)}</select></label>
          <label>Certificate title<input required maxLength={160} value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} /></label>
          <label>Certificate body<textarea required rows={6} maxLength={6000} value={form.body} onChange={event => setForm({ ...form, body: event.target.value })} /></label>
          <p>Supported placeholders: {'{studentName}, {schoolName}, {className}, {issueDate}, {certificateNumber}'}. Text only; no HTML, images or digital signatures.</p>
          <label>Signatory name<input required maxLength={120} value={form.signatoryName} onChange={event => setForm({ ...form, signatoryName: event.target.value })} /></label>
          <label>Signatory title<input required maxLength={120} value={form.signatoryTitle} onChange={event => setForm({ ...form, signatoryTitle: event.target.value })} /></label>
          <label>Template status<select value={form.status} onChange={event => setForm({ ...form, status: event.target.value })}><option value="active">active</option><option value="archived">archived</option></select></label>
          <button className="school-primary">Save certificate template</button>
          {editing && <button type="button" onClick={() => { setEditing(null); setForm({ ...emptyTemplate }); }}>Cancel template editing</button>}
        </fieldset>
      </form>
      {templates && <section className="school-panel">
        <h3>Saved templates</h3>
        {!templates.records.length && <p>No templates saved. Create a template before issuing a certificate.</p>}
        <WorkspaceTable label="Certificate templates"><thead><tr><th>Name</th><th>Type</th><th>Status</th><th>Action</th></tr></thead><tbody>{templates.records.map(record => <tr key={record._id}>
          <td>{record.name}</td><td>{record.type}</td><td>{record.status}</td><td><button disabled={busy} onClick={() => { setEditing(record); setForm(Object.fromEntries(Object.keys(emptyTemplate).map(key => [key, record[key]]))); }}>Edit template</button></td>
        </tr>)}</tbody></WorkspaceTable>
        <div className="school-module-tabs"><button disabled={busy || templates.page <= 1} onClick={() => perform(async () => { setIssueForm({ ...issueForm, templateId: '' }); await load(data?.page || 1, templates.page - 1); })}>Previous template page</button><span>Template page {templates.page} of {templates.totalPages}</span><button disabled={busy || templates.page >= templates.totalPages} onClick={() => perform(async () => { setIssueForm({ ...issueForm, templateId: '' }); await load(data?.page || 1, templates.page + 1); })}>Next template page</button></div>
      </section>}
      <form className="school-panel school-form" onSubmit={issue}>
        <h3>Issue student certificate</h3>
        <fieldset disabled={busy || !data} className="school-request-fields">
          <label>Certificate student school email<input required type="email" maxLength={254} value={issueForm.studentEmail} onChange={event => setIssueForm({ ...issueForm, studentEmail: event.target.value })} /></label>
          <label>Certificate template<select required value={issueForm.templateId} onChange={event => setIssueForm({ ...issueForm, templateId: event.target.value })}><option value="">Select active template from this page</option>{templates?.records.filter(record => record.status === 'active').map(record => <option key={record._id} value={record._id}>{record.name} ({record.type})</option>)}</select></label>
          {selectedTemplate && <p className="school-long-text">{selectedTemplate.body}</p>}
          <label>School-local certificate number<input maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9.\/\-]{0,39}" value={issueForm.certificateNumber} onChange={event => setIssueForm({ ...issueForm, certificateNumber: event.target.value })} /></label>
          <p>Leave the number blank for automatic numbering. The school's code is always prefixed. Issued records cannot be edited or deleted.</p>
          <label>Certificate issue date<input required type="date" max={data?.schoolToday} value={issueForm.issueDate || data?.schoolToday || ''} onChange={event => setIssueForm({ ...issueForm, issueDate: event.target.value })} /></label>
          <button className="school-primary">Issue saved certificate</button>
        </fieldset>
      </form>
    </>}
    {admin && revoking && <form className="school-panel school-form" onSubmit={event => {
      event.preventDefault();
      perform(async () => {
        await schoolRequest(`/api/certificates/records/${revoking._id}/revoke`, { method: 'PATCH', body: { revision: revoking.__v, reason } });
        setRevoking(null); setReason(''); await load(data.page, templates?.page || 1);
      }, 'Certificate revoked. Its verification code now reports revoked.');
    }}><h3>Revoke {revoking.certificateNumber}</h3><fieldset disabled={busy} className="school-request-fields">
      <label>Revocation reason<textarea required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label>
      <button className="school-primary">Confirm certificate revocation</button><button type="button" onClick={() => setRevoking(null)}>Cancel certificate revocation</button>
    </fieldset></form>}
    {busy && <p>Loading certificates...</p>}
    {data?.legacyCount > 0 && <p role="status">{data.legacyCount} older certificate records need administrator reconciliation; they are not published as validated copies.</p>}
    {data && <>
      <h3>Issued certificate register</h3>
      {!data.records.length && <p>No certificates match this selection.</p>}
      <WorkspaceTable label="Issued certificates"><thead><tr><th>Number</th><th>Student</th><th>Title / type</th><th>Issue date</th><th>Status</th><th>Actions</th></tr></thead><tbody>{data.records.map(record => <tr key={record._id}>
        <td>{record.certificateNumber}</td><td>{record.snapshot.studentName}</td><td>{record.snapshot.title}<br />{record.type}</td><td>{record.issueDate.slice(0, 10)}</td><td>{record.status}</td>
        <td><a href={`/certificates/records/${record._id}${role === 'parent' ? `?studentId=${record.studentId}` : ''}`} target="_blank" rel="noopener noreferrer">Open saved certificate</a>
          {admin && record.status === 'issued' && <button disabled={busy} onClick={() => { setRevoking(record); setReason(''); }}>Revoke certificate</button>}
        </td>
      </tr>)}</tbody></WorkspaceTable>
      <div className="school-module-tabs"><button disabled={busy || data.page <= 1} onClick={() => perform(() => load(data.page - 1, templates?.page || 1))}>Previous certificate page</button><span>Certificate page {data.page} of {data.totalPages}</span><button disabled={busy || data.page >= data.totalPages} onClick={() => perform(() => load(data.page + 1, templates?.page || 1))}>Next certificate page</button></div>
    </>}
  </section>;
}
