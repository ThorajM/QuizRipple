import React from 'react';
import WorkspaceTable from '../../shared/WorkspaceTable';

export const examDate = value => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

export function examAvailability(record, now) {
  if (record.status === 'draft') return 'draft';
  if (record.status === 'archived') return 'archived';
  if (record.status === 'closed' || now >= Date.parse(record.endAt)) return 'ended';
  return now < Date.parse(record.startAt) ? 'scheduled' : 'open';
}

const states = {
  draft: 'Draft', archived: 'Archived', ended: 'Ended', scheduled: 'Scheduled', open: 'Open now',
  'in-progress': 'In progress', submitted: 'Awaiting marking', evaluated: 'Ready to publish',
  unpublished: 'Result pending', published: 'Result published', passed: 'Passed', review: 'Below pass mark'
};

export function ExamStatus({ state }) {
  return <span className="exam-status" data-state={state}>{states[state]}</span>;
}

export function ExamFacts({ record, compact = false }) {
  return <dl className={`exam-facts${compact ? ' exam-facts-compact' : ''}`}>
    <div><dt>Opens</dt><dd>{examDate(record.startAt)}</dd></div>
    <div><dt>Closes</dt><dd>{examDate(record.endAt)}</dd></div>
    <div><dt>Time allowed</dt><dd>{record.durationMinutes} min</dd></div>
    <div><dt>Marks</dt><dd>{record.maximumMarks} total · {record.passingMarks} to pass</dd></div>
  </dl>;
}

export function ExamPaperCard({ record, staff, busy, now, onOpen }) {
  const availability = examAvailability(record, now);
  const attempt = record.attempt;
  const ongoing = attempt?.status === 'in-progress' && now < Date.parse(attempt.expiresAt);
  const status = staff || !attempt ? availability : attempt.resultPublishedAt ? 'published' : ongoing ? 'in-progress' : 'unpublished';
  const action = staff ? availability === 'draft' ? 'Edit draft' : 'Manage examination'
    : ongoing ? 'Resume examination' : attempt ? 'Review submission' : availability === 'open' ? 'Read instructions' : 'View details';
  return <article className="exam-card">
    <div className="exam-card-top">
      <p>{[record.subjectId?.name, [record.classId?.name, record.sectionId?.name].filter(Boolean).join(' · ')].filter(Boolean).join(' / ')}</p>
      <ExamStatus state={status} />
    </div>
    <h3>{record.title}</h3>
    <ExamFacts record={record} compact />
    <div className="exam-card-actions">
      <button className={!staff && (ongoing || (availability === 'open' && !attempt)) ? 'school-primary' : undefined}
        disabled={busy} onClick={() => onOpen(record)}>{action}<span aria-hidden="true"> →</span></button>
    </div>
  </article>;
}

export function ExamResults({ data }) {
  return <>
    {data.records.length ? <div className="exam-card-grid">{data.records.map(record => <article className="exam-card exam-result" key={record._id}>
      <div className="exam-card-top"><p>{record.snapshot.subjectName} · {[record.snapshot.className, record.snapshot.sectionName].filter(Boolean).join(' ')}</p>
        <ExamStatus state={record.passed ? 'passed' : 'review'} /></div>
      <h3>{record.snapshot.title}</h3>
      <p className="exam-muted">{record.snapshot.studentName} · Published {examDate(record.resultPublishedAt)}</p>
      <dl className="exam-score"><div><dt>Marks</dt><dd>{record.obtainedMarks}<span> / {record.snapshot.maximumMarks}</span></dd></div>
        <div><dt>Percentage</dt><dd>{record.percentage}%</dd></div><div><dt>Grade</dt><dd>{record.grade}</dd></div></dl>
      <details className="exam-disclosure"><summary>Question marks and feedback</summary>
        <ol className="exam-feedback">{record.scoreDetails.map((detail, index) => <li key={detail.questionId}>
          <strong>Question {index + 1}</strong><span>{detail.awardedMarks} / {detail.maximumMarks} marks</span>
          {detail.feedback && <p className="school-long-text">{detail.feedback}</p>}
        </li>)}</ol>
      </details>
    </article>)}</div> : <div className="exam-empty"><h3>No published results yet</h3>
      <p>No examination results have been published for this student.</p></div>}
    {!!data.summary.length && <section className="school-panel exam-subject-results"><h3>Subject performance</h3>
      <WorkspaceTable label="Examination subject results"><thead><tr><th>Subject</th><th>Examinations</th><th>Weighted total</th></tr></thead>
        <tbody>{data.summary.map(row => <tr key={row._id}><td>{row.subjectName}</td><td>{row.examinations}</td>
          <td>{row.obtainedMarks}/{row.maximumMarks} ({Math.round(row.obtainedMarks / row.maximumMarks * 10000) / 100}%)</td></tr>)}</tbody></WorkspaceTable>
    </section>}
  </>;
}
