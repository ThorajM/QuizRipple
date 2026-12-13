import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowDown, CalendarDays, UsersRound, BookOpenCheck, ShieldCheck, ClipboardCheck, LibraryBig, Check } from 'lucide-react';
import CampusGlobe from '../../shared/CampusGlobe';
import SchoolArt from '../../shared/SchoolArt';
import { SiteHeader, SiteFooter } from '../../shared/SiteFrame';
import './SchoolSphereLanding.css';

const roles = {
  Administrators: ['Run the school day', 'Approve new members, organise classes and give each teacher the responsibilities they need.', ['Approve a student’s enrolment', 'Grant leadership permissions', 'Publish holidays to the school calendar']],
  Teachers: ['Plan your next lesson', 'Check your timetable, take attendance and share work with the right classes.', ['Mark today’s register', 'Import questions from CSV or JSON', 'Give feedback on submitted work']],
  Students: ['Stay on top of classwork', 'Find assigned work and upcoming exams, then follow your progress as results are released.', ['Check the weekly timetable', 'Resume an assessment', 'View published examination grades']],
  Parents: ['Follow each child’s progress', 'Switch between verified children to check attendance, schoolwork and published results.', ['Read your school’s notices', 'Print a child’s report card', 'Review fee statements and receipts']]
};

export default function SchoolSphereLanding() {
  const signedIn = Boolean(localStorage.getItem('authToken'));
  const [role, selectRole] = useState('Administrators');
  const [title, copy, items] = roles[role];
  return <main className="ss-site">
    <a className="ss-skip" href="#main-content">Skip to content</a>
    <SiteHeader/>
    <section className="ss-sky" id="main-content">
      <div className="ss-wrap ss-hero">
        <div className="ss-hero-copy">
          <p className="ss-kicker">School management platform</p>
          <h1>Your school,<br/><em>in one place.<svg viewBox="0 0 410 28" fill="none" aria-hidden="true"><path d="M4 23Q136-8 405 13Q209 3 123 24" stroke="#e6a142" strokeWidth="4" strokeLinecap="round"/></svg></em></h1>
          <p className="ss-intro">From the first attendance check to the final report card, give teachers, students and families a shared view of the school day.</p>
          <div className="ss-hero-actions"><Link className="ss-button ss-button-dark" to={signedIn ? '/signin' : '/school'}>{signedIn ? 'Go to my school' : 'Create or join a school'} <ArrowRight size={18} aria-hidden="true"/></Link><a className="ss-button ss-secondary" href="#possibilities">Explore features <ArrowDown size={16}/></a></div>
        </div>
        <CampusGlobe/>
      </div>
    </section>
    <section className="ss-wrap ss-features" id="possibilities">
      <div className="ss-feature-head"><p className="ss-kicker">Inside SchoolSphere</p><h2>From the office<br/>to the <em>classroom.</em></h2>
        <a href="#community">Explore by role <ArrowDown size={16}/></a></div>
      <div className="ss-feature-grid">{[
        [UsersRound, 'People & access', 'Approve school members, assign staff roles and connect families.'],
        [CalendarDays, 'School calendar', 'Set term dates, share holidays and export events to a calendar app.'],
        [BookOpenCheck, 'Teaching & learning', 'Share homework and study materials with each class.'],
        [ClipboardCheck, 'Exams & results', 'Import questions, mark papers and share printable report cards.'],
        [LibraryBig, 'School services', 'Track library loans, transport routes, fees and receipts.'],
        [ShieldCheck, 'Certificates', 'Issue certificates and check their current status online.']
      ].map(([Icon,label,description]) => <article key={label}><Icon size={24} strokeWidth={1.6}/><div><h3>{label}</h3><p>{description}</p></div></article>)}</div>
    </section>
    <section className="ss-community" id="community"><div className="ss-wrap">
      <div><p className="ss-kicker">For your school</p><h2>Choose your workspace</h2>
      <div className="ss-roles">{Object.keys(roles).map(key => <button key={key} aria-pressed={key === role} onClick={() => selectRole(key)}>{key}</button>)}</div>
      <article aria-live="polite"><div><h3>{title}</h3><p>{copy}</p></div><ul>{items.map(item => <li key={item}><Check size={18}/>{item}</li>)}</ul></article></div><SchoolArt/>
    </div></section>
    <SiteFooter/>
  </main>;
}
