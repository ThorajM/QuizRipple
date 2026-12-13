import React, { useCallback, useEffect, useState } from 'react';
import WorkspaceTable from '../../shared/WorkspaceTable';
import { API, localDate, schoolRequest } from '../../shared/schoolApi';

const statuses = ['present', 'absent', 'late', 'half-day', 'leave'];
const initialFrom = () => localDate(new Date(Date.now() - 29 * 86400000));

export default function AttendanceWorkspace({ schoolWide = false, role, students = [], initialStudentId = '' }) {
  const staff = (role === 'admin' || schoolWide) || role === 'teacher';
  const [setup, setSetup] = useState(null);
  const [mode, setMode] = useState(staff ? 'register' : 'report');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [studentId, setStudentId] = useState(initialStudentId);
  const [date, setDate] = useState(localDate());
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(localDate());
  const [roster, setRoster] = useState(null);
  const [entries, setEntries] = useState({});
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadSetup = useCallback(async () => {
    const data = await schoolRequest(schoolWide ? '/api/academics?scope=attendance' : '/api/academics');
    setSetup(data); setDate(data.schoolToday); setTo(data.schoolToday);
  }, [schoolWide]);
  useEffect(() => {
    if (staff) loadSetup().catch(error => setError(error.message));
  }, [staff, loadSetup]);

  const filters = page => new URLSearchParams(Object.fromEntries(Object.entries({
    classId: staff ? classId : '', sectionId: staff ? sectionId : '', studentId,
    from, to, page: String(page)
  }).filter(([, value]) => value)));
  const changeClass = value => { setClassId(value); setSectionId(''); setRoster(null); setEntries({}); setReport(null); };
  const loadRoster = async event => {
    event.preventDefault(); setBusy(true); setError(''); setMessage(''); setRoster(null);
    try {
      const result = await schoolRequest(`/api/attendance/roster?${new URLSearchParams({ classId, sectionId, date })}`);
      setRoster(result.students);
      setEntries(Object.fromEntries(result.students.map(student => {
        const record = result.records.find(item => item.studentId === student.id);
        return [student.id, { studentId: student.id, status: record?.status || '', remarks: record?.remarks || '' }];
      })));
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  };
  const save = async event => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      const data = await schoolRequest('/api/attendance', { method: 'POST', body: { classId, sectionId, date, records: Object.values(entries) } });
      setMessage(`Attendance saved for ${data.count} students.`);
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  };
  const loadReport = async (page = 1) => {
    setBusy(true); setError(''); setMessage(''); setReport(null);
    try { setReport(await schoolRequest(`/api/attendance?${filters(page)}`)); }
    catch (error) { setError(error.message); } finally { setBusy(false); }
  };
  const download = async () => {
    setBusy(true); setError('');
    try {
      const response = await fetch(`${API}/api/attendance/export?${filters(1)}`, { headers: { Authorization: `Bearer ${localStorage.getItem('authToken')}` } });
      if (!response.ok) throw new Error((await response.json()).message || 'Attendance export failed');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url; link.download = 'attendance.csv';
      document.body.appendChild(link); link.click(); link.remove();
      // Allow the browser to consume the blob before releasing it.
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  };
  const sections = setup?.sections.filter(section => section.classId === classId) || [];
  return <section>
    <h2>Attendance</h2>
    {staff && <div className="school-module-tabs" role="group" aria-label="Attendance views"><button aria-pressed={mode === 'register'} disabled={busy} onClick={() => { setMode('register'); setError(''); }}>Daily register</button><button aria-pressed={mode === 'report'} disabled={busy} onClick={() => { setMode('report'); setError(''); }}>Reports and export</button></div>}
    {error && <p className="school-message error" role="alert">{error}</p>}
    {message && <p className="school-message" role="status">{message}</p>}
    {staff && !setup && !error && <p>Loading your assigned classes...</p>}
    {staff && !setup && error && <button onClick={() => { setError(''); loadSetup().catch(error => setError(error.message)); }}>Retry assigned classes</button>}
    {staff && setup && !setup.classes.length && <p>{(role === 'admin' || schoolWide) ? 'Add academic years, classes, sections and enroll students in Academic setup first.' : 'Your administrator must assign you to a class before you can mark or report attendance.'}</p>}
    <form className="school-panel school-form" onSubmit={mode === 'register' ? loadRoster : event => { event.preventDefault(); loadReport(); }}>
      <fieldset disabled={busy} className="school-request-fields">
      {staff && <div className="school-form-row">
        <label>Class<select required={mode === 'register' || (role === 'teacher' && !schoolWide)} value={classId} onChange={event => changeClass(event.target.value)}><option value="">{mode === 'report' && (role === 'admin' || schoolWide) ? 'All classes' : 'Select class'}</option>{setup?.classes.map(grade => <option key={grade._id} value={grade._id}>{grade.name} ({setup.years.find(year => year._id === grade.academicYearId)?.name || 'Year not assigned'})</option>)}</select></label>
        <label>Section<select required={mode === 'register'} value={sectionId} onChange={event => { setSectionId(event.target.value); setRoster(null); setReport(null); }}><option value="">{mode === 'report' ? 'All sections' : 'Select section'}</option>{sections.map(section => <option key={section._id} value={section._id}>{section.name}</option>)}</select></label>
      </div>}
      {role === 'parent' && <label>Child<select required value={studentId} onChange={event => { setStudentId(event.target.value); setReport(null); }}><option value="">Select verified child</option>{students.map(child => <option key={child._id} value={child._id}>{child.name}</option>)}</select></label>}
      {mode === 'register'
        ? <label>Attendance date ({setup?.timeZone || 'school time'})<input required type="date" max={setup?.schoolToday} value={date} onChange={event => { setDate(event.target.value); setRoster(null); }} /></label>
        : <div className="school-form-row"><label>From<input required type="date" value={from} onChange={event => { setFrom(event.target.value); setReport(null); }} /></label><label>To<input required type="date" value={to} onChange={event => { setTo(event.target.value); setReport(null); }} /></label></div>}
      <button className="school-primary" disabled={busy || (staff && !setup)}>{busy ? 'Loading...' : mode === 'register' ? 'Load class register' : 'Load attendance report'}</button>
      </fieldset>
    </form>
    {mode === 'register' && roster && <form className="school-panel school-form" onSubmit={save}>
      <h3>Register for {date}</h3>
      <fieldset disabled={busy} className="school-request-fields">
      {!roster.length ? <p>No active enrolled students in this section.</p> : <>
        <button type="button" disabled={busy} onClick={() => setEntries(previous => Object.fromEntries(Object.entries(previous).map(([id, entry]) => [id, { ...entry, status: 'present' }])))}>Mark all present</button>
        <WorkspaceTable label="Daily attendance register"><thead><tr><th>Roll</th><th>Student</th><th>Status</th><th>Remarks</th></tr></thead><tbody>{roster.map(student => <tr key={student.id}>
          <td>{student.rollNumber}</td><td>{student.name}</td><td><select required aria-label={`Attendance for ${student.name}`} value={entries[student.id]?.status || ''} onChange={event => setEntries(previous => ({ ...previous, [student.id]: { ...previous[student.id], status: event.target.value } }))}><option value="">Select status</option>{statuses.map(status => <option key={status} value={status}>{status}</option>)}</select></td>
          <td><input maxLength={300} aria-label={`Remarks for ${student.name}`} value={entries[student.id]?.remarks || ''} onChange={event => setEntries(previous => ({ ...previous, [student.id]: { ...previous[student.id], remarks: event.target.value } }))} /></td>
        </tr>)}</tbody></WorkspaceTable><button className="school-primary" disabled={busy}>Save attendance register</button>
      </>}
      </fieldset>
    </form>}
    {mode === 'report' && report && <section className="school-panel"><h3>Attendance report</h3>
      <p>{report.total} saved records. {Object.entries(report.counts).map(([status, count]) => `${status}: ${count}`).join(' | ')}</p>
      <button disabled={busy || !report.total} onClick={download}>Download filtered CSV</button>
      <WorkspaceTable label="Attendance report"><thead><tr><th>Date</th><th>Student</th><th>Class</th><th>Section</th><th>Status</th><th>Remarks</th></tr></thead><tbody>{report.records.map(item => <tr key={item._id}>
        <td>{item.date}</td><td>{item.studentId?.name}</td><td>{item.classId?.name}</td><td>{item.sectionId?.name}</td><td>{item.status}</td><td>{item.remarks}</td>
      </tr>)}</tbody></WorkspaceTable>
      {!report.total ? <p>No attendance records match this period.</p> : <div className="school-module-tabs"><button disabled={busy || report.page <= 1} onClick={() => loadReport(report.page - 1)}>Previous page</button><span>Page {report.page} of {report.totalPages}</span><button disabled={busy || report.page >= report.totalPages} onClick={() => loadReport(report.page + 1)}>Next page</button></div>}
    </section>}
  </section>;
}
