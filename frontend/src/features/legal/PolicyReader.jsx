import React, { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, ArrowUpRight, CheckCircle2, ChevronDown, FileText, List, Printer, Search, ShieldCheck } from 'lucide-react';
import { SiteHeader, SiteFooter } from '../../shared/SiteFrame';
import { DocumentArt } from '../../shared/SchoolArt';

const version = 'June 27, 2025';
const textOf = node => React.Children.toArray(node).map(child =>
  typeof child === 'string' ? child : textOf(child.props?.children)).join(' ').toLowerCase();

export default function PolicyReader({ kind, sections }) {
  const privacy = kind === 'privacy';
  const title = privacy ? 'Privacy Policy' : 'Terms & Conditions';
  const [active, setActive] = useState(sections[0].id);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState(false);
  const [message, setMessage] = useState('');
  const progress = useRef(null);
  const index = React.useMemo(() => sections.map(item => ({
    ...item, text: item.title.toLowerCase() + ' ' + textOf(item.body)
  })), [sections]);
  const matches = index.filter(item => item.text.includes(query.trim().toLowerCase()));

  useLayoutEffect(() => {
    const nodes = sections.map(({id}) => document.getElementById(id));
    const end = document.getElementById('reading-end');
    const update = () => {
      if (!progress.current) return;
      const current = nodes.filter(node => node.getBoundingClientRect().top < 170).pop();
      const reached = end.getBoundingClientRect().top <= window.innerHeight;
      if (reached) setRead(true);
      setActive(reached ? nodes[nodes.length-1].id : (current || nodes[0]).id);
      const length = end.getBoundingClientRect().top + window.scrollY - window.innerHeight;
      progress.current.style.transform = `scaleX(${length <= 0 ? 1 : Math.max(0,Math.min(1,window.scrollY/length))})`;
    };
    const initial = nodes.find(node => node.id === window.location.hash.slice(1));
    if (initial) initial.scrollIntoView({ behavior:'instant' });
    else window.scrollTo({ top:0, behavior:'instant' });
    update();
    window.addEventListener('scroll',update,{ passive:true });
    window.addEventListener('resize',update);
    return () => { window.removeEventListener('scroll',update); window.removeEventListener('resize',update); };
  }, [sections]);

  const accept = () => {
    try {
      localStorage.setItem(kind + 'Accepted', JSON.stringify({ accepted:true, timestamp:new Date().toISOString(), version }));
      setMessage('Your acknowledgement was saved in this browser.');
    } catch { setMessage('Your browser could not save this acknowledgement. Check your storage settings.'); }
  };
  return <div className="ss-site public-page policy-page">
    <SiteHeader/>
    <div className="reading-progress" aria-hidden="true"><div ref={progress}/></div>
    <main className="ss-wrap policy-layout">
      <header className="policy-intro">
        <div>
          <p className="ss-kicker">{privacy ? <ShieldCheck size={17}/> : <FileText size={17}/>} Demo document</p>
          <h1>{title}</h1>
          <p>Sample dated {version} <span>·</span> {sections.length} sections</p>
        </div>
        <DocumentArt kind={kind}/>
      </header>
      <aside className="policy-index" data-open={open}>
        <strong>On this page</strong>
        <button className="index-toggle" type="button" aria-expanded={open} aria-controls="policy-navigation" onClick={() => setOpen(!open)}>
          <List size={18}/><span>{open ? 'Close contents' : 'On this page'}</span><ChevronDown size={17}/>
        </button>
        <div id="policy-navigation">
          <label><Search size={16}/><input type="search" aria-label="Search sections" placeholder="Search sections" value={query} onChange={event => setQuery(event.target.value)}/></label>
          <nav aria-label={title + ' contents'}>{matches.map(({ id, title, number }) =>
            <a href={'#'+id} key={id} aria-current={active === id ? 'location' : undefined} onClick={() => setOpen(false)}>
              <span>{String(number).padStart(2,'0')}</span>{title}
            </a>)}</nav>
          {!matches.length && <p role="status">No matching sections.</p>}
          <button type="button" onClick={() => window.print()}><Printer size={16}/> Print or save PDF</button>
        </div>
      </aside>
      <article className="policy-copy">
        <p className="demo-note">This sample is for the school demo. Confirm your school’s policies before sharing personal data.
          {privacy && <> Anyone with a certificate code can see the recipient’s name and the issuing school in the <Link to="/certificates/verify">public registry</Link>.</>}</p>
        {sections.map(({id, title, number, body}) => <section key={id} id={id} tabIndex={-1}>
          <h2><span>{String(number).padStart(2,'0')}</span>{title}</h2>{body}
        </section>)}
        <div id="reading-end"/>
        <div className="reading-actions">
          <p><CheckCircle2 size={17}/> {read ? 'Acknowledgements are stored only in this browser.' : 'Read to the end to enable acknowledgement.'}</p>
          <div><button className="ss-button ss-button-dark" disabled={!read} onClick={accept}>{privacy ? 'I Understand & Accept' : 'I Accept These Terms'}</button>
          <Link to={privacy ? '/terms' : '/privacy'}>{privacy ? 'Terms & Conditions' : 'Privacy Policy'} <ArrowUpRight size={16}/></Link></div>
          {message && <p role="status">{message}</p>}
        </div>
        <a className="read-top" href="#root"><ArrowUp size={16}/> Back to top</a>
      </article>
    </main>
    <SiteFooter/>
  </div>;
}
