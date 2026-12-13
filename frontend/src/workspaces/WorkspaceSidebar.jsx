import React, { useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppearanceButton, SchoolMark } from '../shared/SiteFrame';

import { LayoutDashboard, UsersRound, BookOpen, CalendarDays, ClipboardList, ChartNoAxesCombined,
  Megaphone, Bus, Wallet, Settings, LockKeyhole, ShieldCheck, GraduationCap, ClipboardCheck,
  LibraryBig, FileCheck2, NotebookPen, ScrollText } from 'lucide-react';

const icons = { overview: LayoutDashboard, people: UsersRound, academics: BookOpen, calendar: CalendarDays,
  learning: ClipboardList, progress: ChartNoAxesCombined, notices: Megaphone, transport: Bus, fees: Wallet,
  settings: Settings, account: LockKeyhole, roles: ShieldCheck, student: GraduationCap, attendance: ClipboardCheck,
  library: LibraryBig, exams: FileCheck2, assignments: NotebookPen, reports: NotebookPen, certificates: ScrollText };

export function WorkspaceIcon({ name = 'overview' }) {
  const Icon = icons[name] || ClipboardList;
  return <Icon size={19} strokeWidth={1.8} aria-hidden="true"/>;
}

export default function WorkspaceSidebar({ title, subtitle, monogram, onOverview, onLogout, children }) {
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
        <span className="workspace-brand-icon"><SchoolMark monogram={monogram}/></span>
        <span className="workspace-brand-copy"><strong title={title}>{title}</strong><span>{subtitle}</span></span>
      </button>
      <AppearanceButton/>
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
