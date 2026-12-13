import React, { useCallback, useEffect, useState } from 'react';
import WorkspaceTable from '../../shared/WorkspaceTable';
import { schoolRequest } from '../../shared/schoolApi';

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const newPeriod = () => ({ name: '', startTime: '', endTime: '', teacherId: '', subjectId: '', room: '' });
const idOf = value => value?._id || value || '';

export default function TimetableWorkspace({ schoolWide = false, role, students = [], initialStudentId = '' }) {
  const staff = (role === 'admin' || schoolWide) || role === 'teacher';
  const [setup, setSetup] = useState(null);
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [studentId, setStudentId] = useState(initialStudentId);
  const [data, setData] = useState(null);
  const [day, setDay] = useState('Monday');
  const [entries, setEntries] = useState([newPeriod()]);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const loadSetup = useCallback(async () => setSetup(await schoolRequest(schoolWide ? '/api/academics?scope=timetable' : '/api/academics')), [schoolWide]);
  const load = useCallback(async () => {
    if ((staff && !classId) || (role === 'parent' && !studentId)) { setData(null); return; }
    const query = new URLSearchParams(Object.fromEntries(Object.entries({ classId, sectionId, studentId }).filter(([, value]) => value)));
    setData(await schoolRequest(`/api/timetable?${query}`));
  }, [staff, role, classId, sectionId, studentId]);
  useEffect(() => { if (staff) loadSetup().catch(error => setError(error.message)); }, [staff, loadSetup]);
  useEffect(() => {
    setData(null); setBusy(true); setError(''); setMessage('');
    load().catch(error => setError(error.message)).finally(() => setBusy(false));
  }, [load]);
  const perform = async (action, success = '') => {
    setBusy(true); setError(''); setMessage('');
    try { await action(); setMessage(success); }
    catch (error) { setError(error.message); } finally { setBusy(false); }
  };
  const reset = () => { setEditing(null); setEntries([newPeriod()]); setDay('Monday'); };
  const field = (index, key, value) => setEntries(previous => previous.map((entry, current) => current === index ? { ...entry, [key]: value } : entry));
  const save = event => {
    event.preventDefault();
    perform(async () => {
      await schoolRequest(`/api/timetable${editing ? `/${editing._id}` : ''}`, {
        method: editing ? 'PATCH' : 'POST',
        body: { classId, sectionId, day, entries, ...(editing ? { revision: editing.__v } : {}) }
      });
      reset(); await load();
    }, 'Weekly timetable saved.');
  };
  const edit = record => {
    setClassId(idOf(record.classId)); setSectionId(idOf(record.sectionId)); setDay(record.day); setEditing(record);
    setEntries(record.requiresReview ? [newPeriod()] : record.entries.map(entry => ({ name: entry.name, startTime: entry.startTime, endTime: entry.endTime,
      teacherId: idOf(entry.teacherId), subjectId: idOf(entry.subjectId), room: entry.room })));
  };
  const remove = record => {
    if (!window.confirm(`Delete the ${record.day} schedule for ${record.sectionId?.name}?`)) return;
    perform(async () => {
      await schoolRequest(`/api/timetable/${record._id}`, { method: 'DELETE', body: { revision: record.__v } });
      reset(); await load();
    }, 'Day schedule deleted.');
  };
  const teachers = setup?.people.filter(person => person.role === 'teacher' && person.isActive !== false &&
    setup.teacherAssignments.some(item => item.teacherId === person._id && item.classId === classId && item.status === 'active')) || [];
  return <section className="school-timetable">
    <h2>Weekly timetable</h2>
    {error && <p className="school-message error" role="alert">{error}</p>}
    {message && <p className="school-message" role="status">{message}</p>}
    {staff && !setup && <button disabled={busy} onClick={() => perform(loadSetup)}>Load assigned classes</button>}
    <fieldset disabled={busy} className="school-request-fields">
      {staff && setup && <div className="school-form school-form-row">
        <label>Timetable class<select value={classId} onChange={event => { setClassId(event.target.value); setSectionId(''); reset(); }}><option value="">Select class</option>{setup.classes.map(grade => <option key={grade._id} value={grade._id}>{grade.name} ({setup.years.find(year => year._id === grade.academicYearId)?.name || 'Year not assigned'})</option>)}</select></label>
        <label>Timetable section<select value={sectionId} onChange={event => { setSectionId(event.target.value); reset(); }}><option value="">All sections (view only)</option>{setup.sections.filter(section => section.classId === classId).map(section => <option key={section._id} value={section._id}>{section.name}</option>)}</select></label>
      </div>}
      {role === 'parent' && <label>Child<select value={studentId} onChange={event => setStudentId(event.target.value)}><option value="">Select verified child</option>{students.map(child => <option key={child._id} value={child._id}>{child.name}</option>)}</select></label>}
      <button disabled={busy || (staff && !classId) || (role === 'parent' && !studentId)} onClick={() => perform(load)}>Refresh timetable</button>
    </fieldset>
    <p>All period times use the school timezone: {data?.timeZone || setup?.timeZone || 'loading'}.</p>
    {data?.legacyCount > 0 && <p role="status">{data.legacyCount} older day schedule(s) require administrator review and are not published. Administrators can edit or delete them below.</p>}
    {(role === 'admin' || schoolWide) && setup && classId && sectionId && <form className="school-panel school-form" onSubmit={save}>
      <h3>{editing ? 'Edit day schedule' : 'Create day schedule'}</h3>
      <fieldset disabled={busy} className="school-request-fields">
        <label>Weekday<select value={day} onChange={event => setDay(event.target.value)}>{days.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        <p>Assign teachers and subjects in Academic setup first. Each day supports up to 20 non-overlapping periods.</p>
        {entries.map((entry, index) => <fieldset key={index}><legend>Period {index + 1}</legend>
          <label>Period name<input required maxLength={80} aria-label={`Period name ${index + 1}`} value={entry.name} onChange={event => field(index, 'name', event.target.value)} /></label>
          <div className="school-form-row"><label>Start time<input required type="time" aria-label={`Start time ${index + 1}`} value={entry.startTime} onChange={event => field(index, 'startTime', event.target.value)} /></label><label>End time<input required type="time" aria-label={`End time ${index + 1}`} value={entry.endTime} onChange={event => field(index, 'endTime', event.target.value)} /></label></div>
          <label>Scheduled teacher<select required aria-label={`Scheduled teacher ${index + 1}`} value={entry.teacherId} onChange={event => field(index, 'teacherId', event.target.value)}><option value="">Select assigned teacher</option>{teachers.map(person => <option key={person._id} value={person._id}>{person.name}</option>)}</select></label>
          <label>Scheduled subject<select required aria-label={`Scheduled subject ${index + 1}`} value={entry.subjectId} onChange={event => field(index, 'subjectId', event.target.value)}><option value="">Select subject</option>{setup.subjects.filter(subject => subject.classIds.includes(classId)).map(subject => <option key={subject._id} value={subject._id}>{subject.name}</option>)}</select></label>
          <label>Room code<input maxLength={60} aria-label={`Room code ${index + 1}`} value={entry.room} onChange={event => field(index, 'room', event.target.value)} /></label>
          <button type="button" disabled={entries.length <= 1} onClick={() => setEntries(previous => previous.filter((_, current) => current !== index))}>Remove period {index + 1}</button>
        </fieldset>)}
        <button type="button" disabled={entries.length >= 20} onClick={() => setEntries(previous => [...previous, newPeriod()])}>Add period</button>
        <button className="school-primary" disabled={busy}>Save weekly timetable</button>
        {editing && <button type="button" onClick={reset}>Cancel schedule editing</button>}
      </fieldset>
    </form>}
    {busy && !data && <p>Loading timetable...</p>}
    {data && !data.records.length && <p>No day schedules have been published for this selection.</p>}
    {data?.records.map(record => <section className="school-panel" key={record._id}>
      <h3>{record.day}: {record.classId?.name} / {record.sectionId?.name}</h3>
      {record.requiresReview && <p>This older schedule must be entered and validated before publication.</p>}
      <WorkspaceTable label={record.day + " timetable"}><thead><tr><th>Period</th><th>Time</th><th>Subject</th><th>Teacher</th><th>Room</th></tr></thead><tbody>{record.entries.map((entry, index) => <tr key={index}>
        <td>{entry.name}</td><td>{entry.startTime} - {entry.endTime}</td><td>{entry.subjectId?.name || 'Unavailable subject'}</td><td>{entry.teacherId?.name || 'Former teacher'}</td><td>{entry.room || 'Not specified'}</td>
      </tr>)}</tbody></WorkspaceTable>
      {(role === 'admin' || schoolWide) && <div className="school-module-tabs"><button disabled={busy} onClick={() => edit(record)}>Edit schedule</button><button disabled={busy} onClick={() => remove(record)}>Delete day schedule</button></div>}
    </section>)}
  </section>;
}
