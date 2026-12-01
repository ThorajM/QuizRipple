import React from 'react';
import { Link } from 'react-router-dom';
import '../styles/SchoolSphereLanding.css';

export function SchoolMark() {
  return <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M4 10 16 4l12 6-12 6L4 10Zm4 5v8l8 5 8-5v-8M16 17v11" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>;
}

export function SchoolIllustration() {
  return <svg className="campus-art" viewBox="0 0 560 440" role="img" aria-label="Illustration of a welcoming school campus with trees and a sun">
    <circle cx="294" cy="210" r="187" fill="#e1eadc" /><circle cx="433" cy="83" r="32" fill="#e9b86d" />
    <path d="M31 359c123-39 332-42 498 0" fill="#c6d9bb" />
    <path d="M126 207h301v146H126z" fill="#f3e8cd" /><path d="M111 206h331l-26-26H138z" fill="#406a53" />
    <path d="M210 155h129v198H210z" fill="#fff9e9" /><path d="m193 155 82-66 81 66z" fill="#28543f" />
    <circle cx="275" cy="143" r="19" fill="#e9b86d" /><path d="M275 131v13l9 5" stroke="#28543f" strokeWidth="3" fill="none" />
    {[151, 185, 354, 388].map(x => <g key={x}><path d={`M${x} 226h19v33h-19zM${x} 280h19v33h-19z`} fill="#71958a" /><path d={`M${x + 9} 226v33m0 21v33`} stroke="#f3e8cd" strokeWidth="2" /></g>)}
    <path d="M250 353v-57a25 25 0 0 1 50 0v57" fill="#28543f" /><path d="M275 296v57" stroke="#93ad91" strokeWidth="2" />
    <path d="M236 188h77v48h-77z" fill="#96b1a1" /><path d="M261 188v48m26-48v48m-51-24h77" stroke="#fff9e9" strokeWidth="3" />
    <path d="m250 354-39 57h134l-45-57" fill="#e6d6b3" /><path d="M113 355h328" stroke="#28543f" strokeWidth="5" strokeLinecap="round" />
    {[79, 467].map((x, i) => <g key={x}><path d={`M${x} 360v-91`} stroke="#7b6546" strokeWidth="8" /><ellipse cx={x} cy={254 - i * 18} rx="37" ry="62" fill={i ? '#6d8d64' : '#446c4b'} /><path d={`M${x} 307v-59`} stroke="#9eb58a" strokeWidth="2" /></g>)}
    <path d="m112 94 9-5 9 5m27-27 9-5 9 5" stroke="#446c4b" strokeWidth="3" fill="none" strokeLinecap="round" />
    <path d="M42 381h118m239 0h105" stroke="#a2bc92" strokeWidth="3" strokeLinecap="round" />
  </svg>;
}

const features = [
  ['01', 'A little more organized.', 'Academic years, classes, timetables and attendance. Give every school day a clear starting point.', 'Academics & attendance'],
  ['02', 'A lot more connected.', 'Bring teachers, students and parents together with school notices, homework and meaningful feedback.', 'Your school community'],
  ['03', 'Room for every milestone.', 'From teacher-led assessments to published examination results, keep learning and progress in view.', 'Learning & progress']
];

export default function SchoolSphereLanding() {
  const signedIn = Boolean(localStorage.getItem('authToken'));
  return <main className="ss-site">
    <a className="ss-skip" href="#main-content">Skip to content</a>
    <header className="ss-header ss-wrap">
      <Link to="/" className="ss-logo" aria-label="SchoolSphere home"><span><SchoolMark /></span>SchoolSphere<span className="ss-logo-dot">.</span></Link>
      <nav className="ss-nav" aria-label="Main navigation"><a href="#possibilities">The platform</a><a href="#community">For your school</a><Link to="/certificates/verify">Verify certificate</Link></nav>
      <Link className="ss-button ss-button-dark ss-header-cta" to="/signin">{signedIn ? 'Open workspace' : 'Sign in'} <span aria-hidden="true">↗</span></Link>
    </header>
    <section className="ss-hero ss-wrap" id="main-content">
      <div className="ss-hero-copy">
        <p className="ss-kicker"><span /> LESS ADMIN. MORE POSSIBILITY.</p>
        <h1>A brighter school day.<br /><em>For everyone.</em></h1>
        <p className="ss-intro">Big ideas start in connected schools. Bring your people, learning and everyday essentials together in one thoughtfully organized space.</p>
        <div className="ss-hero-actions"><Link className="ss-button ss-button-dark" to={signedIn ? '/signin' : '/school'}>{signedIn ? 'Go to my school' : 'Create or join a school'} <span aria-hidden="true">↗</span></Link><a className="ss-text-link" href="#possibilities">Take a look around <span aria-hidden="true">↓</span></a></div>
        <div className="ss-hero-note"><span className="ss-tiny-mark"><SchoolMark /></span><span>One school. A whole community.<br /><strong>Built around the way you learn.</strong></span></div>
      </div>
      <div className="ss-hero-visual">
        <div className="ss-visual-top"><span className="ss-pill">A PLACE TO GROW</span><span className="ss-orbit" aria-hidden="true">✳</span></div>
        <SchoolIllustration />
        <div className="ss-visual-caption"><span>Good days begin<br /><strong>with a connected school.</strong></span><span className="ss-caption-arrow" aria-hidden="true">↗</span></div>
        <span className="ss-floating-note"><span aria-hidden="true">✓</span> A little less busywork.<br /><strong>A little more discovery.</strong></span>
      </div>
    </section>
    <section className="ss-belt" aria-label="School essentials"><div className="ss-wrap"><span>ALL THE EVERYDAY ESSENTIALS</span><strong>Learning</strong><i aria-hidden="true">✳</i><strong>People</strong><i aria-hidden="true">✳</i><strong>Progress</strong><i aria-hidden="true">✳</i><strong>Possibility</strong></div></section>
    <section className="ss-features ss-wrap" id="possibilities">
      <div className="ss-section-heading"><div><p className="ss-kicker">MADE FOR THE SCHOOL DAY</p><h2>Everything feels better<br />when it works <em>together.</em></h2></div><p>Less jumping between tools.<br />More time for what matters.</p></div>
      <div className="ss-feature-grid">{features.map(([number, title, copy, label]) => <article key={number}><span className="ss-feature-number">{number} /</span><p className="ss-feature-label">{label}</p><h3>{title}</h3><p>{copy}</p></article>)}</div>
      <div className="ss-essentials"><span>And the details, too.</span><p>Library circulation <b>·</b> School transport <b>·</b> Fee records <b>·</b> Certificates <b>·</b> Family access</p></div>
    </section>
    <section className="ss-community" id="community"><div className="ss-wrap ss-community-inner"><div><p className="ss-kicker">DIFFERENT ROLES. ONE SHARED SPACE.</p><h2>A place for every<br /><em>part of your school.</em></h2><p>Everyone gets the workspace they need.<br />Your school stays connected.</p></div><div className="ss-role-list">{[
      ['School leaders', 'Bring your people, academic setup and school operations into focus.'],
      ['Teachers', 'Spend less time coordinating and more time helping students grow.'],
      ['Students & parents', 'Find schoolwork, schedules and published progress in one familiar place.']
    ].map(([title, copy], index) => <article key={title}><span>0{index + 1}</span><div><h3>{title}</h3><p>{copy}</p></div><span aria-hidden="true">↗</span></article>)}</div></div></section>
    <footer className="ss-footer ss-wrap"><Link to="/" className="ss-logo"><span><SchoolMark /></span>SchoolSphere.</Link><p>A little more connected. A world of possibility.</p><div><Link to="/certificates/verify">Verify certificate</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></div></footer>
  </main>;
}
