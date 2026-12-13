import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Download, MapPin, Plus, X } from 'lucide-react';
import { schoolRequest } from '../../shared/schoolApi';
import { calendarFile, dateLabel, dueDates, orderEvents, schoolDay, shiftDate, shiftMonth } from './calendar';
import './SchoolCalendar.css';

const kinds = ['Event','Meeting','Deadline','Holiday'];
const endpoint = '/api/school/calendar';

export default function SchoolCalendar({ role, school, assignments = [], onAssignments, initialDate, onChange }) {
  const today = schoolDay(school?.timeZone);
  const start = /^(19|20|21)\d\d-\d\d-\d\d$/.test(initialDate) && Number.isFinite(Date.parse(initialDate)) ? initialDate : today;
  const [month, setMonth] = useState(start.slice(0,7));
  const [day, setDay] = useState(initialDate === start ? start : '');
  const [reload, setReload] = useState(0);
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(null);
  const [cancel, setCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const dialog = useRef(null);
  const admin = role === 'admin';
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    schoolRequest(endpoint + '?month=' + month, { signal:controller.signal })
      .then(result => { if (!controller.signal.aborted) setData({ ...result, month }); })
      .catch(err => { if (!controller.signal.aborted) setData({ error:err.message, month }); });
    return () => controller.abort();
  }, [month,reload]);
  useEffect(() => {
    if (draft && !dialog.current.open) dialog.current.showModal();
    if (!draft && dialog.current?.open) dialog.current.close();
  }, [draft]);

  const deadlines = React.useMemo(() => dueDates(assignments,school?.timeZone), [assignments,school?.timeZone]);
  const events = data?.month === month && data.events
    ? [...data.events, ...deadlines.filter(item => item.date.startsWith(month))].sort(orderEvents) : [];
  const visible = day ? events.filter(item => item.date === day) : events;
  const first = month + '-01';
  const days = new Date(Date.parse(shiftMonth(month,1) + '-01') - 86400000).getUTCDate();
  const offset = (new Date(first).getUTCDay() + 6) % 7;
  const monthTitle = dateLabel(first, { month:'long', year:'numeric' });
  const navigate = next => { setMonth(next); setDay(''); setNotice(''); };
  const edit = item => {
    setDraft(item || { kind:'Event', date:day || (today.startsWith(month) ? today : first), title:'', location:'', details:'' });
    setError(''); setCancel(false);
  };
  const field = key => ({ value:draft[key] || '', onChange:e => setDraft({ ...draft, [key]:e.target.value }) });
  const save = async event => {
    event.preventDefault();
    if (busy || (!cancel && !draft.title.trim())) { setError('Enter an event title.'); return; }
    setBusy(true); setError('');
    const { _id, __v, date, title, details, location, kind } = draft;
    try {
      await schoolRequest(endpoint + (_id ? '/' + _id : ''), {
        method:cancel ? 'DELETE' : _id ? 'PUT' : 'POST',
        body: cancel ? { revision:__v } : { title, date, details, location, kind, revision:__v }
      });
      navigate((cancel ? draft.originalDate || date : date).slice(0,7));
      setNotice(cancel ? 'Event removed from the school calendar.' : 'Event saved to the school calendar.');
      setDraft(null); setReload(value => value + 1);
      onChange?.();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const download = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([calendarFile(events)], { type:'text/calendar;charset=utf-8' }));
    link.download = 'school-' + month + '.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),1000);
  };
  return <section className="school-calendar">
    <header className="calendar-toolbar">
      <button aria-label="Previous month" disabled={month === '1900-01'} onClick={() => navigate(shiftMonth(month,-1))}><ChevronLeft/></button>
      <h2>{monthTitle}</h2>
      <button aria-label="Next month" disabled={month === '2199-12'} onClick={() => navigate(shiftMonth(month,1))}><ChevronRight/></button>
      <button onClick={() => { navigate(today.slice(0,7)); setDay(today); }}>Today</button>
      <div>
        <button onClick={download} disabled={!events.length}><Download/>Export month</button>
        {admin && <button className="school-primary" onClick={() => edit()}><Plus/>Add event</button>}
      </div>
    </header>
    {notice && <p role="status" className="school-message">{notice}</p>}
    {data?.error && <p role="alert" className="school-message error">{data.error} <button onClick={() => setReload(value => value + 1)}>Refresh calendar</button></p>}
    <div className="calendar-layout">
      <section className="school-panel month-panel">
        <div className="month-grid">
          {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(label => <span key={label}>{label}</span>)}
          {Array.from({length:days}, (_,index) => {
            const date = shiftDate(first,index);
            const items = events.filter(item => item.date === date);
            return <button key={date} style={index === 0 ? { gridColumnStart:offset + 1 } : {}}
              aria-current={date === today ? 'date' : undefined} aria-pressed={day === date}
              aria-label={dateLabel(date) + ', ' + items.length + ' events'} onClick={() => setDay(day === date ? '' : date)}>
              <span>{index + 1}</span><div>{items.slice(0,3).map(item => <i key={item._id} data-kind={item.kind}/>)}</div>
            </button>;
          })}
        </div>
        <div className="month-key">{kinds.map(kind => <span key={kind}><i data-kind={kind}/>{kind}</span>)}</div>
      </section>
      <section className="school-panel month-events">
        <header><h2>{day ? dateLabel(day) : 'This month'}</h2>{day && <button onClick={() => setDay('')}>All dates</button>}</header>
        {!data || data.month !== month ? <p role="status">Loading events…</p> : !data.error && !visible.length ?
          <div className="date-empty"><CalendarDays/><p>No events scheduled {day ? 'on this date' : 'this month'}.</p></div> :
          visible.map(item => <article key={item._id}>
            <div className="event-date">{dateLabel(item.date,{ weekday:'short', day:'numeric',month:'short' })}<i data-kind={item.kind}/>{item.kind}</div>
            <h3>{item.title}</h3>
            {item.location && <p><MapPin size={14}/> {item.location}</p>}
            {item.details && <p>{item.details}</p>}
            {item.dueAt ? <button onClick={onAssignments}>{role === 'student' ? 'Open My Tests' : 'View assignments'}</button> :
              admin && <button onClick={() => edit({ ...item, originalDate:item.date })}>Edit event</button>}
          </article>)}
      </section>
    </div>
    {admin && <dialog className="event-dialog" ref={dialog} aria-labelledby="event-title" onCancel={e => { e.preventDefault(); if (!busy) setDraft(null); }}>
      {draft && <form onSubmit={save} className="school-form">
        <header><h2 id="event-title">{cancel ? 'Remove event?' : draft._id ? 'Edit event' : 'Add event'}</h2>
          <button type="button" aria-label="Close editor" disabled={busy} onClick={() => setDraft(null)}><X size={18}/></button></header>
        {cancel ? <p>This removes the event from every school member’s calendar. Previously exported copies stay on their devices.</p> : <>
          <p>All-day event visible to everyone at {school.name}.</p>
          <label>Event title<input required maxLength={120} {...field('title')}/></label>
          <label>Date<input type="date" required min="1900-01-01" max="2199-12-31" {...field('date')}/></label>
          <label>Category<select {...field('kind')}>{kinds.map(kind => <option key={kind}>{kind}</option>)}</select></label>
          <label>Location (optional)<input maxLength={120} {...field('location')}/></label>
          <label>Details (optional)<textarea maxLength={1000} {...field('details')}/></label>
        </>}
        {error && <p role="alert" className="school-message error">{error}</p>}
        <footer>
          {draft._id && <button type="button" disabled={busy} onClick={() => setCancel(!cancel)}>{cancel ? 'Keep event' : 'Remove event'}</button>}
          <button className="school-primary" disabled={busy}>{busy ? 'Saving…' : cancel ? 'Confirm removal' : 'Save event'}</button>
        </footer>
      </form>}
    </dialog>}
  </section>;
}
