import React, { useCallback, useEffect, useState } from 'react';
import WorkspaceTable from '../../shared/WorkspaceTable';
import { schoolRequest, schoolCurrencies as currencies, currencyDigits as digits, formatMinorMoney as money } from '../../shared/schoolApi';

const emptyBook = { title: '', author: '', isbn: '', publisher: '', category: '', quantity: 1, status: 'active' };

export default function LibraryWorkspace({ schoolWide = false, role, students = [], initialStudentId = '' }) {
  const admin = (role === 'admin' || schoolWide);
  const [mode, setMode] = useState(role === 'parent' ? 'loans' : 'books');
  const [studentId, setStudentId] = useState(initialStudentId);
  const [status, setStatus] = useState('all');
  const [data, setData] = useState(null);
  const [bookForm, setBookForm] = useState({ ...emptyBook });
  const [editing, setEditing] = useState(null);
  const [issuing, setIssuing] = useState(null);
  const [issueForm, setIssueForm] = useState({ borrowerEmail: '', dueDate: '', dailyFine: '0', currency: 'INR' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const load = useCallback(async (page = 1) => {
    if (role === 'parent' && mode === 'loans' && !studentId) { setData(null); return; }
    const query = new URLSearchParams({ page, ...(mode === 'loans' ? { status, ...(role === 'parent' ? { studentId } : {}) } : {}) });
    setData(await schoolRequest(`/api/library/${mode}?${query}`));
  }, [role, mode, studentId, status]);
  useEffect(() => {
    setData(null); setBusy(true); setError(''); setMessage('');
    load().catch(error => setError(error.message)).finally(() => setBusy(false));
  }, [load]);
  const perform = async (action, success = '') => {
    setBusy(true); setError(''); setMessage('');
    try { await action(); setMessage(success); }
    catch (error) { setError(error.message); } finally { setBusy(false); }
  };
  const save = event => {
    event.preventDefault();
    perform(async () => {
      await schoolRequest(`/api/library/books${editing ? `/${editing._id}` : ''}`, {
        method: editing ? 'PATCH' : 'POST', body: { ...bookForm, ...(editing ? { revision: editing.__v } : {}) }
      });
      setEditing(null); setBookForm({ ...emptyBook }); await load();
    }, 'Library title saved.');
  };
  const edit = record => {
    setEditing(record); setIssuing(null);
    setBookForm(Object.fromEntries(Object.keys(emptyBook).map(key => [key, record[key] ?? emptyBook[key]])));
  };
  const remove = record => {
    if (!window.confirm(`Delete "${record.title}"? Titles with borrowing history must be archived instead.`)) return;
    perform(async () => {
      await schoolRequest(`/api/library/books/${record._id}`, { method: 'DELETE', body: { revision: record.__v } });
      setEditing(null); setBookForm({ ...emptyBook }); await load();
    }, 'Unused title deleted.');
  };
  const issue = event => {
    event.preventDefault();
    perform(async () => {
      await schoolRequest(`/api/library/books/${issuing._id}/issue`, { method: 'POST', body: {
        borrowerEmail: issueForm.borrowerEmail, dueDate: issueForm.dueDate, currency: issueForm.currency,
        fineRateMinor: Math.round(Number(issueForm.dailyFine) * 10 ** digits(issueForm.currency))
      } });
      setIssuing(null); await load();
    }, 'Book issued. Borrower history has been saved.');
  };
  const changeMode = next => {
    setIssuing(null);
    if (next !== mode) { setData(null); setMode(next); }
  };
  return <section>
    <h2>School library</h2>
    <p>Browse real stock and borrowing history. Only administrators issue and receive books. One outstanding copy of each title per borrower.</p>
    {error && <p className="school-message error" role="alert">{error}</p>}
    {message && <p className="school-message" role="status">{message}</p>}
    <fieldset disabled={busy} className="school-request-fields">
      <div className="school-module-tabs">
        <button className={mode === 'books' ? 'active' : ''} onClick={() => changeMode('books')}>Book catalogue</button>
        <button className={mode === 'loans' ? 'active' : ''} onClick={() => changeMode('loans')}>Borrowing history</button>
        <button onClick={() => perform(() => load(data?.page || 1))}>Refresh library</button>
        {admin && <button onClick={() => perform(async () => {
          const result = await schoolRequest('/api/library/sync', { method: 'POST', body: {} });
          await load(data?.page || 1);
          if (result.remaining) throw new Error(`${result.remaining} titles still need synchronization. Run recovery again.`);
        }, 'Pending circulation synchronized.')}>Recover pending circulation</button>}
      </div>
      {mode === 'loans' && <div className="school-form">
        {role === 'parent' && <label>Library child<select value={studentId} onChange={event => setStudentId(event.target.value)}><option value="">Select verified child</option>{students.map(child => <option key={child._id} value={child._id}>{child.name}</option>)}</select></label>}
        <label>Borrowing status<select value={status} onChange={event => setStatus(event.target.value)}>{['all', 'active', 'returned', 'overdue'].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
      </div>}
    </fieldset>
    {admin && mode === 'books' && <form className="school-panel school-form" onSubmit={save}>
      <h3>{editing ? 'Edit or review library title' : 'Add library title'}</h3>
      <fieldset disabled={busy} className="school-request-fields">
        {['title', 'author', 'isbn', 'publisher', 'category'].map(key => <label key={key}>{key === 'isbn' ? 'ISBN' : `Book ${key}`}<input required={key === 'title'} maxLength={key === 'isbn' ? 32 : 160} value={bookForm[key]} onChange={event => setBookForm({ ...bookForm, [key]: event.target.value })} /></label>)}
        <label>Book quantity<input required type="number" min="1" max="1000" step="1" value={bookForm.quantity} onChange={event => setBookForm({ ...bookForm, quantity: event.target.value === '' ? '' : Number(event.target.value) })} /></label>
        <label>Catalogue status<select value={bookForm.status} onChange={event => setBookForm({ ...bookForm, status: event.target.value })}><option value="active">active</option><option value="archived">archived</option></select></label>
        <button className="school-primary">Save library title</button>
        {editing && <button type="button" onClick={() => { setEditing(null); setBookForm({ ...emptyBook }); }}>Cancel title editing</button>}
      </fieldset>
    </form>}
    {admin && issuing && mode === 'books' && <form className="school-panel school-form" onSubmit={issue}>
      <h3>Issue: {issuing.title}</h3>
      <fieldset disabled={busy} className="school-request-fields">
        <label>Borrower school email<input required type="email" maxLength={254} value={issueForm.borrowerEmail} onChange={event => setIssueForm({ ...issueForm, borrowerEmail: event.target.value })} /></label>
        <label>Book due date<input required type="date" min={data?.schoolToday} value={issueForm.dueDate} onChange={event => setIssueForm({ ...issueForm, dueDate: event.target.value })} /></label>
        <label>Fine currency<select value={issueForm.currency} onChange={event => setIssueForm({ ...issueForm, currency: event.target.value, dailyFine: '0' })}>{currencies.map(currency => <option key={currency} value={currency}>{currency}</option>)}</select></label>
        <label>Daily overdue fine<input required type="number" min="0" max={100000 / 10 ** digits(issueForm.currency)} step={1 / 10 ** digits(issueForm.currency)} value={issueForm.dailyFine} onChange={event => setIssueForm({ ...issueForm, dailyFine: event.target.value })} /></label>
        <p>Fine starts the school-calendar day after the due date. This records a calculated fine, not a payment or receipt.</p>
        <button className="school-primary">Confirm book issue</button><button type="button" onClick={() => setIssuing(null)}>Cancel book issue</button>
      </fieldset>
    </form>}
    {busy && !data && <p>Loading library...</p>}
    {data?.legacyCount > 0 && <p role="status">{data.legacyCount} older loan records require administrator reconciliation and are not included in this validated history.</p>}
    {data && !data.records.length && <p>No {mode === 'books' ? 'library titles' : 'borrowing records'} match this selection.</p>}
    {data && <WorkspaceTable label={mode === 'books' ? 'Library catalogue' : 'Borrowing history'}><thead><tr>{(mode === 'books' ? ['Title', 'Author / ISBN', 'Category / publisher', 'Copies available', 'Status'] : ['Book', 'Borrower', 'Issued (your local time)', 'Due date', 'Status', 'Overdue days', 'Calculated fine']).map(label => <th key={label}>{label}</th>)}{admin && <th>Actions</th>}</tr></thead><tbody>
      {data.records.map(record => <tr key={record._id}>{mode === 'books' ? <>
        <td>{record.title}</td><td>{record.author}<br />{record.isbn}</td><td>{record.category}<br />{record.publisher}</td>
        <td>{record.requiresReview ? 'Review required' : `${record.availableCopies} / ${record.quantity}`}{record.pendingCount > 0 && <p>Circulation synchronization pending</p>}</td><td>{record.status || 'Review required'}</td>
        {admin && <td><button disabled={busy} onClick={() => edit(record)}>Edit title</button><button disabled={busy} onClick={() => remove(record)}>Delete title</button><button disabled={busy || record.requiresReview || record.status !== 'active' || record.availableCopies < 1} onClick={() => { setIssuing(record); setIssueForm({ borrowerEmail: '', dueDate: '', dailyFine: '0', currency: 'INR' }); }}>Issue book</button></td>}
      </> : <>
        <td>{record.bookId?.title || 'Unavailable title'}</td><td>{record.userId?.name}<br />{record.userId?.email}</td><td>{new Date(record.issuedAt).toLocaleString()}</td><td>{record.dueAt.slice(0, 10)}</td><td>{record.status === 'returned' ? 'Returned' : record.isOverdue ? 'Overdue' : 'Issued'}</td><td>{record.overdueDays}</td><td>{money(record.estimatedFineMinor, record.currency)}{record.status !== 'returned' && ' (estimated)'}</td>
        {admin && <td>{record.status !== 'returned' && <button disabled={busy} onClick={() => perform(async () => {
          await schoolRequest(`/api/library/books/${record.bookId._id}/loans/${record._id}/return`, { method: 'POST', body: {} }); await load(data.page);
        }, 'Book returned. Stock and final calculated fine saved.')}>Record book return</button>}</td>}
      </>}</tr>)}
    </tbody></WorkspaceTable>}
    {data && <div className="school-module-tabs"><button disabled={busy || data.page <= 1} onClick={() => perform(() => load(data.page - 1))}>Previous library page</button><span>Page {data.page} of {data.totalPages}</span><button disabled={busy || data.page >= data.totalPages} onClick={() => perform(() => load(data.page + 1))}>Next library page</button></div>}
  </section>;
}
