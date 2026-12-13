import React, { useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Menu, X, Moon, Sun } from 'lucide-react';
import { toggleAppearance } from '../appearance';

export function SchoolMark() {
  return <svg viewBox="0 0 44 44" aria-hidden="true">
    <rect width="44" height="44" rx="14" fill="#6843cd"/>
    <path fill="#ffcf72" d="M22 4c0 6 3 9 9 9-6 0-9 3-9 9 0-6-3-9-9-9 6 0 9-3 9-9"/>
    <path fill="#fff" d="M7 16q9 0 14 7v14q-5-6-14-6zm30 0q-9 0-14 7v14q5-6 14-6z"/>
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
