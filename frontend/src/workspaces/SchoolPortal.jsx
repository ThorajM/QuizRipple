import React, { useCallback, useEffect, useState } from 'react';
import SchoolCalendar from '../features/calendar/SchoolCalendar';
import ReportCard from '../features/reports/ReportCard';
import SchoolIdentity from '../features/account/SchoolIdentity';
import StaffRoles from '../features/account/StaffRoles';
import WorkspaceTools from './WorkspaceTools';
import SchoolDashboard from './SchoolDashboard';
import WorkspaceTable from '../shared/WorkspaceTable';
import { useNavigate } from 'react-router-dom';
import AcademicsWorkspace from '../features/academics/AcademicsWorkspace';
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
import AssessmentAttempt from '../features/assessments/AssessmentAttempt';
import AssessmentQuestions, { assessmentQuestionIds } from '../features/assessments/AssessmentQuestions';
import { validateQuestions } from '../features/questions/questionFiles';
import { AppearanceButton, SchoolMark } from '../shared/SiteFrame';
import useWorkspaceLocation from './useWorkspaceLocation';
import WorkspaceSidebar, { WorkspaceIcon } from './WorkspaceSidebar';
import { API } from '../shared/schoolApi';

const newAssessment = () => ({ title: '', subject: '', description: '', timeLimit: 1800, passingScore: 70, questions: [] });

const headers = (json = true) => {
  const token = localStorage.getItem('authToken');
  return { Authorization: `Bearer ${token}`, ...(json ? { 'Content-Type': 'application/json' } : {}) };
};
const dateTimeInput = () => {
  const date = new Date(Date.now() + 86400000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const delegated = (user, permission) => user?.role === 'teacher' && user.staffAccess?.permissions?.includes(permission);
const navigationFor = user => {
  const admin = user?.role === 'admin';
  const student = user?.role === 'student';
  return [
    { section: 'WORKSPACE', items: [
      ['overview', 'Overview', 'overview'],
      ...(admin ? [['people', 'People', 'people'], ['roles', 'Roles & access', 'roles']] : []),
      ['calendar', 'School calendar', 'calendar'], ['announcements', 'School notices', 'notices']
    ] },
    { section: 'ACADEMICS', items: [
      ...(admin || delegated(user, 'academics') ? [['academics', 'Academic setup', 'academics']] : []),
      ['attendance', 'Attendance', 'attendance'], ['timetable', 'Timetable', 'calendar'],
      ['learning', 'Homework and materials', 'academics'],
      ...(!student ? [['quizzes', 'Assessments', 'learning']] : []),
      ['assignments', student ? 'My Tests' : 'Assignments', 'assignments'],
      ['examinations', 'Examinations', 'exams'],
      ...(admin || student || ['attendance','results','examinations'].every(key => delegated(user,key))
        ? [['reports','Report cards','reports']] : []),
      student ? ['progress', 'Progress', 'progress'] : ['submissions', 'Results', 'progress']
    ] },
    { section: 'SERVICES', items: [
      ['library', 'Library', 'library'],
      ...(admin || student ? [['transport', 'Transport', 'transport'], ['certificates', 'Certificates', 'certificates'], ['fees', 'School fees', 'fees']] : [])
    ] },
    { section: 'SETTINGS', items: [
      ...(admin ? [['settings', 'School profile', 'settings']] : []),
      ['account', 'Account security', 'account']
    ] }
  ];
};
const viewDescriptions = {
  calendar: 'School events and holidays, plus assessment deadlines for your account. Export a month to your calendar app.',
  reports: 'Choose a reporting period to review attendance, published examinations and assessments.',
  roles: 'Only school administrators can assign roles, manage accounts and assign teachers to classes.',
  people: 'Manage school membership and verified family access.',
  academics: 'Build the foundation for a well-organized school year.',
  attendance: 'Every student, every school day. Saved to your school account.',
  timetable: 'A clear view of the week ahead.',
  announcements: 'Keep your school community informed and connected.',
  learning: 'Schoolwork, reading materials and feedback that move learning forward.',
  quizzes: 'Create teacher-led assessments for your school.',
  assignments: 'Find assigned tests and return to your saved work.',
  examinations: 'Exam schedules, student submissions and published grades.',
  submissions: 'Review saved student submissions.',
  progress: 'A clearer picture of learning over time.',
  library: 'Books, borrowing and the next great discovery.',
  transport: 'School transport, organized around your students.',
  certificates: 'School milestones, saved and verifiable.',
  fees: 'Clear fee records for your school and families.',
  settings: 'The details that make this workspace your school.',
  account: 'Keep your account and sign-in secure.'
};

export default function SchoolPortal({ onError, onSuccess, onLogout }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState('create');
  const [message, setMessage] = useState('');
  const [school, setSchool] = useState(null);
  const [user, setUser] = useState(null);
  const navigation = navigationFor(user);
  const [roleCatalog, setRoleCatalog] = useState(null);
  const [personQuery, setPersonQuery] = useState('');
  const { view, setView, params, invalidView } = useWorkspaceLocation([
    ...navigation.flatMap(group => group.items.map(([id]) => id)), 'progress'
  ]);
  // Older staff bookmarks for Progress now open the combined Results page.
  const tab = view === 'progress' && user?.role !== 'student' ? 'submissions' : view;
  const setTab = (next, changes = {}) => {
    setMessage('');
    setPersonQuery('');
    setView(next, { category: null, panel: null, teacher: null, date: null, ...changes });
  };
  useEffect(() => {
    if (document.documentElement.scrollTop) window.scrollTo({ top:0, behavior:'instant' });
  }, [tab]);
  const [overview, setOverview] = useState(null);
  const refreshOverview = async () => {
    const token = localStorage.getItem('authToken');
    try {
      const data = await request('/api/school/overview', { headers: headers() });
      if (localStorage.getItem('authToken') === token) setOverview(data);
    } catch { setMessage('Unable to refresh the dashboard. Reload to see recent changes.'); }
  };
  const [people, setPeople] = useState([]);
  const [schoolClasses, setSchoolClasses] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const progress = submissions;
  const activeAssignment = user?.role === 'student' && tab === 'assignments'
    ? assignments.find(assignment => assignment._id === params.get('attempt') && !assignment.submitted) : null;
  const [editingPerson, setEditingPerson] = useState(null);
  const [parentLink, setParentLink] = useState({ parentId: '', studentId: '', relationship: 'Guardian' });
  const [schoolForm, setSchoolForm] = useState({ name: '', address: '', board: '', schoolEmail: '', phone: '', principalName: '', website: '', timeZone: 'UTC' });

  const [createForm, setCreateForm] = useState({ schoolName: '', address: '', board: '', adminName: '', email: '', password: '', mobile: '' });
  const [joinForm, setJoinForm] = useState({ name: '', email: '', password: '', mobile: '', className: '', joinCode: '' });
  const [personForm, setPersonForm] = useState({ name: '', email: '', password: '', role: 'student', className: '' });
  const [quizForm, setQuizForm] = useState(newAssessment);
  const [quizError, setQuizError] = useState('');
  const [assignmentForm, setAssignmentForm] = useState({ quizId: '', title: '', targetType: 'all', targetClassId: '', dueAt: dateTimeInput() });

  const request = async (url, options = {}) => {
    const response = await fetch(`${API}${url}`, options);
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.message || 'Request failed');
      error.details = data;
      error.status = response.status;
      throw error;
    }
    return data;
  };

  const loadSchool = useCallback(async () => {
    setLoading(true);
    setMessage('');
    const sessionToken = localStorage.getItem('authToken');
    if (!sessionToken) {
      setSchool(null);
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await request('/api/school/me', { headers: headers() });
      if (localStorage.getItem('authToken') !== sessionToken) return;
      localStorage.setItem('user', JSON.stringify(me.user));
      if (me.user.role === 'parent') { navigate('/parent', { replace: true }); return; }
      if (me.user.role === 'superadmin') { navigate('/platform', { replace: true }); return; }
      setUser(me.user);
      setSchool(me.school);
      if (me.school) setSchoolForm(Object.fromEntries(
        ['name', 'address', 'board', 'schoolEmail', 'phone', 'principalName', 'website', 'timeZone', 'palette', 'monogram'].map(key => [key, me.school[key] || (key === 'timeZone' ? 'UTC' : key === 'palette' ? 'plum' : '')])
      ));
      if (me.school) {
        const staff = ['teacher', 'admin'].includes(me.user.role);
        const get = path => request('/api/' + path, { headers: headers() });
        const [ov, academics, qs, ass, ps, results] = await Promise.all([
          get('school/overview'), staff && get('academics'), staff && get('school/quizzes'),
          get('school/assignments'), me.user.role === 'admin' && get('school/people'),
          get(staff ? 'school/submissions' : 'school/progress')
        ]);
        if (localStorage.getItem('authToken') !== sessionToken) return;
        setOverview(ov);
        if (staff) {
          setSchoolClasses(academics.classes.map(grade => ({
            ...grade, yearName: academics.years.find(year => year._id === grade.academicYearId)?.name
          })));
          if (me.user.role === 'teacher') setAssignmentForm(previous => ({ ...previous, targetType: 'class' }));
          setQuizzes(qs.quizzes);
        }
        setAssignments(ass.assignments);
        setPeople(ps?.users || []);
        setRoleCatalog(ps?.roleCatalog);
        setSubmissions(results.submissions);
      }
    } catch (error) {
      if (error.status === 401 && localStorage.getItem('authToken') === sessionToken) {
        localStorage.removeItem('authToken');
        localStorage.removeItem('user');
        navigate('/signin', { replace: true });
      }
      setSchool(null);
      setUser(null);
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => { loadSchool(); }, [loadSchool]);

  const createSchool = async event => {
    event.preventDefault();
    setBusy(true);
    try {
      const data = await request('/api/school/create', { method: 'POST', headers: headers(), body: JSON.stringify(createForm) });
      if (data.verificationRequired) {
        onSuccess?.('School registration saved. Verify your administrator email, then sign in.');
        navigate('/verify-email');
        return;
      }
      localStorage.setItem('authToken', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      onSuccess?.('School created successfully');
      await loadSchool();
    } catch (error) {
      if (error.details?.accountCreated && error.details.verificationRequired) navigate('/verify-email');
      setMessage(error.message); onError?.(error.message);
    } finally { setBusy(false); }
  };

  const joinSchool = async event => {
    event.preventDefault();
    setBusy(true);
    try {
      const data = await request('/api/school/join', { method: 'POST', headers: headers(), body: JSON.stringify(joinForm) });
      if (data.approvalRequired) {
        setMessage(`Registration received. Your school administrator must verify your role and class and activate your account before you can sign in.${data.verificationRequired ? ' Verify your email address as well.' : ''}`);
        onSuccess?.('School registration received; administrator approval is required');
        setJoinForm({ name: '', email: '', password: '', mobile: '', className: '', joinCode: '' });
        if (data.verificationRequired) navigate('/verify-email');
        return;
      }
      localStorage.setItem('authToken', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      onSuccess?.('School joined successfully');
      await loadSchool();
    } catch (error) {
      if (error.details?.accountCreated && error.details.verificationRequired) navigate('/verify-email');
      setMessage(error.message); onError?.(error.message);
    } finally { setBusy(false); }
  };

  const addPerson = async event => {
    event.preventDefault();
    setBusy(true);
    try {
      const body = editingPerson
        ? { name: personForm.name, ...(personForm.role === 'student' ? { className: personForm.className } : {}), ...(personForm.password ? { password: personForm.password } : {}) }
        : personForm;
      const saved = await request(`/api/school/people${editingPerson ? `/${editingPerson}` : ''}`, {
        method: editingPerson ? 'PATCH' : 'POST', headers: headers(), body: JSON.stringify(body)
      });
      setPersonForm({ name: '', email: '', password: '', role: 'student', className: '' });
      setEditingPerson(null);
      await loadSchool();
      setTab('people');
      onSuccess?.(editingPerson ? 'Account updated' : saved.user.emailVerificationRequired
        ? 'Account created. The recipient must verify their email before signing in.' : 'Account created');
    } catch (error) {
      if (error.details?.accountCreated) {
        setPersonForm({ name: '', email: '', password: '', role: 'student', className: '' });
        setEditingPerson(null);
        await loadSchool();
      }
      setMessage(error.message);
    } finally { setBusy(false); }
  };

  const togglePerson = async person => {
    const isActive = person.isActive === false;
    if (!window.confirm(`${isActive ? 'Activate' : 'Deactivate'} ${person.name}'s school account?${person.staffAccess?.permissions.length ? ' This account retains its '+person.staffAccess.title+' permissions when activated.' : ''}`)) return;
    setBusy(true);
    try {
      await request(`/api/school/people/${person._id}`, {
        method: 'PATCH', headers: headers(), body: JSON.stringify({ isActive })
      });
      await loadSchool();
      onSuccess?.('Account status updated');
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  };

  const saveParentLink = async event => {
    event.preventDefault();
    setBusy(true);
    try {
      await request('/api/modules/parent-links', { method: 'POST', headers: headers(), body: JSON.stringify(parentLink) });
      setParentLink({ parentId: '', studentId: '', relationship: 'Guardian' });
      onSuccess?.('Verified parent-child link saved');
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  };

  const saveProfile = async event => {
    event.preventDefault();
    setBusy(true);
    try {
      await request('/api/school/profile', { method: 'PATCH', headers: headers(), body: JSON.stringify(schoolForm) });
      await loadSchool();
      onSuccess?.('School profile updated');
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  };

  const importAssessment = ({ questions, metadata }) => {
    setQuizError('');
    setQuizForm(previous => ({ ...previous, ...metadata, questions: assessmentQuestionIds(questions) }));
  };

  const createQuiz = async event => {
    event.preventDefault();
    setBusy(true); setQuizError('');
    try {
      const questions = quizForm.questions.map(question => ({ ...question, points: Number(question.points ?? 1) }));
      validateQuestions(questions, 'assessment');
      await request('/api/school/quizzes', { method: 'POST', headers: headers(), body: JSON.stringify({ ...quizForm, questions }) });
      setQuizForm(newAssessment());
      await loadSchool();
      onSuccess?.('Assessment draft saved. Publish it from the assessment library when it is ready.');
    } catch (error) { setQuizError(error.message); } finally { setBusy(false); }
  };

  const publishQuiz = async quizId => {
    try {
      await request(`/api/school/quizzes/${quizId}/publish`, { method: 'PUT', headers: headers() });
      await loadSchool();
      onSuccess?.('Quiz published');
    } catch (error) { setMessage(error.message); }
  };

  const createAssignment = async event => {
    event.preventDefault();
    setBusy(true);
    try {
      await request('/api/school/assignments', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ ...assignmentForm, dueAt: new Date(assignmentForm.dueAt).toISOString() })
      });
      setAssignmentForm({ quizId: '', title: '', targetType: user.role === 'teacher' ? 'class' : 'all', targetClassId: '', dueAt: dateTimeInput() });
      await loadSchool();
      onSuccess?.('Assignment sent');
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  };

  if (loading) return <div className="school-loading">Loading school workspace...</div>;

  if (!school && localStorage.getItem('authToken')) {
    return <main className="school-onboarding"><section className="school-card">
      <h1>School workspace unavailable</h1><p role="alert">{message || 'This account does not have a school workspace.'}</p>
      <button onClick={loadSchool}>Retry</button><button onClick={onLogout}>Sign out</button>
    </section></main>;
  }

  if (!school) {
    return (
      <main className="school-onboarding ss-enrollment">
        <header className="ss-enrollment-header"><button className="ss-logo" onClick={() => navigate('/')} aria-label="SchoolSphere home"><span><SchoolMark /></span>SchoolSphere</button><button className="school-back" onClick={() => navigate('/signin')}>Sign in <span aria-hidden="true">↗</span></button><AppearanceButton/></header>
        <section className="school-hero"><p className="ss-kicker">School registration</p><h1>Set up your <em>workspace</em></h1><p>Register your school or join with a private code from your administrator.</p></section>
        <section className="school-card">
          <div className="school-mode-tabs">
            <button className={mode === 'create' ? 'active' : ''} onClick={() => setMode('create')}>Create a school</button>
            <button className={mode === 'join' ? 'active' : ''} onClick={() => setMode('join')}>Join a school</button>
          </div>
          {message && <div className="school-message error" role="alert">{message}</div>}
          {mode === 'create' ? (
            <form className="school-form" onSubmit={createSchool}>
              <h2>School administrator</h2>
              <p className="ss-enrollment-hint">Start with the essentials. You can organize classes and invite your people once your school is set up.</p>
              {[
                ['schoolName', 'School name', 'text', true], ['address', 'Address', 'text', false],
                ['board', 'Board or curriculum', 'text', false], ['adminName', 'Admin full name', 'text', true],
                ['email', 'Admin email', 'email', true], ['password', 'Password', 'password', true], ['mobile', 'Mobile', 'tel', false]
              ].map(([key, label, type, required]) => <label key={key} htmlFor={`create-${key}`}><span>{label}{!required && <small> (optional)</small>}</span>
                <input id={`create-${key}`} name={key} type={type} required={required} minLength={type === 'password' ? 6 : undefined} autoComplete={key === 'password' ? 'new-password' : key === 'email' ? 'email' : undefined} placeholder={label} value={createForm[key]} onChange={e => setCreateForm({ ...createForm, [key]: e.target.value })} />
              </label>)}
              <button disabled={busy} className="school-primary">{busy ? 'Creating...' : 'Create school workspace'}</button>
            </form>
          ) : (
            <form className="school-form" onSubmit={joinSchool}>
              <h2>Join with a school code</h2>
              <p className="ss-enrollment-hint">Use the private code from your school. Your administrator reviews membership before you can sign in. Parents should request an account from their school.</p>
              {[
                ['joinCode', 'Teacher or student join code', 'text', true], ['name', 'Full name', 'text', true],
                ['email', 'Email', 'email', true], ['password', 'Password', 'password', true],
                ['className', 'Class / grade (students only)', 'text', false], ['mobile', 'Mobile', 'tel', false]
              ].map(([key, label, type, required]) => <label key={key} htmlFor={`join-${key}`}><span>{label}{!required && <small> (optional)</small>}</span>
                <input id={`join-${key}`} name={key} type={type} required={required} minLength={type === 'password' ? 6 : undefined} autoComplete={key === 'password' ? 'new-password' : key === 'email' ? 'email' : undefined} placeholder={label} value={joinForm[key]} onChange={e => setJoinForm({ ...joinForm, [key]: e.target.value })} />
              </label>)}
              <button disabled={busy} className="school-primary">{busy ? 'Joining...' : 'Join school'}</button>
            </form>
          )}
        </section>
      </main>
    );
  }

  const role = user?.role;
  const canManage = role === 'admin' || role === 'teacher';
  const panel = ['member','family','codes'].includes(params.get('panel')) ? params.get('panel') : 'directory';
  const category = params.get('category') || '';
  const filteredPeople = people.filter(person =>
    (!category || (category === 'inactive' ? person.isActive === false : person.role === category)) &&
    [person.name, person.email, person.className, person.staffAccess?.title].some(value =>
      value?.toLowerCase().includes(personQuery.trim().toLowerCase())));
  const openPanel = (next, person) => {
    setEditingPerson(person?._id || null);
    setPersonForm({ name: person?.name || '', email: person?.email || '', role: person?.role || 'student', className: person?.className || '', password: '' });
    setTab('people', { panel:next });
  };

  return (
    <main className="school-portal" data-palette={school.palette || 'plum'}>
      <WorkspaceSidebar title={school.monogram ? school.name : "SchoolSphere"} monogram={school.monogram} subtitle={school.monogram ? "School workspace" : school.name} onOverview={() => setTab('overview')} onLogout={onLogout}>
        {navigation.map(group => <div className="workspace-nav-group" key={group.section}><p>{group.section}</p>
          {group.items.map(([id, label, icon]) => <button key={id} className={tab === id ? 'active' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><WorkspaceIcon name={icon} /><span>{label}</span></button>)}
        </div>)}
      </WorkspaceSidebar>
      <section className="school-content">
        <WorkspaceTools user={user} navigation={navigation} setTab={setTab} tab={tab}/>
        {tab !== 'overview' && <p className="section-note">{tab === 'submissions' && (role === 'admin' || delegated(user, 'results')) ? 'Assessment submissions across the school.' : viewDescriptions[tab]}</p>}
        {invalidView && <p className="school-message error" role="alert">That section is not available for your role. Choose a section from your workspace menu.</p>}
        {message && <div className="school-message error" role="alert">{message}</div>}
        {tab === 'calendar' && <SchoolCalendar role={role} school={school} assignments={assignments} onAssignments={() => setTab('assignments')} initialDate={params.get('date')} onChange={refreshOverview}/>}
        {tab === 'reports' && <ReportCard role={role} school={school}/>}
        {tab === 'academics' && (role === 'admin' || delegated(user, 'academics')) && <AcademicsWorkspace delegated={role !== 'admin'} onClassesChange={role === 'admin' ? setSchoolClasses : undefined} />}
        {tab === 'attendance' && <AttendanceWorkspace schoolWide={delegated(user, 'attendance')} role={role} />}
        {tab === 'learning' && <LearningWorkspace role={role} />}
        {tab === 'timetable' && <TimetableWorkspace schoolWide={delegated(user, 'timetable')} role={role} />}
        {tab === 'library' && <LibraryWorkspace schoolWide={delegated(user, 'library')} role={role} />}
        {tab === 'transport' && ['admin', 'student'].includes(role) && <TransportWorkspace role={role} />}
        {tab === 'certificates' && ['admin', 'student'].includes(role) && <CertificatesWorkspace role={role} />}
        {tab === 'fees' && ['admin', 'student'].includes(role) && <FinanceWorkspace role={role} students={people.filter(person => person.role === 'student')} />}
        {tab === 'examinations' && <ExamsWorkspace schoolWide={delegated(user, 'examinations')} role={role} />}
        {tab === 'account' && <SchoolAccount />}

        {tab === 'overview' && overview && <SchoolDashboard {...{ user, school, people, schoolClasses, overview, progress, assignments, setTab }}/>}
        {tab === 'roles' && role === 'admin' && <StaffRoles initialTeacher={params.get('teacher')} people={people} catalog={roleCatalog} onPeople={() => setTab('people')}
          onSaved={(id, staffAccess) => setPeople(previous => previous.map(person => person._id === id ? { ...person, staffAccess } : person))}/>}

        {tab === 'people' && role === 'admin' && (
          <>
            <div className="school-module-tabs" role="group" aria-label="People views">
              {[['directory','Directory'],['member',editingPerson ? 'Edit member' : 'Add member'],['family','Family access'],['codes','Join codes']].map(([id,label]) =>
                <button key={id} aria-pressed={panel === id} disabled={busy} onClick={() => { if (id !== panel) openPanel(id); }}>{label}</button>)}
            </div>
            {panel === 'codes' && <section className="school-panel"><h2>Private join codes</h2>
              <p>Share each code only with the intended group. Check the member’s identity and class in the directory before activating their account.</p>
              <div className="school-code-card"><div><span>Teacher join code</span><strong>{school.teacherJoinCode}</strong></div><div><span>Student join code</span><strong>{school.studentJoinCode}</strong></div></div>
            </section>}
            {panel === 'member' &&
            <form className="school-panel school-form compact" onSubmit={addPerson}>
              <h2>{editingPerson ? 'Edit school member' : 'Add school member'}</h2>
              <label>Full name<input required autoComplete="name" placeholder="Full name" value={personForm.name} onChange={e => setPersonForm({ ...personForm, name: e.target.value })} /></label>
              <label>Email<input required disabled={Boolean(editingPerson)} autoComplete="email" type="email" placeholder="Email" value={personForm.email} onChange={e => setPersonForm({ ...personForm, email: e.target.value })} /></label>
              <label>{editingPerson ? 'New password (optional)' : 'Temporary password'}<input required={!editingPerson} autoComplete="new-password" type="password" minLength="6" placeholder={editingPerson ? 'Leave blank to keep current password' : 'At least 6 characters'} value={personForm.password} onChange={e => setPersonForm({ ...personForm, password: e.target.value })} /></label>
              <label>Member role<select disabled={Boolean(editingPerson)} value={personForm.role} onChange={e => setPersonForm({ ...personForm, role: e.target.value })}><option value="student">Student</option><option value="teacher">Teacher</option><option value="parent">Parent</option></select></label>
              {personForm.role === 'student' && <label>Class / grade<input required placeholder="Class / grade" value={personForm.className} onChange={e => setPersonForm({ ...personForm, className: e.target.value })} /></label>}
              <button className="school-primary" disabled={busy}>{editingPerson ? 'Save account' : 'Create account'}</button>
              <button type="button" onClick={() => openPanel('directory')}>Cancel</button>
            </form>}
            {panel === 'directory' && <section className="school-panel member-directory">
              <div className="directory-toolbar"><h2>School members</h2>
                <input aria-label="Search members" type="search" placeholder="Search name, email or class" value={personQuery} onChange={event => setPersonQuery(event.target.value)}/>
                <select aria-label="Filter members" value={category} onChange={event => setView('people',{ category:event.target.value })}>
                  <option value="">All members</option><option value="teacher">Teachers</option><option value="student">Students</option><option value="parent">Parents</option><option value="inactive">Inactive accounts</option>
                </select>
              </div>
              <p>Review membership and class details before activating an account. Email verification is separate.</p>
              <WorkspaceTable label="School members"><thead><tr><th>Member</th><th>Role</th><th>Class</th><th>Status</th><th>Email verification</th><th>Actions</th></tr></thead>
                <tbody>{filteredPeople.map(person => <tr key={person._id}>
                  <td><strong>{person.name}</strong><br/>{person.email}</td><td data-label="Role">{person.staffAccess?.title || person.role}</td><td data-label="Class">{person.className || '—'}</td>
                  <td data-label="Status">{person.isActive === false ? 'Inactive' : <span className="school-badge">Active</span>}</td>
                  <td data-label="Email verification">{person.emailVerifiedAt ? 'Confirmed' : person.emailVerificationRequired ? 'Required before sign-in' : 'Not recorded'}</td>
                  <td>{person.role !== 'admin' && <><button disabled={busy} onClick={() => openPanel('member',person)}>Edit</button>
                    {person.role === 'teacher' && <button onClick={() => setTab('roles', { teacher:person._id })}>Manage access</button>}
                    <button disabled={busy} onClick={() => togglePerson(person)}>{person.isActive === false ? 'Activate' : 'Deactivate'}</button></>}</td>
                </tr>)}</tbody></WorkspaceTable>
              {!filteredPeople.length && <p>No members match these filters.</p>}
            </section>}
            {panel === 'family' &&
            <form className="school-panel school-form" onSubmit={saveParentLink}>
              <h2>Verify parent-child access</h2><p>Only link a parent after your school has verified their relationship to the student.</p>
              <label>Parent<select required value={parentLink.parentId} onChange={e => setParentLink({ ...parentLink, parentId: e.target.value })}><option value="">Select parent</option>{people.filter(person => person.role === 'parent').map(person => <option key={person._id} value={person._id}>{person.name} ({person.email})</option>)}</select></label>
              <label>Student<select required value={parentLink.studentId} onChange={e => setParentLink({ ...parentLink, studentId: e.target.value })}><option value="">Select student</option>{people.filter(person => person.role === 'student').map(person => <option key={person._id} value={person._id}>{person.name} ({person.className})</option>)}</select></label>
              <label>Relationship<input required value={parentLink.relationship} onChange={e => setParentLink({ ...parentLink, relationship: e.target.value })} /></label>
              <button className="school-primary" disabled={busy}>Save verified link</button>
            </form>}
          </>
        )}

        {tab === 'settings' && role === 'admin' && <form className="school-panel school-form school-settings" onSubmit={saveProfile}>
          <h2>School profile</h2>
          <SchoolIdentity form={schoolForm} setForm={setSchoolForm}/>
          {Object.entries({ name: 'School name', address: 'Address', board: 'Board / curriculum', schoolEmail: 'School email', phone: 'Phone', principalName: 'Principal name', website: 'Website', timeZone: 'School time zone (for example Asia/Kolkata)' }).map(([key, label]) =>
            <label key={key}>{label}<input required={key === 'name' || key === 'timeZone'} type={key === 'schoolEmail' ? 'email' : 'text'} value={schoolForm[key]} onChange={e => setSchoolForm({ ...schoolForm, [key]: e.target.value })} /></label>)}
          <button className="school-primary" disabled={busy}>Save school profile</button>
        </form>}

        {tab === 'quizzes' && canManage && (
          <div className="school-grid two-thirds">
            <form className="school-panel school-form" onSubmit={createQuiz}>
              <h2>Create assessment draft</h2>
              <label>Assessment title<input required placeholder="Quiz title" value={quizForm.title} onChange={e => setQuizForm({ ...quizForm, title: e.target.value })} /></label>
              <label>Subject<input placeholder="Subject" value={quizForm.subject} onChange={e => setQuizForm({ ...quizForm, subject: e.target.value })} /></label>
              <label>Description<input placeholder="Description" value={quizForm.description} onChange={e => setQuizForm({ ...quizForm, description: e.target.value })} /></label>
              <div className="school-form-row"><label>Time limit (seconds)<input type="number" min="60" max="14400" value={quizForm.timeLimit} onChange={e => setQuizForm({ ...quizForm, timeLimit: Number(e.target.value) })} /></label><label>Pass percentage<input type="number" min="0" max="100" value={quizForm.passingScore} onChange={e => setQuizForm({ ...quizForm, passingScore: Number(e.target.value) })} /></label></div>
              <AssessmentQuestions questions={quizForm.questions} busy={busy} onImport={importAssessment}
                onChange={questions => { setQuizError(''); setQuizForm(previous => ({ ...previous, questions })); }} />
              {quizError && <p role="alert" className="school-message error">{quizError}</p>}
              <button className="school-primary" disabled={busy || !quizForm.questions.length}>{busy ? 'Saving…' : 'Save assessment draft'}</button>
            </form>
            <section className="school-panel"><h2>Assessment library</h2>{quizzes.map(quiz => <article className="school-list-item quiz-item" key={quiz._id}><div><strong>{quiz.title}</strong><p>{quiz.subject} • {quiz.questions?.length || 0} questions</p></div>{quiz.status === 'draft' ? <button onClick={() => publishQuiz(quiz._id)}>Publish</button> : <span className="school-badge">Published</span>}</article>)}{!quizzes.length && <p className="school-empty">No assessments created.</p>}</section>
          </div>
        )}

        {tab === 'assignments' && (
          <>
            {canManage && <form className="school-panel school-form compact" onSubmit={createAssignment}>
              <h2>Assign test</h2>
              <label>Assignment title<input required placeholder="Assignment title" value={assignmentForm.title} onChange={e => setAssignmentForm({ ...assignmentForm, title: e.target.value })} /></label>
              <label>Published assessment<select required value={assignmentForm.quizId} onChange={e => setAssignmentForm({ ...assignmentForm, quizId: e.target.value })}><option value="">Select published quiz</option>{quizzes.filter(quiz => quiz.status === 'published').map(quiz => <option value={quiz._id} key={quiz._id}>{quiz.title}</option>)}</select></label>
              <label>Audience<select value={assignmentForm.targetType} onChange={e => setAssignmentForm({ ...assignmentForm, targetType: e.target.value })}>{role === 'admin' && <option value="all">Whole school / all classes</option>}<option value="class">Specific class</option></select></label>
              {assignmentForm.targetType === 'class' && <label>Assigned class<select required value={assignmentForm.targetClassId} onChange={e => setAssignmentForm({ ...assignmentForm, targetClassId: e.target.value })}><option value="">Select class</option>{schoolClasses.map(grade => <option key={grade._id} value={grade._id}>{grade.name}{grade.yearName ? ` (${grade.yearName})` : ''}</option>)}</select></label>}
              {role === 'teacher' && !schoolClasses.length && <p>Your administrator must assign you to a class in Academic setup before you can assign a test.</p>}
              <label>Submission deadline (your local time)<input required type="datetime-local" value={assignmentForm.dueAt} onChange={e => setAssignmentForm({ ...assignmentForm, dueAt: e.target.value })} /></label>
              <button className="school-primary" disabled={busy}>Assign test</button>
            </form>}
            <section className="school-panel"><h2>{role === 'student' ? 'Tests assigned to you' : 'Assigned tests'}</h2><div className="assignment-grid">{assignments.map(assignment => <article className="assignment-card" key={assignment._id}><span>{assignment.targetType === 'class' ? assignment.targetClass : 'All students'}</span><h3>{assignment.title}</h3><p>{assignment.quizId?.title || 'Test'} • Due {new Date(assignment.dueAt).toLocaleString()}</p>{role === 'student' && (assignment.submitted ? <button disabled className="submitted">Submitted</button> : <button disabled={busy || (!assignment.started && Date.parse(assignment.dueAt) <= Date.now()) || assignment.quizId?.status !== 'published'} onClick={() => { setMessage(''); setTab('assignments', { attempt: assignment._id }); }}>{assignment.started && Math.min(Date.parse(assignment.dueAt), Date.parse(assignment.attemptExpiresAt)) <= Date.now() ? 'Review saved answers' : Date.parse(assignment.dueAt) <= Date.now() ? 'Deadline passed' : 'Start / resume test'}</button>)}</article>)}</div>{!assignments.length && <p className="school-empty">No assignments.</p>}</section>
          </>
        )}

        {tab === 'submissions' && canManage && <section className="school-panel"><h2>Student submissions</h2><WorkspaceTable label="Student submissions"><thead><tr><th>Student</th><th>Class</th><th>Quiz</th><th>Score</th><th>Status</th><th>Submitted</th></tr></thead><tbody>{submissions.map(item => <tr key={item._id}><td>{item.studentId?.name}</td><td>{item.studentId?.className || '—'}</td><td>{item.quizId?.title}</td><td>{item.percentage}%</td><td>{item.passed ? 'Passed' : 'Review'}</td><td>{new Date(item.submittedAt).toLocaleString()}</td></tr>)}</tbody></WorkspaceTable>{!submissions.length && <p className="school-empty">No submissions.</p>}</section>}

        {tab === 'progress' && <section className="school-panel"><h2>{role === 'student' ? 'My progress' : 'School progress'}</h2><WorkspaceTable label="Assessment progress"><thead><tr>{role !== 'student' && <th>Student</th>}<th>Quiz</th><th>Score</th><th>Status</th><th>Date</th></tr></thead><tbody>{progress.map(item => <tr key={item._id}>{role !== 'student' && <td>{item.studentId?.name}</td>}<td>{item.quizId?.title}</td><td>{item.percentage}%</td><td>{item.passed ? 'Passed' : 'Needs review'}</td><td>{new Date(item.submittedAt).toLocaleDateString()}</td></tr>)}</tbody></WorkspaceTable>{!progress.length && <p className="school-empty">Progress will appear after tests are submitted.</p>}</section>}

        {tab === 'announcements' && <NoticesWorkspace onChange={refreshOverview} openManager={params.get('panel') === 'manage'} schoolWide={delegated(user, 'notices')} role={user.role} />}
      </section>

      {activeAssignment && <AssessmentAttempt key={activeAssignment._id} assignment={activeAssignment} onClose={() => { setTab('assignments', { attempt: null }); loadSchool(); }}
        onSubmitted={async () => { setTab('assignments', { attempt: null }); await loadSchool(); onSuccess?.('Quiz submitted'); }} />}
    </main>
  );
}
