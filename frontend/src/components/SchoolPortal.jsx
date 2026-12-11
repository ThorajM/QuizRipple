import React, { useCallback, useEffect, useState } from 'react';
import WorkspaceTable from './WorkspaceTable';
import { useNavigate } from 'react-router-dom';
import AcademicsWorkspace from './AcademicsWorkspace';
import AttendanceWorkspace from './AttendanceWorkspace';
import LearningWorkspace from './LearningWorkspace';
import TimetableWorkspace from './TimetableWorkspace';
import LibraryWorkspace from './LibraryWorkspace';
import TransportWorkspace from './TransportWorkspace';
import CertificatesWorkspace from './CertificatesWorkspace';
import FinanceWorkspace from './FinanceWorkspace';
import ExamsWorkspace from './ExamsWorkspace';
import NoticesWorkspace from './NoticesWorkspace';
import SchoolAccount from './SchoolAccount';
import AssessmentAttempt from './AssessmentAttempt';
import { SchoolMark } from './SchoolSphereLanding';
import useWorkspaceLocation from '../useWorkspaceLocation';
import WorkspaceSidebar, { WorkspaceIcon } from './WorkspaceSidebar';
import { API } from '../schoolApi';
import '../styles/SchoolPortal.css';
import '../styles/SchoolEnrollment.css';

const headers = (json = true) => {
  const token = localStorage.getItem('authToken');
  return { Authorization: `Bearer ${token}`, ...(json ? { 'Content-Type': 'application/json' } : {}) };
};
const dateTimeInput = () => {
  const date = new Date(Date.now() + 86400000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const navigationFor = role => [
  { section: 'YOUR SCHOOL', items: [
    ['overview', 'Overview', 'overview'],
    ...(role === 'admin' ? [['people', 'People', 'people'], ['academics', 'Academic setup', 'academics']] : []),
    ['attendance', 'Attendance', 'calendar'], ['timetable', 'Timetable', 'calendar'],
    ['announcements', 'School notices', 'notices']
  ] },
  { section: 'TEACHING & LEARNING', items: [
    ['learning', 'Homework and materials', 'academics'],
    ...(['admin', 'teacher'].includes(role) ? [['quizzes', 'Assessments', 'learning']] : []),
    ['assignments', role === 'student' ? 'My Tests' : 'Assignments', 'learning'],
    ['examinations', 'Examinations', 'learning'],
    ...(['admin', 'teacher'].includes(role) ? [['submissions', 'Results', 'progress']] : []),
    ['progress', 'Progress', 'progress']
  ] },
  { section: 'SCHOOL SERVICES', items: [
    ['library', 'Library', 'academics'],
    ...(['admin', 'student'].includes(role) ? [['transport', 'Transport', 'transport'], ['certificates', 'Certificates', 'learning'], ['fees', 'School fees', 'fees']] : []),
    ...(role === 'admin' ? [['settings', 'School profile', 'settings']] : []),
    ['account', 'Account security', 'account']
  ] }
];
const viewDescriptions = {
  overview: 'Your people, everyday essentials and next steps, all in one place.',
  people: 'Manage school membership and verified family access.',
  academics: 'Build the foundation for a well-organized school year.',
  attendance: 'Every student, every school day. Saved to your school account.',
  timetable: 'A clear view of the week ahead.',
  announcements: 'Keep your school community informed and connected.',
  learning: 'Schoolwork, reading materials and feedback that move learning forward.',
  quizzes: 'Create teacher-led assessments for your school.',
  assignments: 'Find assigned tests and return to your saved work.',
  examinations: 'Scheduled papers, confirmed answers and published results.',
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
  const navigation = navigationFor(user?.role);
  const { view: tab, setView: setTab, params, invalidView } = useWorkspaceLocation(navigation.flatMap(group => group.items.map(([id]) => id)));
  const [overview, setOverview] = useState(null);
  const [people, setPeople] = useState([]);
  const [schoolClasses, setSchoolClasses] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [progress, setProgress] = useState([]);
  const activeAssignment = user?.role === 'student' && tab === 'assignments'
    ? assignments.find(assignment => assignment._id === params.get('attempt') && !assignment.submitted) : null;
  const [editingPerson, setEditingPerson] = useState(null);
  const [parentLink, setParentLink] = useState({ parentId: '', studentId: '', relationship: 'Guardian' });
  const [schoolForm, setSchoolForm] = useState({ name: '', address: '', board: '', schoolEmail: '', phone: '', principalName: '', website: '', timeZone: 'UTC' });

  const [createForm, setCreateForm] = useState({ schoolName: '', address: '', board: '', adminName: '', email: '', password: '', mobile: '' });
  const [joinForm, setJoinForm] = useState({ name: '', email: '', password: '', mobile: '', className: '', joinCode: '' });
  const [personForm, setPersonForm] = useState({ name: '', email: '', password: '', role: 'student', className: '' });
  const [quizForm, setQuizForm] = useState({ title: '', subject: '', description: '', timeLimit: 1800, passingScore: 70, status: 'draft', questionsText: '' });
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
        ['name', 'address', 'board', 'schoolEmail', 'phone', 'principalName', 'website', 'timeZone'].map(key => [key, me.school[key] || (key === 'timeZone' ? 'UTC' : '')])
      ));
      if (me.school) {
        const ov = await request('/api/school/overview', { headers: headers() });
        setOverview(ov);
        if (['admin', 'teacher'].includes(me.user.role)) {
          const academics = await request('/api/academics', { headers: headers() });
          setSchoolClasses(academics.classes.map(grade => ({
            ...grade, yearName: academics.years.find(year => year._id === grade.academicYearId)?.name
          })));
          if (me.user.role === 'teacher') setAssignmentForm(previous => ({ ...previous, targetType: 'class' }));
          const qs = await request('/api/school/quizzes', { headers: headers() });
          setQuizzes(qs.quizzes);
        }
        const ass = await request('/api/school/assignments', { headers: headers() });
        setAssignments(ass.assignments);
        if (me.user.role === 'admin') {
          const ps = await request('/api/school/people', { headers: headers() });
          setPeople(ps.users);
        }
        if (me.user.role !== 'student') {
          const ss = await request('/api/school/submissions', { headers: headers() });
          setSubmissions(ss.submissions);
        }
        const pr = await request('/api/school/progress', { headers: headers() });
        setProgress(pr.submissions);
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
    if (!window.confirm(`${isActive ? 'Reactivate' : 'Deactivate'} ${person.name}'s school account?`)) return;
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

  const parseQuestions = () => {
    if (!quizForm.questionsText.trim()) return [];
    try {
      const parsed = JSON.parse(quizForm.questionsText);
      return Array.isArray(parsed) ? parsed : parsed.questions || [];
    } catch {
      return quizForm.questionsText.split('\n\n').map((block, index) => {
        const [text, ...lines] = block.split('\n').map(line => line.trim()).filter(Boolean);
        return {
          id: `q${index + 1}`,
          text,
          difficulty: 'medium',
          points: 1,
          category: quizForm.subject,
          options: lines.map((line, optionIndex) => ({
            id: `o${optionIndex + 1}`,
            text: line.replace(/^\[x\]\s*/i, '').replace(/^\[ \]\s*/i, '').replace(/^[A-D][).]\s*/i, ''),
            correct: /^\[x\]/i.test(line)
          })).filter(option => option.text)
        };
      });
    }
  };

  const uploadQuestions = async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      let parsed;
      if (file.name.toLowerCase().endsWith('.csv')) {
        const lines = text.split(/\r?\n/).filter(line => line.trim());
        if (lines.length < 2 || text.includes('"')) throw new Error('Use an unquoted CSV with a header and at least one question. Use JSON for text containing commas or quotes.');
        const headers = lines.shift().split(',').map(value => value.trim().toLowerCase());
        const questionIndex = headers.findIndex(value => ['question', 'text', 'prompt'].includes(value));
        const correctIndex = headers.findIndex(value => ['correct', 'answer', 'correctanswer'].includes(value));
        const optionIndexes = headers.map((value, index) => ({ value, index })).filter(item =>
          ['option1', 'option2', 'option3', 'option4', 'a', 'b', 'c', 'd'].includes(item.value)
        );
        if (questionIndex < 0 || correctIndex < 0 || optionIndexes.length < 2) throw new Error('CSV needs question, at least two option columns, and correct headers.');
        parsed = lines.map((line, index) => {
          const cells = line.split(',').map(value => value.trim());
          if (cells.length !== headers.length) throw new Error(`CSV row ${index + 2} has the wrong number of columns.`);
          const correct = cells[correctIndex]?.trim();
          const options = optionIndexes.map((item, optionIndex) => ({
            id: `o${optionIndex + 1}`,
            text: cells[item.index] || '',
            correct: Boolean(correct) && cells[item.index]?.toLowerCase() === correct.toLowerCase()
          })).filter(option => option.text);
          return { id: `q${index + 1}`, text: cells[questionIndex] || '', options };
        });
      } else {
        parsed = JSON.parse(text);
      }
      if (!Array.isArray(parsed) && !parsed.questions) parsed = [parsed];
      const questions = parsed.questions || parsed;
      setQuizForm(prev => ({
        ...prev,
        title: parsed.title || prev.title,
        subject: parsed.subject || prev.subject,
        description: parsed.description || prev.description,
        timeLimit: parsed.timeLimit || prev.timeLimit,
        passingScore: parsed.passingScore || prev.passingScore,
        questionsText: JSON.stringify(questions, null, 2)
      }));
      onSuccess?.(`${file.name} loaded`);
    } catch (error) { setMessage(error.message || 'Please upload valid JSON or CSV test data'); }
  };

  const createQuiz = async event => {
    event.preventDefault();
    setBusy(true);
    try {
      const questions = parseQuestions();
      await request('/api/school/quizzes', { method: 'POST', headers: headers(), body: JSON.stringify({ ...quizForm, questions }) });
      setQuizForm({ title: '', subject: '', description: '', timeLimit: 1800, passingScore: 70, status: 'draft', questionsText: '' });
      await loadSchool();
      onSuccess?.('Quiz created');
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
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
        <header className="ss-enrollment-header"><button className="ss-logo" onClick={() => navigate('/')} aria-label="SchoolSphere home"><span><SchoolMark /></span>SchoolSphere.</button><button className="school-back" onClick={() => navigate('/signin')}>Already a member? Sign in <span aria-hidden="true">↗</span></button></header>
        <section className="school-hero"><p className="ss-kicker">GREAT SCHOOL DAYS START HERE</p><h1>A place for your <em>whole school.</em></h1><p>Create a workspace for your community, or join the one that is waiting for you.</p></section>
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

  return (
    <main className="school-portal">
      <WorkspaceSidebar title={school.name} subtitle={school.code} onOverview={() => setTab('overview')} onLogout={onLogout}>
        {navigation.map(group => <div className="workspace-nav-group" key={group.section}><p>{group.section}</p>
          {group.items.map(([id, label, icon]) => <button key={id} className={tab === id ? 'active' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><WorkspaceIcon name={icon} /><span>{label}</span></button>)}
        </div>)}
      </WorkspaceSidebar>
      <section className="school-content">
        <header className="school-header"><div><p>SCHOOLSPHERE / {role?.toUpperCase()} WORKSPACE</p><h1>{tab === 'overview' ? 'Dashboard' : navigation.flatMap(group => group.items).find(([id]) => id === tab)?.[1]}</h1><p className="workspace-description">{viewDescriptions[tab]}</p></div><div className="workspace-identity"><span className="workspace-avatar" aria-hidden="true">{user.name?.slice(0, 1).toUpperCase()}</span><div className="school-user"><strong>{user?.name}</strong><span>{school.name}</span></div></div></header>
        {invalidView && <p className="school-message error" role="alert">That section is not available for your role. Choose a section from your workspace menu.</p>}
        {message && <div className="school-message error" role="alert">{message}</div>}
        {tab === 'academics' && role === 'admin' && <AcademicsWorkspace onClassesChange={setSchoolClasses} />}
        {tab === 'attendance' && <AttendanceWorkspace role={role} />}
        {tab === 'learning' && <LearningWorkspace role={role} />}
        {tab === 'timetable' && <TimetableWorkspace role={role} />}
        {tab === 'library' && <LibraryWorkspace role={role} />}
        {tab === 'transport' && ['admin', 'student'].includes(role) && <TransportWorkspace role={role} />}
        {tab === 'certificates' && ['admin', 'student'].includes(role) && <CertificatesWorkspace role={role} />}
        {tab === 'fees' && ['admin', 'student'].includes(role) && <FinanceWorkspace role={role} students={people.filter(person => person.role === 'student')} />}
        {tab === 'examinations' && <ExamsWorkspace role={role} />}
        {tab === 'account' && <SchoolAccount />}

        {tab === 'overview' && overview && (
          <>
            <section className="workspace-welcome"><div><p className="ss-kicker">A LITTLE MORE CONNECTED</p><h2>Welcome to your school day, <em>{user.name?.split(' ')[0]}.</em></h2><p>{role === 'student' ? 'Your schoolwork, schedules and progress are ready when you are.' : 'Make room for what matters. Your school essentials are right here.'}</p></div><WorkspaceIcon name="academics" /></section>
            <div className="school-stats">
              {role === 'admin' && <><article><strong>{overview.counts.teachers}</strong><span>Teachers</span></article><article><strong>{overview.counts.students}</strong><span>Students</span></article></>}
              {canManage && <article><strong>{overview.counts.quizzes}</strong><span>Assessments</span></article>}<article><strong>{overview.counts.assignments}</strong><span>Assignments</span></article>
            </div>
            {role === 'admin' && <div className="school-code-card"><div><span>Teacher join code</span><strong>{school.teacherJoinCode}</strong></div><div><span>Student join code</span><strong>{school.studentJoinCode}</strong></div></div>}
            <section className="workspace-shortcuts" aria-label="School shortcuts">{[
              [role === 'admin' ? 'academics' : 'assignments', role === 'admin' ? 'Organize your school' : role === 'student' ? 'Open my tests' : 'Manage assignments', 'learning', 'Pick up where your school day starts.'],
              ['timetable', 'See the week ahead', 'calendar', 'Find your saved class schedule.'],
              ['announcements', 'Stay in the loop', 'notices', 'Read the latest from your school.']
            ].map(([id, title, icon, description]) => <button key={id} onClick={() => setTab(id)}><WorkspaceIcon name={icon} /><strong>{title}</strong><span>{description}</span><b aria-hidden="true">↗</b></button>)}</section>
            <div className="school-grid">
              <section><h2>Announcements</h2>{overview.announcements?.length ? overview.announcements.map(item => <article className="school-list-item" key={item._id}><strong>{item.title}</strong><p>{item.message}</p></article>) : <p className="school-empty">No announcements yet.</p>}</section>
              <section><h2>Recent activity</h2>{progress.length ? progress.slice(0, 5).map(item => <article className="school-list-item" key={item._id}><strong>{item.quizId?.title || 'Quiz'}</strong><p>{item.percentage}% — {item.passed ? 'Passed' : 'Needs review'}</p></article>) : <p className="school-empty">No submissions yet.</p>}</section>
            </div>
          </>
        )}

        {tab === 'people' && role === 'admin' && (
          <>
            <form className="school-panel school-form compact" onSubmit={addPerson}>
              <h2>{editingPerson ? 'Edit school member' : 'Add school member'}</h2>
              <label>Full name<input required autoComplete="name" placeholder="Full name" value={personForm.name} onChange={e => setPersonForm({ ...personForm, name: e.target.value })} /></label>
              <label>Email<input required disabled={Boolean(editingPerson)} autoComplete="email" type="email" placeholder="Email" value={personForm.email} onChange={e => setPersonForm({ ...personForm, email: e.target.value })} /></label>
              <label>{editingPerson ? 'New password (optional)' : 'Temporary password'}<input required={!editingPerson} autoComplete="new-password" type="password" minLength="6" placeholder={editingPerson ? 'Leave blank to keep current password' : 'At least 6 characters'} value={personForm.password} onChange={e => setPersonForm({ ...personForm, password: e.target.value })} /></label>
              <label>Member role<select disabled={Boolean(editingPerson)} value={personForm.role} onChange={e => setPersonForm({ ...personForm, role: e.target.value })}><option value="student">Student</option><option value="teacher">Teacher</option><option value="parent">Parent</option></select></label>
              {personForm.role === 'student' && <label>Class / grade<input required placeholder="Class / grade" value={personForm.className} onChange={e => setPersonForm({ ...personForm, className: e.target.value })} /></label>}
              <button className="school-primary" disabled={busy}>{editingPerson ? 'Save account' : 'Create account'}</button>
              {editingPerson && <button type="button" onClick={() => { setEditingPerson(null); setPersonForm({ name: '', email: '', password: '', role: 'student', className: '' }); }}>Cancel editing</button>}
            </form>
            <section className="school-panel"><h2>School members</h2><p>Email verification and administrator membership approval are separate requirements.</p><WorkspaceTable label="School members"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Class</th><th>Status</th><th>Email verification</th><th>Actions</th></tr></thead><tbody>{people.map(person => <tr key={person._id}><td>{person.name}</td><td>{person.email}</td><td>{person.role}</td><td>{person.className || '—'}</td><td>{person.isActive === false ? 'Inactive' : 'Active'}</td><td>{person.emailVerifiedAt ? 'Confirmed' : person.emailVerificationRequired ? 'Required before sign-in' : 'Not recorded'}</td><td>{person.role !== 'admin' && <><button disabled={busy} onClick={() => { setEditingPerson(person._id); setPersonForm({ name: person.name, email: person.email, role: person.role, className: person.className || '', password: '' }); }}>Edit</button><button disabled={busy} onClick={() => togglePerson(person)}>{person.isActive === false ? 'Reactivate' : 'Deactivate'}</button></>}</td></tr>)}</tbody></WorkspaceTable></section>
            <form className="school-panel school-form" onSubmit={saveParentLink}>
              <h2>Verify parent-child access</h2><p>Only link a parent after your school has verified their relationship to the student.</p>
              <label>Parent<select required value={parentLink.parentId} onChange={e => setParentLink({ ...parentLink, parentId: e.target.value })}><option value="">Select parent</option>{people.filter(person => person.role === 'parent').map(person => <option key={person._id} value={person._id}>{person.name} ({person.email})</option>)}</select></label>
              <label>Student<select required value={parentLink.studentId} onChange={e => setParentLink({ ...parentLink, studentId: e.target.value })}><option value="">Select student</option>{people.filter(person => person.role === 'student').map(person => <option key={person._id} value={person._id}>{person.name} ({person.className})</option>)}</select></label>
              <label>Relationship<input required value={parentLink.relationship} onChange={e => setParentLink({ ...parentLink, relationship: e.target.value })} /></label>
              <button className="school-primary" disabled={busy}>Save verified link</button>
            </form>
          </>
        )}

        {tab === 'settings' && role === 'admin' && <form className="school-panel school-form" onSubmit={saveProfile}>
          <h2>School profile</h2>
          {Object.entries({ name: 'School name', address: 'Address', board: 'Board / curriculum', schoolEmail: 'School email', phone: 'Phone', principalName: 'Principal name', website: 'Website', timeZone: 'School time zone (for example Asia/Kolkata)' }).map(([key, label]) =>
            <label key={key}>{label}<input required={key === 'name' || key === 'timeZone'} type={key === 'schoolEmail' ? 'email' : 'text'} value={schoolForm[key]} onChange={e => setSchoolForm({ ...schoolForm, [key]: e.target.value })} /></label>)}
          <button className="school-primary" disabled={busy}>Save school profile</button>
        </form>}

        {tab === 'quizzes' && canManage && (
          <div className="school-grid two-thirds">
            <form className="school-panel school-form" onSubmit={createQuiz}>
              <h2>Create quiz or test</h2>
              <label>Assessment title<input required placeholder="Quiz title" value={quizForm.title} onChange={e => setQuizForm({ ...quizForm, title: e.target.value })} /></label>
              <label>Subject<input placeholder="Subject" value={quizForm.subject} onChange={e => setQuizForm({ ...quizForm, subject: e.target.value })} /></label>
              <label>Description<input placeholder="Description" value={quizForm.description} onChange={e => setQuizForm({ ...quizForm, description: e.target.value })} /></label>
              <div className="school-form-row"><label>Time limit (seconds)<input type="number" min="60" max="14400" value={quizForm.timeLimit} onChange={e => setQuizForm({ ...quizForm, timeLimit: Number(e.target.value) })} /></label><label>Pass percentage<input type="number" min="0" max="100" value={quizForm.passingScore} onChange={e => setQuizForm({ ...quizForm, passingScore: Number(e.target.value) })} /></label></div>
              <label className="school-upload">Upload JSON or CSV quiz<input type="file" accept=".json,.csv,application/json,text/csv" onChange={uploadQuestions} /></label>
              <label>Questions<textarea required rows="12" placeholder={'JSON: [{"text":"Question?","options":[{"text":"A","correct":true},{"text":"B","correct":false}]}]\n\nOr plain format: Question line, [x] correct, [ ] wrong'} value={quizForm.questionsText} onChange={e => setQuizForm({ ...quizForm, questionsText: e.target.value })} /></label>
              <button className="school-primary" disabled={busy}>{busy ? 'Saving...' : 'Save quiz'}</button>
            </form>
            <section className="school-panel"><h2>Quiz library</h2>{quizzes.map(quiz => <article className="school-list-item quiz-item" key={quiz._id}><div><strong>{quiz.title}</strong><p>{quiz.subject} • {quiz.questions?.length || 0} questions</p></div>{quiz.status === 'draft' ? <button onClick={() => publishQuiz(quiz._id)}>Publish</button> : <span className="school-badge">Published</span>}</article>)}{!quizzes.length && <p className="school-empty">No quizzes created.</p>}</section>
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

        {tab === 'announcements' && <NoticesWorkspace role={user.role} />}
      </section>

      {activeAssignment && <AssessmentAttempt key={activeAssignment._id} assignment={activeAssignment} onClose={() => { setTab('assignments', { attempt: null }); loadSchool(); }}
        onSubmitted={async () => { setTab('assignments', { attempt: null }); await loadSchool(); onSuccess?.('Quiz submitted'); }} />}
    </main>
  );
}
