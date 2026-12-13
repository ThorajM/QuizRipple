import React, { useEffect, useState } from 'react';
import { History, Search, ShieldCheck, UserRound } from 'lucide-react';
import { schoolRequest } from '../../shared/schoolApi';

const teacherRole = { title: 'Teacher', permissions: [], revision: 0 };
const equal = (a,b) => a.title === b.title && a.permissions.length === b.permissions.length &&
  a.permissions.every(key => b.permissions.includes(key));

function AccessEditor({ teacher, catalog, onSaved }) {
  const current = teacher.staffAccess || teacherRole;
  const [grant, setGrant] = useState(current);
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const path = `/api/school/people/${teacher._id}/access`;
  useEffect(() => {
    let active = true;
    schoolRequest(path).then(data => {
      if (active) {
        setHistory(data.history);
        if ((data.staffAccess?.revision || 0) !== current.revision) setError('Access has changed. Refresh the page before editing.');
      }
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [path, current.revision]);
  const update = partial => { setMessage(''); setGrant({ ...grant, ...partial }); };
  const save = async event => {
    event.preventDefault();
    setBusy(true); setMessage(''); setError('');
    try {
      const data = await schoolRequest(path, { method: 'PUT', body: grant });
      setGrant(data.staffAccess);
      onSaved(teacher._id, data.staffAccess);
      setHistory(previous => [data.entry, ...(previous || [])].slice(0,25));
      setMessage(`Saved ${teacher.name} as ${grant.title}. Access applies immediately. Refresh their workspace to update the menu.`);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const standard = grant.title === 'Teacher';
  return <section className="school-panel access-editor">
    <header><span className="workspace-avatar">{teacher.name[0]}</span><div><h2>{teacher.name}</h2><p>{teacher.email}</p></div></header>
    <form onSubmit={save}>
      <label className="access-label">Staff role<select disabled={busy} value={grant.title} onChange={event => {
        const title = event.target.value;
        update({ title, permissions: catalog.presets[title] });
      }}>{Object.keys(catalog.presets).map(title => <option key={title} disabled={teacher.isActive === false && title !== 'Teacher'}>{title}</option>)}</select></label>
      {teacher.isActive === false && <p role="status">Inactive account. You can remove access or activate the teacher in People.</p>}
      {standard ? <p>Standard teaching access only. Choose a leadership role to start with recommended permissions, or Custom role to choose them individually.</p> :
        <fieldset disabled={busy || teacher.isActive === false}><legend>School-wide permissions · {grant.permissions.length} selected</legend>
          <p>Changes apply only to this teacher. Their regular teaching access stays in place.</p>
          {Object.entries(catalog.permissions).map(([key, [name, hint]]) => <label key={key}>
            <input type="checkbox" checked={grant.permissions.includes(key)} onChange={event =>
              update({ permissions: event.target.checked ? [...grant.permissions, key] : grant.permissions.filter(k => k !== key) })}/>
            <span><strong>{name}</strong><small>{hint}</small></span>
          </label>)}
          {!grant.permissions.length && <p>Select at least one permission or switch back to Teacher.</p>}
        </fieldset>}
      {message && <div className="school-message" role="status">{message}</div>}
      {error && <div className="school-message error" role="alert">{error}</div>}
      <div className="access-actions">
        <button className="school-primary" disabled={busy || equal(current, grant) || (!standard && (!grant.permissions.length || teacher.isActive === false))}>{busy ? 'Saving…' : standard && current.permissions.length ? 'Remove extra access' : 'Save access'}</button>
        {!equal(current, grant) && <button type="button" disabled={busy} onClick={() => update(current)}>Cancel changes</button>}
        {current.permissions.length > 0 && !standard && <button type="button" disabled={busy} onClick={() => update({ title: 'Teacher', permissions: [] })}>Reset to Teacher</button>}
      </div>
    </form>
    <details><summary><History size={16}/> Access history</summary>
      {history?.length ? history.map(entry => <article className="school-list-item" key={entry.after.revision}>
        <strong>{entry.before.title} → {entry.after.title}</strong>
        <p>{entry.actor} · {new Date(entry.at).toLocaleString()}</p>
        <p>{entry.after.permissions.map(k => catalog.permissions[k]?.[0]).join(', ') || 'Standard teaching access only'}</p>
      </article>) : <p>{history ? 'No changes recorded.' : 'Loading history…'}</p>}
    </details>
  </section>;
}

export default function StaffRoles({ initialTeacher, people, catalog, onSaved, onPeople }) {
  const teachers = people.filter(person => person.role === 'teacher');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(teachers.find(person => person._id === initialTeacher)?._id || teachers[0]?._id);
  const matches = teachers.filter(person => [person.name, person.email, person.staffAccess?.title || 'Teacher']
    .some(value => value.toLowerCase().includes(query.trim().toLowerCase())));
  const teacher = matches.find(person => person._id === selected);
  if (!catalog) return <p role="alert">Role settings are unavailable. Refresh to try again.</p>;
  return <div className="role-grid">
    <section className="school-panel role-list">
      <h2>Teaching staff <small>{teachers.length}</small></h2>
      <label className="directory-search"><Search size={17}/><input aria-label="Search teachers" type="search" placeholder="Find a teacher or role" value={query} onChange={e => setQuery(e.target.value)}/></label>
      <div>{matches.map(person => <button key={person._id} aria-pressed={selected === person._id} onClick={() => setSelected(person._id)}>
        {person.staffAccess?.permissions.length ? <ShieldCheck size={19}/> : <UserRound size={19}/>}
        <span><strong>{person.name}</strong><small>{person.staffAccess?.title || 'Teacher'}{person.isActive === false && ' · Inactive'}</small></span>
      </button>)}</div>
      {!matches.length && <p>{teachers.length ? 'No teachers match your search.' : 'Create a teacher account in People to assign a role.'}</p>}
      <button onClick={onPeople}>Manage people</button>
    </section>
    {matches.length > 0 && !teacher && <p className="school-panel">Select a teacher to review their permissions.</p>}
    {teacher && <AccessEditor key={teacher._id} teacher={teacher} catalog={catalog} onSaved={(id, access) => { setQuery(''); onSaved(id, access); }}/>}
  </div>;
}
