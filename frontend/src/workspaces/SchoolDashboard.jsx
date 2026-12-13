import React from 'react';
import { ArrowRight, CalendarDays, ChevronRight, Megaphone } from 'lucide-react';
import { WorkspaceIcon } from './WorkspaceSidebar';
import CampusScene from '../shared/CampusScene';
import { dateLabel, dueDates, orderEvents } from '../features/calendar/calendar';

export default function SchoolDashboard({ user, school, overview, people, schoolClasses, assignments, progress, setTab }) {
  const admin = user.role === 'admin';
  const student = user.role === 'student';
  const date = new Intl.DateTimeFormat('en-GB', { weekday:'long', day:'numeric', month:'long', year:'numeric', timeZone:school.timeZone || 'UTC' }).format(new Date());
  const inactive = people.filter(person => person.isActive === false).length;
  const delegated = people.filter(person => person.isActive !== false && person.staffAccess?.permissions.length).length;
  const pending = assignments.filter(item => !item.submitted && Date.parse(item.dueAt) > Date.now() &&
    (!item.attemptExpiresAt || Date.parse(item.attemptExpiresAt) > Date.now()));
  const upcoming = [...(overview.upcoming || []), ...dueDates(student ? pending : assignments, school.timeZone)
    .filter(item => Date.parse(item.dueAt) > Date.now())].sort(orderEvents).slice(0,3);
  const stats = admin ? [
    ['Students',overview.counts.students,'student','people','student'], ['Teachers',overview.counts.teachers,'people','people','teacher'],
    ['Classes',schoolClasses.length,'academics','academics'], ['Assessments',overview.counts.quizzes,'learning','quizzes']
  ] : [
    ...(student ? [['Open tests',pending.length,'learning','assignments']] : [['My classes',schoolClasses.length,'academics','attendance'], ['Assessments',overview.counts.quizzes,'learning','quizzes']]),
    ['Assignments',overview.counts.assignments,'assignments','assignments'],['Results',progress.length,'progress', student ? 'progress' : 'submissions']
  ];
  const modules = {
    academics: ['academics','Academic setup'], timetable: ['timetable','Timetable'],
    attendance: ['attendance','Attendance'], examinations: ['examinations','Examinations'],
    results: ['submissions','Assessment results'], notices: ['announcements','School notices'], library: ['library','Library']
  };
  const actions = admin ? [
    ['people','Manage people',inactive ? `${inactive} inactive accounts to review` : 'Add members and verify family links','people'],
    ['roles','Roles & access',`${delegated} active staff with additional permissions`,'roles'],
    ['academics','Academic setup','Enroll students and assign teachers','academics'],
    ['timetable','Plan timetable','Set class periods and rooms','calendar']
  ] : [
    ...(student ? [['assignments','My Tests',`${pending.length} open tests`,'learning'],['learning','Homework and materials','Check tasks and submit work','academics']] :
      [['attendance','Take attendance','Open the daily class register','attendance'],['quizzes','Build an assessment','Create or import questions','learning']]),
    ['examinations','Examinations',student ? 'View papers and published results' : 'Manage papers and grading','exams'],
    ['timetable','Timetable','Check class schedules','calendar']
  ];
  return <>
    <section className="day-banner">
      <div><p><CalendarDays size={16}/>{date}</p><h2>Welcome back, {user.name.split(' ')[0]}!</h2>
      <span>{school.name} <b>·</b> {user.staffAccess?.title || (admin ? 'School administrator' : student ? user.className || 'Student' : 'Teacher')}</span></div>
      <CampusScene timeZone={school.timeZone || 'UTC'}/>
    </section>
    <section className="day-stats" aria-label="School totals">{stats.map(([label,count,icon,id,filter]) =>
      <button key={label} onClick={() => setTab(id,{ category:filter })}><span className="day-symbol"><WorkspaceIcon name={icon}/></span><span>{label}<strong>{count}</strong></span><ChevronRight size={16}/></button>)}</section>
    {user.staffAccess?.permissions?.length > 0 && <section className="school-panel school-responsibilities">
      <h2>{user.staffAccess.title} · School-wide access</h2>
      <div>{user.staffAccess.permissions.map(key => {
        const [id, label] = modules[key];
        return <button key={id} onClick={() => setTab(id)}>{label}<ChevronRight size={15}/></button>;
      })}</div>
    </section>}
    <div className="day-panels">
      <section className="school-panel"><h2>Quick actions</h2>
        {actions.map(([id,title,hint,icon]) => <button className="day-action" key={id} onClick={() => setTab(id)}>
          <span className="day-symbol"><WorkspaceIcon name={icon}/></span><span><strong>{title}</strong><small>{hint}</small></span><ChevronRight size={17}/>
        </button>)}
      </section>
      <section className="school-panel school-agenda">
        <header><h2>School calendar</h2><button onClick={() => setTab('calendar')}>Open calendar <ArrowRight size={15}/></button></header>
        {upcoming.length ? upcoming.map(event =>
          <button className="agenda-item" key={event._id} onClick={() => setTab('calendar',{ date:event.date })}>
            <time dateTime={event.date}>{dateLabel(event.date,{ month:'short' })}<strong>{event.date.slice(-2)}</strong></time>
            <span><strong>{event.title}</strong><small>{event.dueAt ? event.details : event.kind}{event.location && ' · ' + event.location}</small></span>
            <ChevronRight size={16}/>
          </button>) : <div className="day-empty">
            <CalendarDays/><h3>No upcoming school events</h3>
            <p>{admin ? 'Share a meeting, holiday or deadline with every family.' : 'School events and holidays will appear here.'}</p>
            <button onClick={() => setTab(admin ? 'calendar' : 'timetable')}>{admin ? 'Manage calendar' : 'View my timetable'}</button>
          </div>}
      </section>
      <section className="school-panel day-notices"><header><h2>Notice board</h2><button onClick={() => setTab('announcements')}>View all <ArrowRight size={15}/></button></header>
        {overview.announcements?.length ? overview.announcements.slice(0,3).map(item => <article key={item._id}>
          <small>{new Date(item.createdAt).toLocaleDateString('en-GB',{day:'numeric',month:'short'})} · {item.audience === 'all' ? 'Whole school' : item.audience}</small>
          <h3>{item.title}</h3><p>{item.message}</p></article>) : <div className="day-empty"><Megaphone/><h3>No current notices</h3>
          {student ? <p>New school announcements will appear here.</p> : <button onClick={() => setTab('announcements',{ panel:'manage' })}>Post a notice</button>}</div>}
      </section>
    </div>
  </>;
}
