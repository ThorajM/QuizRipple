import React, { useEffect, useState } from 'react';
import WorkspaceTable from './WorkspaceTable';
import { schoolRequest } from '../schoolApi';
import useWorkspaceLocation from '../useWorkspaceLocation';
import WorkspaceSidebar, { WorkspaceIcon } from './WorkspaceSidebar';
import SchoolAccount from './SchoolAccount';
import '../styles/SchoolPortal.css';

const views = ['overview', 'account'];

export default function PlatformPortal({ onSuccess, onLogout }) {
  const { view, setView, params, invalidView } = useWorkspaceLocation(views);
  const search = params.get('search') || '';
  const [draft, setDraft] = useState(search);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const current = result?.search === search ? result : null;

  useEffect(() => { setDraft(search); }, [search]);
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    Promise.all([
      schoolRequest('/api/platform/overview'),
      schoolRequest(`/api/platform/schools?${new URLSearchParams({ search })}`)
    ]).then(([overview, directory]) => {
      if (active) setResult({ search, overview: overview.overview, schools: directory.schools });
    }).catch(error => { if (active) setError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [search, reload]);

  const changeStatus = async (school, status) => {
    if (!window.confirm(`${status === 'inactive' ? 'Suspend' : 'Reactivate'} ${school.name}?`)) return;
    setBusy(true); setError('');
    try {
      await schoolRequest(`/api/platform/schools/${school._id}/status`, { method: 'PATCH', body: { status } });
      setReload(value => value + 1);
      onSuccess?.(`School ${status === 'active' ? 'reactivated' : 'suspended'}`);
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  };

  return <main className="school-portal">
    <WorkspaceSidebar title="SchoolSphere" subtitle="Platform administration" onOverview={() => setView('overview')} onLogout={onLogout}>
      <div className="workspace-nav-group"><p>PLATFORM</p>{[
        ['overview', 'Platform overview', 'overview'], ['account', 'Account security', 'account']
      ].map(([id, label, icon]) => <button key={id} className={view === id ? 'active' : ''} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}><WorkspaceIcon name={icon} /><span>{label}</span></button>)}</div>
    </WorkspaceSidebar>
    <section className="school-content">
      <header className="school-header"><div><p>SCHOOLSPHERE / PLATFORM WORKSPACE</p><h1>{view === 'account' ? 'Account security' : 'Platform overview'}</h1><p className="workspace-description">A thoughtful overview of your connected schools.</p></div></header>
      {invalidView && <p role="alert" className="school-message error">That platform section is not available. Choose a section from your workspace menu.</p>}
      {view === 'account' ? <SchoolAccount /> : <>
        {error && <section className="school-panel"><p className="school-message error" role="alert">{error}</p><button disabled={loading || busy} onClick={() => setReload(value => value + 1)}>Retry platform data</button></section>}
        {loading && <p role="status">Loading saved platform data...</p>}
        {current && <div className="school-stats">{[
          [current.overview.schools, 'Total schools'], [current.overview.activeSchools, 'Active schools'],
          [current.overview.inactiveSchools, 'Suspended schools'], [current.overview.students, 'Students']
        ].map(([count, label]) => <article key={label}><strong>{count}</strong><span>{label}</span></article>)}</div>}
        <section className="school-panel">
          <div className="workspace-section-heading"><div><h2>School directory</h2><p>Search saved schools and manage their access.</p></div><button disabled={loading || busy} onClick={() => setReload(value => value + 1)}>Refresh directory</button></div>
          <form className="school-form workspace-search" onSubmit={event => { event.preventDefault(); setView('overview', { search: draft.trim() }); }}>
            <label>Search schools<input type="search" maxLength={200} placeholder="School name or code" value={draft} onChange={event => setDraft(event.target.value)} /></label>
            <button className="school-primary" disabled={busy}>Search</button>
            {search && <button type="button" disabled={busy} onClick={() => { setDraft(''); setView('overview', { search: null }); }}>Clear search</button>}
          </form>
          {current && <><WorkspaceTable label="School directory"><thead><tr><th>School</th><th>School ID</th><th>Code</th><th>Status</th><th>Action</th></tr></thead><tbody>
            {current.schools.map(school => <tr key={school._id}><td><strong>{school.name}</strong></td><td>{school._id}</td><td>{school.code}</td><td><span className="school-badge">{school.status}</span></td><td>
              <button disabled={loading || busy || Boolean(error)} onClick={() => changeStatus(school, school.status === 'active' ? 'inactive' : 'active')}>{school.status === 'active' ? 'Suspend' : 'Reactivate'}</button>
            </td></tr>)}
          </tbody></WorkspaceTable>{!current.schools.length && !loading && !error && <p className="school-empty">{search ? 'No saved schools match this search.' : 'No schools have registered yet.'}</p>}</>}
        </section>
      </>}
    </section>
  </main>;
}
