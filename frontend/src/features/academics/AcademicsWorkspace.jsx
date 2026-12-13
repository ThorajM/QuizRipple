import React, { useCallback, useEffect, useState } from 'react';
import WorkspaceTable from '../../shared/WorkspaceTable';
import { schoolRequest } from '../../shared/schoolApi';

const configs = {
  years: { label: 'Academic years', fields: [['name', 'Year name'], ['startDate', 'Start date', 'date'], ['endDate', 'End date', 'date']] },
  classes: { label: 'Classes', fields: [['name', 'Class name'], ['academicYearId', 'Academic year', 'years'], ['capacity', 'Capacity', 'number']] },
  sections: { label: 'Sections', fields: [['name', 'Section name'], ['classId', 'Class', 'classes'], ['capacity', 'Capacity', 'number']] },
  subjects: { label: 'Subjects', fields: [['name', 'Subject name'], ['code', 'Subject code', 'optional'], ['classIds', 'Classes offering this subject', 'classes-multiple']] },
  enrollments: { label: 'Enrollments', fields: [['studentId', 'Student', 'students'], ['classId', 'Class', 'classes'], ['sectionId', 'Section', 'sections'], ['rollNumber', 'Roll number', 'optional'], ['status', 'Enrollment status', 'enrollment-status']] },
  'teacher-assignments': { label: 'Teacher assignments', dataKey: 'teacherAssignments', fields: [['teacherId', 'Teacher', 'teachers'], ['classId', 'Class', 'classes'], ['subjectId', 'Subject (optional: whole-class teacher)', 'subjects-optional'], ['status', 'Assignment status', 'teaching-status']] }
};

const emptyForm = resource => Object.fromEntries(configs[resource].fields.map(([key, , type]) =>
  [key, type === 'classes-multiple' ? [] : type === 'number' ? 40 : key === 'status' ? 'active' : '']));
const labelRecord = record => record.name || record.title || record._id;

export default function AcademicsWorkspace({ onClassesChange, delegated = false }) {
  const [data, setData] = useState(null);
  const [resource, setResource] = useState('years');
  const [form, setForm] = useState(emptyForm('years'));
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [logs, setLogs] = useState(null);
  const classLabel = record => `${record.name} (${data?.years.find(year => year._id === record.academicYearId)?.name || 'Year not assigned'})`;

  const load = useCallback(async () => {
    const result = await schoolRequest(delegated ? '/api/academics?scope=academics' : '/api/academics');
    setData(result);
    onClassesChange?.(result.classes.map(grade => ({
      ...grade, yearName: result.years.find(year => year._id === grade.academicYearId)?.name
    })));
  }, [onClassesChange, delegated]);
  useEffect(() => { load().catch(error => setError(error.message)); }, [load]);

  const options = type => {
    if (type === 'years') return data.years;
    if (type === 'classes' || type === 'classes-multiple') return data.classes;
    if (type === 'sections') return data.sections.filter(item => String(item.classId) === form.classId);
    if (type === 'subjects-optional') return data.subjects.filter(item => item.classIds.includes(form.classId));
    if (type === 'students' || type === 'teachers') return data.people.filter(item => item.role === (type === 'students' ? 'student' : 'teacher'));
    if (type === 'enrollment-status') return ['active', 'promoted', 'withdrawn'].map(value => ({ _id: value, name: value }));
    if (type === 'teaching-status') return ['active', 'inactive'].map(value => ({ _id: value, name: value }));
    return [];
  };
  const reset = key => { setEditing(null); setForm(emptyForm(key)); };
  const changeResource = key => { setResource(key); reset(key); setMessage(''); setError(''); };
  const setField = (key, value) => {
    setForm(previous => ({ ...previous, [key]: value, ...(key === 'classId' ? { sectionId: '', subjectId: '' } : {}) }));
  };

  const save = async event => {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const body = Object.fromEntries(configs[resource].fields.map(([key, , type]) =>
        [key, type === 'number' ? Number(form[key]) : type === 'subjects-optional' ? form[key] || null : form[key]]));
      await schoolRequest(`/api/academics/${resource}${editing ? `/${editing}` : ''}`, { method: editing ? 'PATCH' : 'POST', body });
      await load();
      reset(resource);
      setMessage('Academic record saved.');
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  };
  const edit = record => {
    setEditing(record._id);
    setForm(Object.fromEntries(configs[resource].fields.map(([key, , type]) => [key,
      type === 'date' ? record[key]?.slice(0, 10) || '' : record[key] ?? (type === 'classes-multiple' ? [] : '')
    ])));
    setError(''); setMessage('');
  };
  const remove = async record => {
    if (!window.confirm(`Delete ${labelRecord(record)}? Records already used by your school cannot be deleted.`)) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await schoolRequest(`/api/academics/${resource}/${record._id}`, { method: 'DELETE' });
      await load(); reset(resource); setMessage('Unused academic record deleted.');
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  };
  const activate = async record => {
    setBusy(true); setError('');
    try {
      await schoolRequest(`/api/academics/years/${record._id}/activate`, { method: 'POST' });
      await load(); setMessage('Current academic year updated.');
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  };
  const showAudit = async () => {
    setBusy(true); setError('');
    try { setLogs((await schoolRequest('/api/academics/audit')).logs); }
    catch (error) { setError(error.message); } finally { setBusy(false); }
  };
  const display = (record, key, type) => {
    if (type === 'date') return record[key]?.slice(0, 10);
    if (type === 'classes-multiple') return data.classes.filter(item => record[key]?.includes(item._id)).map(classLabel).join(', ');
    if (key === 'classId') {
      const grade = data.classes.find(item => item._id === record[key]);
      return grade ? classLabel(grade) : 'Unavailable class';
    }
    const lists = { academicYearId: data.years, classId: data.classes, sectionId: data.sections,
      studentId: data.people, teacherId: data.people, subjectId: data.subjects };
    if (lists[key]) return lists[key].find(item => item._id === record[key])?.name || (record[key] ? 'Unavailable record' : 'All subjects');
    return record[key];
  };

  if (!data) return <section className="school-panel">{error ? <><p role="alert">{error}</p><button onClick={() => load().catch(error => setError(error.message))}>Retry academic setup</button></> : <p>Loading academic records...</p>}</section>;
  const config = configs[resource];
  return <section>
    <div className="school-module-tabs" role="group" aria-label="Academic modules">
      {Object.entries(configs).filter(([key]) => !delegated || key !== 'teacher-assignments').map(([key, value]) => <button key={key} disabled={busy} className={resource === key ? 'active' : ''} onClick={() => changeResource(key)}>{value.label}</button>)}
    </div>
    <p>Create a year, classes and sections first. Then enroll students. Only school administrators can assign teachers to classes.</p>
    {error && <p className="school-message error" role="alert">{error}</p>}
    {message && <p className="school-message" role="status">{message}</p>}
    <form className="school-panel school-form" onSubmit={save}>
      <h2>{editing ? 'Edit' : 'Add'} {config.label.toLowerCase()}</h2>
      <fieldset disabled={busy} className="school-request-fields">
      {config.fields.map(([key, label, type = 'text']) => type === 'classes-multiple'
        ? <fieldset key={key}><legend>{label}</legend>{options(type).map(item => <label className="school-checkbox" key={item._id}><input type="checkbox" checked={form[key].includes(item._id)} onChange={event => setField(key, event.target.checked ? [...form[key], item._id] : form[key].filter(id => id !== item._id))} />{classLabel(item)}</label>)}</fieldset>
        : <label key={key}>{label}{['text', 'date', 'number', 'optional'].includes(type)
          ? <input type={type === 'optional' ? 'text' : type} required={type !== 'optional'} min={type === 'number' ? 1 : undefined} max={type === 'number' ? 1000 : undefined} value={form[key]} onChange={event => setField(key, event.target.value)} />
          : <select required={type !== 'subjects-optional'} disabled={Boolean(editing) && key === 'studentId'} value={form[key]} onChange={event => setField(key, event.target.value)}>
            <option value="">{type === 'subjects-optional' ? 'Whole class / all subjects' : 'Select...'}</option>
            {options(type).map(item => <option value={item._id} key={item._id}>{type === 'classes' ? classLabel(item) : item.name}{item.email ? ` (${item.email})` : ''}</option>)}
          </select>}</label>)}
      <button className="school-primary" disabled={busy}>{busy ? 'Saving...' : 'Save academic record'}</button>
      {editing && <button type="button" disabled={busy} onClick={() => reset(resource)}>Cancel editing</button>}
      </fieldset>
    </form>
    <section className="school-panel"><h2>{config.label}</h2><WorkspaceTable label={config.label}>
      <thead><tr>{config.fields.map(([key, label]) => <th key={key}>{label}</th>)}<th>Actions</th></tr></thead>
      <tbody>{data[config.dataKey || resource].map(record => <tr key={record._id}>
        {config.fields.map(([key, , type]) => <td key={key}>{display(record, key, type)}</td>)}
        <td><button disabled={busy} onClick={() => edit(record)}>Edit</button>
          {!['enrollments', 'teacher-assignments'].includes(resource) && <button disabled={busy} onClick={() => remove(record)}>Delete</button>}
          {resource === 'years' && <button disabled={busy || data.currentAcademicYearId === record._id} onClick={() => activate(record)}>{data.currentAcademicYearId === record._id ? 'Current year' : 'Set current'}</button>}
        </td></tr>)}</tbody>
    </WorkspaceTable>{!data[config.dataKey || resource].length && <p>No {config.label.toLowerCase()} have been added.</p>}</section>
    {!delegated && <section className="school-panel"><h2>School audit history</h2><button disabled={busy} onClick={showAudit}>Load latest audit history</button>
      {logs && <><WorkspaceTable label="Audit history"><thead><tr><th>Date</th><th>Actor</th><th>Action</th><th>Module</th><th>Changes</th></tr></thead><tbody>{logs.map(log => <tr key={log._id}>
        <td>{new Date(log.createdAt).toLocaleString()}</td><td>{log.actorId?.name || 'Former member'}</td><td>{log.action}</td><td>{log.entity}</td><td><details><summary>View saved change</summary><pre>{JSON.stringify({ before: log.before, after: log.after }, null, 2)}</pre></details></td>
      </tr>)}</tbody></WorkspaceTable>{!logs.length && <p>No audit records yet.</p>}</>}
    </section>}
  </section>;
}
