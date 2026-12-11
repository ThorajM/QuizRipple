import React, { useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SchoolMark } from './SchoolSphereLanding';

export function WorkspaceIcon({ name = 'overview' }) {
  const paths = {
    overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    people: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M13 3.13a4 4 0 0 1 0 7.75M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    academics: 'M3 4h7l2 2 2-2h7v15h-7l-2 2-2-2H3zM12 6v15',
    calendar: 'M4 5h16v16H4zM8 3v4m8-4v4M4 11h16m-12 4h2m4 0h2',
    learning: 'M4 3h13l3 3v15H4zM8 8h6m-6 4h8m-8 4h5',
    progress: 'M4 3v18h17M8 15l4-5 4 2 5-7',
    notices: 'M3 10v5h5l11 5V5L8 10H3Zm5 5 2 6m12-11v5',
    transport: 'M4 4h16v14H4zM4 12h16M8 4v8m8-8v8M6 18v3m12-3v3M7 15h1m8 0h1',
    fees: 'M3 5h18v15H3zM3 10h18m-6 5h3',
    settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-6v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
    account: 'M5 10h14v11H5zM8 10V6a4 4 0 0 1 8 0v4m-4 5v2'
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] || paths.learning} /></svg>;
}

export default function WorkspaceSidebar({ title, subtitle, onOverview, onLogout, children }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const menuToggle = useRef(null);
  const closeMenu = () => {
    if (!open) return;
    setOpen(false);
    menuToggle.current?.focus();
  };
  return <aside className="school-sidebar" data-open={open} onKeyDown={event => {
    if (event.key === 'Escape') closeMenu();
  }}>
    <div className="workspace-sidebar-top">
      <button className="school-brand" onClick={() => { onOverview(); setOpen(false); }}>
        <span className="workspace-brand-icon"><SchoolMark /></span>
        <span className="workspace-brand-copy"><strong>{title}</strong><span>{subtitle}</span></span>
      </button>
      <button className="workspace-menu-toggle" ref={menuToggle} aria-controls={menuId} aria-expanded={open} aria-label={open ? 'Close workspace menu' : 'Open workspace menu'} onClick={() => setOpen(previous => !previous)}>{open ? 'Close' : 'Menu'}</button>
    </div>
    <div className="workspace-sidebar-body" id={menuId}>
      <nav aria-label="Workspace navigation" onClick={event => { if (event.target.closest('button')) closeMenu(); }}>{children}</nav>
      <div className="workspace-sidebar-footer">
        <button className="school-home" onClick={() => navigate('/')}><span aria-hidden="true">←</span> SchoolSphere home</button>
        <button className="school-home" onClick={onLogout}>Sign out <span aria-hidden="true">↗</span></button>
      </div>
    </div>
  </aside>;
}
