import React, { useState, useEffect } from 'react';
import { Printer, BookOpen, RefreshCw } from 'lucide-react';
import { schoolRequest } from '../../shared/schoolApi';
import { dateLabel, schoolDay, shiftDate } from '../calendar/calendar';
import './ReportCard.css';

const endpoint = '/api/school/report-card';
const labels = { present:'Present', late:'Late', 'half-day':'Half day', leave:'On leave', absent:'Absent' };
function Marks({ records, exam, timeZone }) {
  const date = new Intl.DateTimeFormat('en-GB', { day:'numeric', month:'short', year:'numeric', timeZone });
  const total = records.reduce((sum, row) => sum + (exam ? row.snapshot.maximumMarks : row.totalPoints || 0),0);
  const earned = records.reduce((sum, row) => sum + (exam ? row.obtainedMarks : row.earnedPoints || 0),0);
  return <section className="marks-block">
    <header>
      <h3>{exam ? 'Published examinations' : 'Submitted assessments'}</h3>
      {total > 0 && <strong>{earned} / {total} · {(100 * earned / total).toFixed(1)}%</strong>}
    </header>
    {!records.length ? <p>No {exam ? 'published exams' : 'submitted assessments'} in this period.</p> :
      <table><thead><tr><th>Subject & paper</th><th>Submitted</th><th>Score</th><th>{exam ? 'Grade' : 'Outcome'}</th></tr></thead>
        <tbody>{records.map(row => <tr key={row._id}>
          <td><strong>{exam ? row.snapshot.subjectName : row.quizId?.subject}</strong><span>{exam ? row.snapshot.title : row.quizId?.title || 'Assessment'}</span></td>
          <td data-label="Submitted">{date.format(new Date(row.submittedAt))}</td>
          <td data-label="Score">{exam ? row.obtainedMarks + ' / ' + row.snapshot.maximumMarks : row.totalPoints ? row.earnedPoints + ' / ' + row.totalPoints : row.percentage + '%'}</td>
          <td data-label={exam ? 'Grade' : 'Outcome'}>{exam ? row.grade : row.passed ? 'Passed' : 'Review'}</td>
        </tr>)}</tbody>
      </table>}
  </section>;
}

export default function ReportCard({ role, school, initialStudentId = '' }) {
  const staff = role === 'admin' || role === 'teacher';
  const [people, setPeople] = useState(null);
  const [studentId, setStudentId] = useState(initialStudentId);
  const [to, setTo] = useState(() => schoolDay(school?.timeZone));
  const [from, setFrom] = useState(() => shiftDate(to,-89));
  const [refresh, setRefresh] = useState(0);
  const [response, setResponse] = useState(null);
  const [search, setSearch] = useState('');
  const query = new URLSearchParams({ studentId, from, to }).toString();
  const invalid = !from || !to || from.length !== 10 || to.length !== 10 || from < '1900-01-01' ||
    to > '2199-12-31' || from > to || shiftDate(from,365) < to;
  const ready = !invalid && (role === 'student' || !!studentId);

  useEffect(() => {
    if (!staff) return;
    const controller = new AbortController();
    schoolRequest(endpoint + '/students', { signal:controller.signal })
      .then(data => { if (!controller.signal.aborted) setPeople(data); })
      .catch(error => { if (!controller.signal.aborted) setPeople({ error:error.message }); });
    return () => controller.abort();
  }, [staff, refresh]);

  useEffect(() => {
    setResponse(null);
    if (!ready) return;
    const controller = new AbortController();
    schoolRequest(endpoint + '?' + query, { signal:controller.signal })
      .then(report => { if (!controller.signal.aborted) setResponse({ query, report }); })
      .catch(error => { if (!controller.signal.aborted) setResponse({ query, error:error.message }); });
    return () => controller.abort();
  }, [query, ready, refresh]);

  const result = ready && response?.query === query ? response : null;
  const report = result?.report;
  const students = people?.students?.filter(item => [item.name,item.email,item.className].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const error = people?.error || result?.error;
  return <div className="report-workspace">
    <div className="school-panel school-form report-filters">
      {staff && <><label>Find student<input type="search" placeholder="Name, email or class" value={search} onChange={e => { setSearch(e.target.value); setStudentId(''); }}/></label>
        <label>Student<select value={studentId} onChange={e => setStudentId(e.target.value)}>
          <option value="">{!people ? 'Loading…' : students?.length ? 'Choose a student' : 'No matches'}</option>
          {students?.map(item => <option key={item._id} value={item._id}>{item.name} · {item.className} · {item.email}</option>)}
        </select></label></>}
      <label>From<input type="date" required min="1900-01-01" max="2199-12-31" value={from} onChange={e => setFrom(e.target.value)}/></label>
      <label>Through<input type="date" required min="1900-01-01" max="2199-12-31" value={to} onChange={e => setTo(e.target.value)}/></label>
      <div><button type="button" aria-label="Refresh report" onClick={() => setRefresh(value => value + 1)}><RefreshCw size={16}/></button>
        <button type="button" className="school-primary" disabled={!report || !!error} onClick={() => window.print()}><Printer size={16}/>Print / Save PDF</button></div>
    </div>
    {invalid ? <p role="alert" className="school-message error">Select up to 366 consecutive days, starting with the earlier date.</p> :
      error ? <p className="school-message error" role="alert">{error} <button onClick={() => setRefresh(value => value + 1)}>Try again</button></p> :
      !report ? <div className="school-panel report-placeholder" role="status"><BookOpen/>{ready ? 'Loading report…' : 'Choose a student to view their report card.'}</div> :
      <article className="report-sheet">
        <header><div><p>{report.school.name}</p><h2>Student report card</h2></div><span>{dateLabel(report.from)} – {dateLabel(report.to)}</span></header>
        <div className="report-name"><strong>{report.student.name}</strong><span>{report.student.className && 'Current class · ' + report.student.className}</span></div>
        <h3>Attendance</h3>
        <dl>{Object.entries(labels).map(([id,label]) => <div key={id}><dt>{label}</dt><dd>{report.attendance[id]}</dd></div>)}</dl>
        <Marks records={report.exams} exam timeZone={report.school.timeZone}/>
        <Marks records={report.assessments} timeZone={report.school.timeZone}/>
        <footer>Includes submitted work by submission date in {report.school.timeZone} and recorded attendance only. Percentages use total earned points divided by available points. Exams appear after results are published.</footer>
      </article>}
  </div>;
}
