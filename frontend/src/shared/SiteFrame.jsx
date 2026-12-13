import React, { useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Menu, X, Moon, Sun } from 'lucide-react';
import { toggleAppearance } from './appearance';

export function SchoolMark({ monogram }) {
  return <svg viewBox="0 0 48 52" aria-hidden="true">
    <path fill="var(--action)" d="M2 6Q24 -4 46 6V26Q46 42 24 51Q2 42 2 26Z"/>
    <path fill="none" stroke="#fff" opacity=".5" d="M5 8Q24 0 43 8V26Q43 40 24 48Q5 40 5 26Z"/>
    <path fill="#ffda87" d="M24 6Q25 13 32 14Q25 15 24 22Q23 15 16 14Q23 13 24 6"/>
    {monogram ? <text x="24" y="34" fontFamily="Georgia,serif" fontWeight="bold" fontSize={monogram.length>3 ? 9 : 12} fill="white" textAnchor="middle">{monogram}</text> :
      <path fill="#fff" d="M10 19q7 0 13 5v14q-6-5-13-5zm28 0q-7 0-13 5v14q6-5 13-5z"/>}
  </svg>;
}

function subscribe(notify) {
  window.addEventListener('appearancechange', notify);
  return () => window.removeEventListener('appearancechange', notify);
}
export function AppearanceButton() {
  const dark = useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme === 'dark');
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  return <button className="appearance" type="button" title={label} aria-label={label} onClick={toggleAppearance}>
    {dark ? <Sun size={19}/> : <Moon size={19}/>}
  </button>;
}

export function Wordmark() {
  return <Link to="/" className="ss-logo" aria-label="SchoolSphere home"><span><SchoolMark/></span>SchoolSphere</Link>;
}

export function SiteHeader({ current = '' }) {
  const signedIn = Boolean(localStorage.getItem('authToken'));
  const [open, setOpen] = useState(false);
  return <header className="ss-header ss-wrap" onKeyDown={event => {
    if (event.key === 'Escape') { setOpen(false); event.currentTarget.querySelector('.site-menu').focus(); }
  }}>
    <Wordmark/>
    <nav className="ss-nav" id="public-menu" data-open={open} aria-label="Main navigation" onClick={() => setOpen(false)}>
      <a href="/#possibilities">Features</a><a href="/#community">For schools</a>
      <Link to="/certificates/verify" aria-current={current === 'verify' ? 'page' : undefined}>Verify certificate</Link>
      <Link className="compact-link" to="/privacy">Privacy</Link><Link className="compact-link" to="/terms">Terms</Link>
    </nav>
    <div className="site-controls">
      <AppearanceButton/>
      <Link className="ss-button ss-button-dark" to="/signin">{signedIn ? 'Open workspace' : 'Sign in'} <ArrowUpRight size={17} aria-hidden="true"/></Link>
      <button type="button" className="site-menu" aria-label={open ? 'Close menu' : 'Open menu'} aria-controls="public-menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <X size={20}/> : <Menu size={20}/>}
      </button>
    </div>
  </header>;
}

export function SiteFooter() {
  return <footer className="ss-footer ss-wrap"><Wordmark/><div>
    <Link to="/certificates/verify">Verify certificate</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link><Link to="/help">Help</Link>
  </div></footer>;
}
