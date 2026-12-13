import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, UsersRound, GraduationCap, BookOpenCheck, ShieldCheck, ClipboardCheck, LibraryBig, Check } from 'lucide-react';
import Campus from './Campus';
import '../styles/SchoolSphereLanding.css';

export { Campus as SchoolIllustration };

export function SchoolMark() {
  return <svg viewBox="0 0 40 40" aria-hidden="true" fill="none">
    <rect width="40" height="40" rx="12" fill="#245bea"/>
    <path d="m5 16 15-8 15 8-15 8zM10 21l10 5 10-5v6l-10 5-10-5z" fill="white"/>
    <path d="M34 16v9" stroke="white" strokeWidth="2" strokeLinecap="round"/>
  </svg>;
}

const roles = {
  Administrators: ['Run the school day', 'Approve new members, organise classes and give each teacher the responsibilities they need.', ['School membership', 'Staff roles and permissions', 'Fees and school services']],
  Teachers: ['Plan your next lesson', 'Check your timetable, take attendance and share work with the right classes.', ['Homework and materials', 'CSV and JSON question imports', 'Exam evaluation and feedback']],
  Students: ['Stay on top of classwork', 'Find assigned work and upcoming exams, then follow your progress as results are released.', ['Class timetable', 'Tests and examinations', 'Personal progress']],
  Parents: ['Follow each child’s progress', 'Switch between verified children to check attendance, schoolwork and published results.', ['School notices', 'Attendance reports', 'Fee statements and receipts']]
};

export default function SchoolSphereLanding() {
  const signedIn = Boolean(localStorage.getItem('authToken'));
  const [role, selectRole] = useState('Administrators');
  const [title, copy, items] = roles[role];
  return <main className="ss-site">
    <a className="ss-skip" href="#main-content">Skip to content</a>
    <header className="ss-header ss-wrap">
      <Link to="/" className="ss-logo" aria-label="SchoolSphere home"><span><SchoolMark /></span>SchoolSphere</Link>
      <nav className="ss-nav" aria-label="Main navigation"><a href="#possibilities">Features</a><a href="#community">For schools</a><Link to="/certificates/verify">Verify certificate</Link></nav>
      <Link className="ss-button ss-button-dark" to="/signin">{signedIn ? 'Open workspace' : 'Sign in'} <ArrowRight size={17} aria-hidden="true"/></Link>
    </header>
    <section className="ss-sky" id="main-content">
      <div className="ss-wrap ss-hero">
        <div className="ss-hero-copy">
          <p className="ss-kicker"><GraduationCap size={18}/> School management platform</p>
          <h1>Your whole school.<br/><em>One workspace.</em></h1>
          <p className="ss-intro">Manage classes, attendance, exams and communication in one place for staff, students and families.</p>
          <div className="ss-hero-actions"><Link className="ss-button ss-button-dark" to={signedIn ? '/signin' : '/school'}>{signedIn ? 'Go to my school' : 'Create or join a school'} <ArrowRight size={18} aria-hidden="true"/></Link><a className="ss-button ss-secondary" href="#possibilities">Explore features</a></div>
        </div>
        <Campus/>
      </div>
    </section>
    <section className="ss-wrap ss-features" id="possibilities">
      <p className="ss-kicker">Platform features</p><h2>Tools for every school day</h2>
      <div className="ss-feature-grid">{[
        [UsersRound, 'People & access', 'Approve school members, assign staff roles and connect families.'],
        [CalendarDays, 'School calendar', 'Plan the timetable, record attendance and export class reports.'],
        [BookOpenCheck, 'Teaching & learning', 'Share homework and study materials with each class.'],
        [ClipboardCheck, 'Exams & results', 'Build papers, grade responses and release results to families.'],
        [LibraryBig, 'School services', 'Track library loans, transport routes, fees and receipts.'],
        [ShieldCheck, 'Certificates', 'Issue certificates and check their authenticity online.']
      ].map(([Icon,label,description]) => <article key={label}><span><Icon/></span><h3>{label}</h3><p>{description}</p></article>)}</div>
    </section>
    <section className="ss-community" id="community"><div className="ss-wrap">
      <p className="ss-kicker">For your school</p><h2>Choose your workspace</h2>
      <div className="ss-roles">{Object.keys(roles).map(key => <button key={key} aria-pressed={key === role} onClick={() => selectRole(key)}>{key}</button>)}</div>
      <article aria-live="polite"><div><h3>{title}</h3><p>{copy}</p></div><ul>{items.map(item => <li key={item}><Check size={18}/>{item}</li>)}</ul></article>
    </div></section>
    <footer className="ss-footer ss-wrap"><Link to="/" className="ss-logo"><span><SchoolMark /></span>SchoolSphere</Link><div><Link to="/certificates/verify">Verify certificate</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></div></footer>
  </main>;
}
