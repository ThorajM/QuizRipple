import React, { useEffect, useState } from 'react';
import SchoolCalendar from '../features/calendar/SchoolCalendar';
import ReportCard from '../features/reports/ReportCard';
import WorkspaceTable from '../shared/WorkspaceTable';
import AttendanceWorkspace from '../features/academics/AttendanceWorkspace';
import LearningWorkspace from '../features/academics/LearningWorkspace';
import TimetableWorkspace from '../features/academics/TimetableWorkspace';
import LibraryWorkspace from '../features/school-services/LibraryWorkspace';
import TransportWorkspace from '../features/school-services/TransportWorkspace';
import CertificatesWorkspace from '../features/certificates/CertificatesWorkspace';
import FinanceWorkspace from '../features/finance/FinanceWorkspace';
import ExamsWorkspace from '../features/exams/ExamsWorkspace';
import NoticesWorkspace from '../features/school-services/NoticesWorkspace';
import SchoolAccount from '../features/account/SchoolAccount';
import WorkspaceSidebar, { WorkspaceIcon } from './WorkspaceSidebar';
import useWorkspaceLocation from './useWorkspaceLocation';
import { schoolRequest } from '../shared/schoolApi';

const childViews = [
  ['reports', 'Report card', 'reports'],
  ['progress', 'Assessment progress', 'progress'], ['attendance', 'Attendance', 'calendar'],
  ['learning', 'Homework and materials', 'academics'], ['timetable', 'Timetable', 'calendar'],
  ['library', 'Library borrowing', 'academics'], ['transport', 'Transport', 'transport'],
  ['certificates', 'Certificates', 'learning'], ['fees', 'School fees', 'fees'],
  ['examinations', 'Published examination results', 'learning']
];
const views = ['overview', 'notices', 'calendar', 'account', ...childViews.map(([id]) => id)];
const workspaces = {
  reports: ReportCard, attendance: AttendanceWorkspace, learning: LearningWorkspace, timetable: TimetableWorkspace,
  library: LibraryWorkspace, transport: TransportWorkspace, certificates: CertificatesWorkspace,
  fees: FinanceWorkspace, examinations: ExamsWorkspace
};

export default function ParentPortal({ onLogout }) {
  const { view, setView, params, invalidView } = useWorkspaceLocation(views);
  const [school, setSchool] = useState({});
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [linksError, setLinksError] = useState('');
  const [reload, setReload] = useState(0);
  const [progress, setProgress] = useState(null);
  const [retryProgress, setRetryProgress] = useState(0);
  const selectedChild = links.find(child => child._id === params.get('child'));
  const childId = selectedChild?._id;
  const childView = childViews.some(([id]) => id === view);
  const ChildWorkspace = workspaces[view];

  useEffect(() => {
    let active = true;
    setLoading(true); setLinksError(''); setLinks([]);
    schoolRequest('/api/modules/parent-children').then(data => {
      if (!Array.isArray(data.children)) throw new Error('Unable to read verified child links. Please retry.');
      if (active) { setSchool(data.school || {}); setLinks(data.children); }
    }).catch(error => { if (active) setLinksError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reload]);

  useEffect(() => {
    if (view !== 'progress' || !childId) return;
    let active = true;
    setProgress(null);
    schoolRequest(`/api/modules/parent-children/${childId}/progress`).then(data => {
      if (active) setProgress({ childId, submissions: data.submissions });
    }).catch(error => { if (active) setProgress({ childId, error: error.message }); });
    return () => { active = false; };
  }, [childId, view, retryProgress]);

  const open = (next, child = null) => setView(next, { child: child?._id || null });
  const savedProgress = progress?.childId === childId ? progress : null;
  const title = view === 'overview' ? 'My Children' : view === 'notices' ? 'School notices'
    : view === 'calendar' ? 'School calendar' : view === 'account' ? 'Account security' : childViews.find(([id]) => id === view)?.[1];

  return <main className="school-portal" data-palette={school.palette || 'plum'}>
    <WorkspaceSidebar title={school.monogram ? school.name : "SchoolSphere"} monogram={school.monogram} subtitle="Family workspace" onOverview={() => open('overview')} onLogout={onLogout}>
      <div className="workspace-nav-group"><p>YOUR FAMILY</p>{[
        ['overview', 'My children', 'people'], ['calendar', 'School calendar', 'calendar'], ['notices', 'School notices', 'notices'], ['account', 'Account security', 'account']
      ].map(([id, label, icon]) => <button key={id} className={(id === 'overview' ? childView || view === id : view === id) ? 'active' : ''} aria-current={view === id ? 'page' : undefined} onClick={() => open(id)}><WorkspaceIcon name={icon} /><span>{label}</span></button>)}</div>
    </WorkspaceSidebar>
    <section className="school-content">
      <header className="school-header"><div><p>SCHOOLSPHERE / PARENT WORKSPACE</p><h1>{title}</h1><p className="workspace-description">A closer connection to your child's school day.</p></div></header>
      {invalidView && <p role="alert" className="school-message error">That section is not available. Choose a section from your workspace menu.</p>}
      {view === 'calendar' && !loading && <SchoolCalendar role="parent" school={school}/>}
      {view === 'account' && <SchoolAccount />}
      {view === 'notices' && <NoticesWorkspace role="parent" />}
      {(view === 'overview' || childView) && <>
        {loading && <p role="status" className="school-panel">Loading verified child links...</p>}
        {linksError && <section className="school-panel"><p role="alert" className="school-message error">{linksError}</p><button onClick={() => setReload(value => value + 1)}>Retry linked children</button></section>}
        {!loading && !linksError && view === 'overview' && <>
          <section className="workspace-welcome"><div><p className="ss-kicker">Family workspace</p><h2>My children</h2><p>Choose a child to explore their saved schoolwork, schedules and progress.</p></div><WorkspaceIcon name="people" /></section>
          {links.length ? <div className="assignment-grid parent-children">{links.map(child => <article className="assignment-card" key={child._id}>
            <div className="workspace-child-title"><span className="workspace-avatar" aria-hidden="true">{child.name?.slice(0, 1)}</span><div><h2>{child.name}</h2><p>{child.className || 'Class not assigned'}</p></div></div>
            <p className="workspace-child-email">{child.email}</p>
            <div className="workspace-child-actions">{childViews.map(([id, label, icon]) => <button key={id} onClick={() => open(id, child)}><WorkspaceIcon name={icon} /><span>{label}</span><b aria-hidden="true">→</b></button>)}</div>
          </article>)}</div> : <section className="school-panel"><h2>Bring your family into view</h2><p className="school-empty">No verified children are linked to this account. Ask your school administrator to verify and link your student account.</p></section>}
        </>}
        {!loading && !linksError && childView && !selectedChild && <section className="school-panel"><p role="alert" className="school-message error">This child is not linked to your account, or no child was selected.</p><button onClick={() => open('overview')}>Choose a verified child</button></section>}
        {!loading && !linksError && childView && selectedChild && <>
          <section className="school-panel workspace-child-context">
            <button onClick={() => open('overview')}>← All children</button>
            <label>Viewing child<select value={childId} onChange={event => open(view, links.find(child => child._id === event.target.value))}>{links.map(child => <option key={child._id} value={child._id}>{child.name}</option>)}</select></label>
            <label>School information<select value={view} onChange={event => open(event.target.value, selectedChild)}>{childViews.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
          </section>
          {ChildWorkspace && <ChildWorkspace school={school} key={childId} role="parent" students={[selectedChild]} initialStudentId={childId} />}
          {view === 'progress' && <section className="school-panel"><h2>{selectedChild.name}: assessment progress</h2>
            {!savedProgress ? <p role="status">Loading saved results...</p> : savedProgress.error ? <><p role="alert" className="school-message error">{savedProgress.error}</p><button onClick={() => setRetryProgress(value => value + 1)}>Retry saved results</button></> : savedProgress.submissions.length
              ? <WorkspaceTable label="Assessment progress"><thead><tr><th>Test</th><th>Subject</th><th>Score</th><th>Status</th><th>Date</th></tr></thead><tbody>{savedProgress.submissions.map(item =>
                <tr key={item._id}><td>{item.quizId?.title || 'Assessment'}</td><td>{item.quizId?.subject}</td><td>{item.percentage}%</td><td>{item.passed ? 'Passed' : 'Needs review'}</td><td>{new Date(item.submittedAt).toLocaleString()}</td></tr>)}</tbody></WorkspaceTable>
              : <p className="school-empty">No submitted assessments yet.</p>}
          </section>}
        </>}
      </>}
    </section>
  </main>;
}
