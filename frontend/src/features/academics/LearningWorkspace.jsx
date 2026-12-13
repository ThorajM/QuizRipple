import React, { useCallback, useEffect, useState } from 'react';
import WorkspaceTable from '../../shared/WorkspaceTable';
import { schoolRequest } from '../../shared/schoolApi';

const dateTimeField = value => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const emptyForm = resource => ({
  title: '', classId: '', sectionId: '', subjectId: '', content: '',
  status: resource === 'homework' ? 'draft' : 'active',
  dueAt: dateTimeField(Date.now() + 86400000), totalMarks: 100
});
const idOf = value => value?._id || value || '';

function Pages({ report, busy, onChange }) {
  return report?.total > 0 && <div className="school-module-tabs">
    <button disabled={busy || report.page <= 1} onClick={() => onChange(report.page - 1)}>Previous page</button>
    <span>Page {report.page} of {report.totalPages}</span>
    <button disabled={busy || report.page >= report.totalPages} onClick={() => onChange(report.page + 1)}>Next page</button>
  </div>;
}

export default function LearningWorkspace({ role, students = [], initialStudentId = '' }) {
  const staff = role === 'admin' || role === 'teacher';
  const [resource, setResource] = useState('homework');
  const [studentId, setStudentId] = useState(initialStudentId);
  const [setup, setSetup] = useState(null);
  const [data, setData] = useState(null);
  const [form, setForm] = useState(emptyForm('homework'));
  const [editing, setEditing] = useState(null);
  const [responses, setResponses] = useState({});
  const [review, setReview] = useState(null);
  const [submissions, setSubmissions] = useState(null);
  const [evaluation, setEvaluation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const homework = resource === 'homework';

  const loadSetup = useCallback(async () => setSetup(await schoolRequest('/api/academics')), []);
  const load = useCallback(async (page = 1) => {
    const query = new URLSearchParams({ page: String(page), ...(studentId ? { studentId } : {}) });
    setData(await schoolRequest(`/api/learning/${resource}?${query}`));
  }, [resource, studentId]);
  useEffect(() => {
    if (staff) loadSetup().catch(error => setError(error.message));
  }, [staff, loadSetup]);
  useEffect(() => {
    setData(null); setEditing(null); setForm(emptyForm(resource));
    setReview(null); setSubmissions(null); setEvaluation(null); setError(''); setMessage('');
    if (role === 'parent' && !studentId) return;
    setBusy(true);
    load().catch(error => setError(error.message)).finally(() => setBusy(false));
  }, [load, resource, role, studentId]);
  const perform = async (action, success = '') => {
    setBusy(true); setError(''); setMessage('');
    try { await action(); setMessage(success); }
    catch (error) { setError(error.message); } finally { setBusy(false); }
  };
  const field = (name, value) => setForm(previous => ({
    ...previous, [name]: value, ...(name === 'classId' ? { sectionId: '', subjectId: '' } : {})
  }));
  const save = event => {
    event.preventDefault();
    perform(async () => {
      const body = {
        title: form.title, classId: form.classId, sectionId: form.sectionId || null, subjectId: form.subjectId || null,
        status: form.status, [homework ? 'instructions' : 'description']: form.content,
        ...(homework ? { dueAt: new Date(form.dueAt).toISOString(), totalMarks: Number(form.totalMarks) } : {}),
        ...(editing ? { revision: editing.__v } : {})
      };
      await schoolRequest(`/api/learning/${resource}${editing ? `/${editing._id}` : ''}`, { method: editing ? 'PATCH' : 'POST', body });
      setEditing(null); setForm(emptyForm(resource)); setReview(null); setSubmissions(null);
      await load();
    }, 'Learning record saved.');
  };
  const edit = record => {
    setEditing(record); setError(''); setMessage('');
    setForm({ title: record.title, classId: idOf(record.classId), sectionId: idOf(record.sectionId),
      subjectId: idOf(record.subjectId), content: record[homework ? 'instructions' : 'description'], status: record.status,
      dueAt: record.dueAt ? dateTimeField(record.dueAt) : emptyForm(resource).dueAt, totalMarks: record.totalMarks ?? 100 });
  };
  const remove = record => {
    if (!window.confirm(`Delete "${record.title}"? Submitted homework must be retained.`)) return;
    perform(async () => {
      await schoolRequest(`/api/learning/${resource}/${record._id}`, { method: 'DELETE' });
      setEditing(null); setForm(emptyForm(resource)); setReview(null); setSubmissions(null); await load();
    }, 'Unused learning record deleted.');
  };
  const submit = (event, record, previous) => {
    event.preventDefault();
    perform(async () => {
      await schoolRequest(`/api/learning/homework/${record._id}/submit`, {
        method: 'POST', body: { textResponse: responses[record._id] ?? previous?.textResponse ?? '' }
      });
      await load(data.page);
    }, 'Your homework response was saved.');
  };
  const loadSubmissions = async (record, page = 1) => {
    setReview(record); setEvaluation(null);
    setSubmissions(await schoolRequest(`/api/learning/homework/${record._id}/submissions?page=${page}`));
  };
  const evaluate = event => {
    event.preventDefault();
    perform(async () => {
      await schoolRequest(`/api/learning/homework/${review._id}/submissions/${evaluation.id}`, {
        method: 'PATCH', body: {
          revision: evaluation.revision, status: evaluation.status, feedback: evaluation.feedback,
          ...(evaluation.status === 'evaluated' ? { marks: Number(evaluation.marks) } : {})
        }
      });
      await loadSubmissions(review, submissions.page);
    }, 'Evaluation saved.');
  };
  const classLabel = grade => `${grade.name} (${setup.years.find(year => year._id === grade.academicYearId)?.name || 'Year not assigned'})`;

  return <section>
    <h2>Homework and study materials</h2>
    <div className="school-module-tabs" role="group" aria-label="Learning modules">
      <button disabled={busy} className={homework ? 'active' : ''} onClick={() => setResource('homework')}>Homework</button>
      <button disabled={busy} className={!homework ? 'active' : ''} onClick={() => setResource('materials')}>Study materials</button>
      <button disabled={busy || (role === 'parent' && !studentId)} onClick={() => perform(() => load(data?.page || 1))}>Refresh records</button>
    </div>
    {role === 'parent' && <label>Child<select disabled={busy} required value={studentId} onChange={event => setStudentId(event.target.value)}><option value="">Select verified child</option>{students.map(child => <option key={child._id} value={child._id}>{child.name}</option>)}</select></label>}
    {error && <p className="school-message error" role="alert">{error}</p>}
    {message && <p className="school-message" role="status">{message}</p>}
    {staff && !setup && <p>Class setup is unavailable. <button disabled={busy} onClick={() => perform(loadSetup)}>Retry assigned classes</button></p>}
    {staff && setup && <form className="school-panel school-form" onSubmit={save}>
      <h3>{editing ? 'Edit' : 'Create'} {homework ? 'homework' : 'study material'}</h3>
      <p>Paste text content below. File attachments are not supported in this workflow.</p>
      {!setup.classes.length && <p>{role === 'teacher' ? 'Your administrator must assign you to a class first.' : 'Create academic classes first.'}</p>}
      <fieldset disabled={busy} className="school-request-fields">
        <label>Title<input required maxLength={160} value={form.title} onChange={event => field('title', event.target.value)} /></label>
        <label>Class<select required value={form.classId} onChange={event => field('classId', event.target.value)}><option value="">Select class</option>{setup.classes.map(grade => <option key={grade._id} value={grade._id}>{classLabel(grade)}</option>)}</select></label>
        <label>Section<select value={form.sectionId} onChange={event => field('sectionId', event.target.value)}><option value="">All sections</option>{setup.sections.filter(item => item.classId === form.classId).map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label>
        <label>Subject<select value={form.subjectId} onChange={event => field('subjectId', event.target.value)}><option value="">No specific subject</option>{setup.subjects.filter(item => item.classIds.includes(form.classId)).map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label>
        <label>{homework ? 'Instructions' : 'Material content'}<textarea required maxLength={20000} rows={6} value={form.content} onChange={event => field('content', event.target.value)} /></label>
        {homework && <div className="school-form-row"><label>Due date and time<input required type="datetime-local" value={form.dueAt} onChange={event => field('dueAt', event.target.value)} /></label><label>Total marks<input required type="number" min="0.01" max="10000" step="any" value={form.totalMarks} onChange={event => field('totalMarks', event.target.value)} /></label></div>}
        <label>Publication status<select value={form.status} onChange={event => field('status', event.target.value)}>{(homework ? ['draft', 'published', 'closed'] : ['active', 'archived']).map(status => <option key={status} value={status}>{status}</option>)}</select></label>
        <button className="school-primary" disabled={busy}>Save {homework ? 'homework' : 'material'}</button>
        {editing && <button type="button" disabled={busy} onClick={() => { setEditing(null); setForm(emptyForm(resource)); }}>Cancel editing</button>}
      </fieldset>
    </form>}
    {!data && busy && <p>Loading saved learning records...</p>}
    {data && <section>
      <p>{data.total} {homework ? 'homework assignments' : 'study materials'} available.</p>
      {!data.records.length && <p>No {homework ? 'homework' : 'materials'} available for this account.</p>}
      {data.records.map(record => {
        const submission = data.submissions.find(item => item.homeworkId === record._id);
        return <article className="school-panel" key={record._id}>
          <h3>{record.title}</h3><p>{record.classId?.name}{record.sectionId ? ` / ${record.sectionId.name}` : ' / All sections'}{record.subjectId ? ` / ${record.subjectId.name}` : ''} | {record.teacherId?.name || 'Former member'} | {record.status}</p>
          <p className="school-long-text">{record[homework ? 'instructions' : 'description']}</p>
          {homework && <p>Due {new Date(record.dueAt).toLocaleString()} | Total marks: {record.totalMarks}</p>}
          {staff && <div className="school-module-tabs">
            <button disabled={busy} onClick={() => edit(record)}>Edit</button><button disabled={busy} onClick={() => remove(record)}>Delete unused</button>
            {homework && <button disabled={busy} onClick={() => perform(() => loadSubmissions(record))}>Review submissions</button>}
          </div>}
          {submission && <div><h4>Saved response: {submission.status}</h4><p className="school-long-text">{submission.textResponse}</p>
            <p>Submitted {new Date(submission.submittedAt || submission.createdAt).toLocaleString()}{submission.status === 'evaluated' ? ` | Marks: ${submission.marks} / ${record.totalMarks}` : ''}</p>
            {submission.feedback && <p className="school-long-text">Teacher feedback: {submission.feedback}</p>}
          </div>}
          {record.canSubmit && <form className="school-form" onSubmit={event => submit(event, record, submission)}>
            <label>Your response<textarea required disabled={busy} rows={5} maxLength={20000} value={responses[record._id] ?? submission?.textResponse ?? ''} onChange={event => setResponses(previous => ({ ...previous, [record._id]: event.target.value }))} /></label>
            <p>Responses after the deadline are marked late while the teacher keeps homework open.</p>
            <button className="school-primary" disabled={busy}>{submission ? 'Submit requested revision' : 'Submit homework response'}</button>
          </form>}
        </article>;
      })}
      <Pages report={data} busy={busy} onChange={page => perform(() => load(page))} />
    </section>}
    {review && submissions && <section className="school-panel"><h3>Submissions: {review.title}</h3>
      <button disabled={busy} onClick={() => perform(() => loadSubmissions(review, submissions.page))}>Reload submissions</button>
      {!submissions.total && <p>No responses submitted yet.</p>}
      <WorkspaceTable label="Homework submissions"><thead><tr><th>Student</th><th>Status</th><th>Response</th><th>Marks / {review.totalMarks}</th><th>Feedback</th><th>Action</th></tr></thead><tbody>{submissions.records.map(item => <tr key={item._id}>
        <td>{item.studentId?.name || 'Former student'}</td><td>{item.status}</td><td><details><summary>Read response</summary><p className="school-long-text">{item.textResponse}</p></details></td><td>{item.marks ?? 'Not evaluated'}</td><td className="school-long-text">{item.feedback}</td>
        <td><button disabled={busy} onClick={() => setEvaluation({ id: item._id, revision: item.__v, marks: item.marks ?? '', feedback: item.feedback || '', status: 'evaluated', name: item.studentId?.name || 'Former student' })}>Evaluate</button></td>
      </tr>)}</tbody></WorkspaceTable>
      <Pages report={submissions} busy={busy} onChange={page => perform(() => loadSubmissions(review, page))} />
      {evaluation && <form className="school-form" onSubmit={evaluate}><h4>Evaluate {evaluation.name}</h4><fieldset disabled={busy} className="school-request-fields">
        <label>Evaluation status<select value={evaluation.status} onChange={event => setEvaluation({ ...evaluation, status: event.target.value })}><option value="evaluated">Evaluated</option><option value="resubmission">Request resubmission</option></select></label>
        {evaluation.status === 'evaluated' && <label>Awarded marks<input required type="number" min="0" max={review.totalMarks} step="any" value={evaluation.marks} onChange={event => setEvaluation({ ...evaluation, marks: event.target.value })} /></label>}
        <label>Feedback<textarea required={evaluation.status === 'resubmission'} maxLength={3000} rows={4} value={evaluation.feedback} onChange={event => setEvaluation({ ...evaluation, feedback: event.target.value })} /></label>
        <button className="school-primary" disabled={busy}>Save evaluation</button>
        <button type="button" disabled={busy} onClick={() => setEvaluation(null)}>Cancel evaluation</button>
      </fieldset></form>}
    </section>}
  </section>;
}
