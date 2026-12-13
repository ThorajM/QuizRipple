import React, { useEffect, useRef, useState } from 'react';
import { Search, Bell, X, ChevronRight } from 'lucide-react';
import { WorkspaceIcon } from './WorkspaceSidebar';

export default function WorkspaceTools({ user, navigation, setTab, tab }) {
  const dialog = useRef(null);
  const [search, setSearch] = useState('');
  const links = navigation.flatMap(group => group.items);
  const matches = links.filter(([,label]) => label.toLowerCase().includes(search.trim().toLowerCase()));
  const open = () => { setSearch(''); dialog.current.showModal(); };
  useEffect(() => {
    const keyboard = e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !document.querySelector('[aria-modal=true]')) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  }, []);
  const go = id => { dialog.current.close(); setTab(id); };
  return <div className="workspace-tools">
    <h1>{tab === 'overview' ? 'Dashboard' : links.find(([id]) => tab === id)?.[1]}</h1>
    <button className="tools-find" aria-label="Search workspace" onClick={open}><Search size={18}/><span>Find a page</span><kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd></button>
    <button aria-label="Open notices" onClick={() => setTab('announcements')}><Bell size={19}/></button>
    <button className="tools-account" aria-label="Open account security" onClick={() => setTab('account')}>
      <span className="workspace-avatar">{user.name.split(' ').slice(0,2).map(part => part[0]).join('').toUpperCase()}</span>
      <span className="school-user"><strong>{user.name}</strong><span>{user.staffAccess?.title || (user.role === 'admin' ? 'Administrator' : user.role)}</span></span>
    </button>
    <dialog ref={dialog} aria-label="Search workspace" className="workspace-dialog">
      <div><Search size={18}/><input autoFocus type="search" placeholder="Find a page" aria-label="Find a page" value={search}
        onChange={e => setSearch(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && matches.length) { e.preventDefault(); go(matches[0][0]); } }}/>
        <button aria-label="Close search" onClick={() => dialog.current.close()}><X size={19}/></button></div>
      {matches.map(([id,label,icon]) => <button key={id} onClick={() => go(id)}><WorkspaceIcon name={icon}/>{label}<ChevronRight size={16}/></button>)}
      {!matches.length && <p>No matching pages.</p>}
    </dialog>
  </div>;
}
