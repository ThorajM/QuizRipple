import React, { useCallback, useEffect, useState } from 'react';
import WorkspaceTable from './WorkspaceTable';
import { schoolRequest } from '../schoolApi';
import ExamEditor from './ExamEditor';
import ExamAttempt from './ExamAttempt';
import ExamQuestionInput from './ExamQuestionInput';
import '../styles/Exams.css';

const when = value => new Date(value).toLocaleString();
function Pages({ data, busy, onPage }) {
  return data?.total > 0 && <div className="school-module-tabs">
    <button disabled={busy || data.page <= 1} onClick={() => onPage(data.page - 1)}>Previous page</button>
    <span>Page {data.page} of {data.totalPages}</span>
    <button disabled={busy || data.page >= data.totalPages} onClick={() => onPage(data.page + 1)}>Next page</button>
  </div>;
}

export default function ExamsWorkspace({ role, students = [], initialStudentId = '' }) {
  const staff = role === 'admin' || role === 'teacher';
  const [view, setView] = useState(role === 'parent' ? 'results' : 'papers');
  const [studentId, setStudentId] = useState(initialStudentId);
  const [setup, setSetup] = useState(null);
  const [response, setResponse] = useState(null);
  const [editor, setEditor] = useState(null);
  const [editorDirty, setEditorDirty] = useState(false);
  const [editorEpoch, setEditorEpoch] = useState(0);
  const [attempts, setAttempts] = useState(null);
  const [evaluation, setEvaluation] = useState(null);
  const [grades, setGrades] = useState({});
  const [instructions, setInstructions] = useState(null);
  const [active, setActive] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const path = `/api/exams/${view === 'results' ? 'results' : 'papers'}`;
  const requestKey = `${role}:${path}:${studentId}`;
  const data = response?.key === requestKey ? response.data : null;
  const load = useCallback(async (page = 1) => {
    if (role === 'parent' && !studentId) return;
    const query = new URLSearchParams({ page, ...(role === 'parent' ? { studentId } : {}) });
    const result = await schoolRequest(`${path}?${query}`);
    setResponse({ key: requestKey, data: result });
  }, [path, requestKey, role, studentId]);
  useEffect(() => {
    if (!staff) return;
    let cancelled = false;
    schoolRequest('/api/academics').then(result => { if (!cancelled) setSetup(result); })
      .catch(error => { if (!cancelled) setError(error.message); });
    return () => { cancelled = true; };
  }, [staff]);
  useEffect(() => {
    let cancelled = false;
    setResponse(null); setError(''); setMessage(''); setBusy(true);
    if (role === 'parent' && !studentId) { setBusy(false); return; }
    const query = new URLSearchParams({ page: 1, ...(role === 'parent' ? { studentId } : {}) });
    schoolRequest(`${path}?${query}`).then(result => { if (!cancelled) setResponse({ key: requestKey, data: result }); })
      .catch(error => { if (!cancelled) setError(error.message); }).finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  }, [path, requestKey, role, studentId]);
  const perform = async (action, success = '') => {
    setBusy(true); setError(''); setMessage('');
    try { await action(); setMessage(success); }
    catch (error) { setError(error.message); }
    finally { setBusy(false); }
  };
  const loadAttempts = async (paperId, page = 1) => setAttempts(await schoolRequest(`/api/exams/papers/${paperId}/attempts?page=${page}`));
  const openPaper = record => {
    if (editorDirty && !window.confirm('Discard the local paper edits and load this saved examination?')) return;
    perform(async () => {
    const detail = await schoolRequest(`/api/exams/papers/${record._id}`);
    setEditor(detail); setEvaluation(null); setAttempts(null);
    if (detail.record.status !== 'draft') await loadAttempts(record._id);
    });
  };
  const save = body => perform(async () => {
    const previous = editor?.record;
    const result = await schoolRequest(`/api/exams/papers${previous ? `/${previous._id}` : ''}`, { method: previous ? 'PATCH' : 'POST', body });
    setEditor({ record: result.record, editableQuestions: body.questions });
    setAttempts(null); setEvaluation(null);
    await load(data?.page || 1);
  }, 'Complete examination draft saved. Review the paper before publishing.');
  const paperAction = (action, record) => {
    if (!window.confirm(action === 'publish' ? 'Publish this examination? Its content, answer keys and schedule will be permanently locked.' :
      'Archive this draft or ended examination? Existing attempts and published results will be retained.')) return;
    perform(async () => {
      await schoolRequest(`/api/exams/papers/${record._id}/${action}`, { method: 'POST', body: { revision: record.__v } });
      setEditor(null); setAttempts(null); setEvaluation(null);
      await load(data?.page || 1);
    }, action === 'publish' ? 'Examination published for its scheduled window.' : 'Examination archived; history retained.');
  };
  const openAttempt = record => perform(async () => {
    const result = await schoolRequest(`/api/exams/papers/${editor.record._id}/attempts/${record._id}`);
    setEvaluation(result.record);
    setGrades(Object.fromEntries(editor.record.questions.filter(question => ['short-answer', 'long-answer'].includes(question.type)).map(question => {
      const detail = result.record.scoreDetails.find(detail => detail.questionId === question.id);
      return [question.id, { marks: detail?.awardedMarks ?? '', feedback: detail?.feedback || '' }];
    })));
  });
  const grade = event => {
    event.preventDefault();
    perform(async () => {
      const entries = Object.entries(grades).map(([questionId, grade]) => {
        if (grade.marks === '') throw new Error('Provide explicit marks, including zero, for every descriptive question.');
        return { questionId, marks: Number(grade.marks), feedback: grade.feedback };
      });
      const result = await schoolRequest(`/api/exams/papers/${editor.record._id}/attempts/${evaluation._id}/grade`,
        { method: 'POST', body: { revision: evaluation.__v, grades: entries } });
      setEvaluation(result.record); await loadAttempts(editor.record._id, attempts?.page || 1);
    }, 'Teacher evaluation saved. Publication is a separate action after the examination ends.');
  };
  const publishResult = () => {
    if (!window.confirm('Publish this evaluated result to the student and verified parents? Published evaluation cannot be edited.')) return;
    perform(async () => {
      const result = await schoolRequest(`/api/exams/papers/${editor.record._id}/attempts/${evaluation._id}/publish`,
        { method: 'POST', body: { revision: evaluation.__v } });
      setEvaluation(result.record); await loadAttempts(editor.record._id, attempts?.page || 1);
    }, 'Result published to the student and verified parents.');
  };
  return <section className="school-exams">
    <div className="school-module-tabs">
      {role !== 'parent' && <button className={view === 'papers' ? 'active' : ''} disabled={busy} onClick={() => setView('papers')}>Scheduled examinations</button>}
      {!staff && <button className={view === 'results' ? 'active' : ''} disabled={busy} onClick={() => setView('results')}>Published examination results</button>}
      <button disabled={busy} onClick={() => perform(() => load(data?.page || 1))}>Refresh examination register</button>
      {staff && <button disabled={busy} onClick={() => {
        if (editorDirty && !window.confirm('Discard local paper edits and start a blank examination draft?')) return;
        setEditor(null); setAttempts(null); setEvaluation(null); setEditorEpoch(value => value + 1);
      }}>New examination draft</button>}
    </div>
    {role === 'parent' && <label>Verified child<select disabled={busy} value={studentId} onChange={event => setStudentId(event.target.value)}>
      <option value="">Choose child</option>{students.map(student => <option key={student._id} value={student._id}>{student.name}</option>)}</select></label>}
    {error && <p className="school-message error" role="alert">{error}</p>}
    {message && <p className="school-message" role="status">{message}</p>}
    {busy && <p role="status">Loading or saving examination records...</p>}
    {staff && !setup && <p>Academic setup must load before editing. <button disabled={busy} onClick={() => perform(async () => setSetup(await schoolRequest('/api/academics')))}>Retry academic setup</button></p>}
    {staff && setup && <section className="school-panel">
      {!setup.classes.length && <p>Ask an administrator to create your academic classes and teaching assignment first.</p>}
      <ExamEditor key={editor ? `${editor.record._id}-${editor.record.__v}` : `new-${editorEpoch}`} record={editor?.record}
        editableQuestions={editor?.editableQuestions} setup={setup} busy={busy} onSave={save} onDirtyChange={setEditorDirty} />
      {editorDirty && <p role="status">Paper edits are local. Save the complete draft before publishing or leaving this editor.</p>}
      {editor && <div className="school-module-tabs">
        {editor.record.status === 'draft' && <button disabled={busy || editorDirty} onClick={() => paperAction('publish', editor.record)}>Publish reviewed paper</button>}
        {editor.record.status !== 'archived' && <button disabled={busy || editorDirty} onClick={() => paperAction('archive', editor.record)}>Archive draft or ended paper</button>}
        {editor.record.status !== 'draft' && <button disabled={busy} onClick={() => perform(() => loadAttempts(editor.record._id, attempts?.page || 1))}>Refresh attempt register</button>}
      </div>}
    </section>}
    {data && view === 'papers' && <section className="school-panel"><h2>Scheduled examination register</h2>
      {!!data.legacyCount && <p role="alert">{data.legacyCount} older unvalidated examination record(s) are retained but are not usable in this workflow. Review the original records and explicitly recreate validated papers.</p>}
      {data.records.length ? <WorkspaceTable label="Examination papers"><thead><tr><th>Paper</th><th>Class / subject</th><th>Window / duration</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>{data.records.map(record => <tr key={record._id}><td>{record.title}<br />{record.maximumMarks} marks; pass {record.passingMarks}</td>
          <td>{record.classId?.name} {record.sectionId?.name}<br />{record.subjectId?.name}</td>
          <td>{when(record.startAt)} - {when(record.endAt)}<br />{record.durationMinutes} minutes</td>
          <td>{record.status}{record.attempt && <><br />Attempt: {record.attempt.status}{record.attempt.resultPublishedAt && ' / result published'}</>}</td>
          <td>{staff ? <button disabled={busy} onClick={() => openPaper(record)}>Manage paper</button> : <button disabled={busy} onClick={() => {
            setInstructions(record); setError('');
          }}>{record.attempt ? 'Resume or review saved attempt' : 'Read instructions'}</button>}</td></tr>)}</tbody></WorkspaceTable> : <p>No examinations are available for this account.</p>}
      <Pages data={data} busy={busy} onPage={page => perform(() => load(page))} />
    </section>}
    {instructions && !staff && view === 'papers' && <section className="school-panel">
      <h2>{instructions.title}: instructions</h2><p className="school-long-text">{instructions.instructions || 'No additional instructions.'}</p>
      <p>{instructions.maximumMarks} marks; passing marks {instructions.passingMarks}. Duration: {instructions.durationMinutes} minutes, ending no later than {when(instructions.endAt)}.</p>
      <p>Starting fixes one persisted deadline. Saved answers are automatically finalized at expiry; descriptive questions require teacher marking. Results are private until publication.</p>
      <button disabled={busy} onClick={() => {
        if (!instructions.attempt && !window.confirm('Start this examination now? The server timer continues even if you close or refresh.')) return;
        setActive(instructions);
      }}>{instructions.attempt ? 'Open saved attempt' : 'Start examination now'}</button>
    </section>}
    {staff && editor && attempts && <section className="school-panel"><h2>{editor.record.title}: attempt register</h2>
      {attempts.records.length ? <WorkspaceTable label="Examination sittings"><thead><tr><th>Student</th><th>Status</th><th>Confirmed score</th><th>Action</th></tr></thead><tbody>
        {attempts.records.map(record => <tr key={record._id}><td>{record.snapshot.studentName}<br />{record.snapshot.studentEmail}</td>
          <td>{record.status}{record.resultPublishedAt ? ' / published' : ' / private'}</td>
          <td>{record.status === 'in-progress' ? 'Not finalized' : record.obtainedMarks === null ? `Objective marks: ${record.autoMarks}; descriptive evaluation pending` : `${record.obtainedMarks}/${record.snapshot.maximumMarks} (${record.percentage}%)`}</td>
          <td><button disabled={busy} onClick={() => openAttempt(record)}>Review saved responses</button></td></tr>)}</tbody></WorkspaceTable> : <p>No students have started this examination.</p>}
      <Pages data={attempts} busy={busy} onPage={page => perform(() => loadAttempts(editor.record._id, page))} />
    </section>}
    {staff && editor && evaluation && <section className="school-panel">
      <h2>Evaluate: {evaluation.snapshot.studentName}</h2><p>{evaluation.status}; {evaluation.resultPublishedAt ? `published ${when(evaluation.resultPublishedAt)}` : 'result not published'}.</p>
      <p>Objective questions are auto-graded. Enter whole marks for every descriptive question. Results may be published only after the examination window ends; published marks are immutable.</p>
      <form className="school-form" onSubmit={grade}>
        {editor.record.questions.map((question, index) => {
          const answer = evaluation.answers.find(answer => answer.questionId === question.id), detail = evaluation.scoreDetails.find(detail => detail.questionId === question.id);
          return <article className="exam-question" key={question.id}><h3>{index + 1}. {question.text} ({question.marks} marks)</h3>
            <ExamQuestionInput question={question} answer={answer && Object.hasOwn(answer, 'number') ? { numberText: String(answer.number) } : answer} disabled onChange={() => {}} />
            {grades[question.id] ? <fieldset disabled={busy || evaluation.status === 'in-progress' || !!evaluation.resultPublishedAt}>
              <label>Awarded marks for question {index + 1}<input type="number" min={0} max={question.marks} step={1} required value={grades[question.id].marks}
                onChange={event => setGrades(previous => ({ ...previous, [question.id]: { ...previous[question.id], marks: event.target.value } }))} /></label>
              <label>Feedback for question {index + 1}<textarea maxLength={2000} value={grades[question.id].feedback}
                onChange={event => setGrades(previous => ({ ...previous, [question.id]: { ...previous[question.id], feedback: event.target.value } }))} /></label>
            </fieldset> : <p>Automatic marks: {detail?.awardedMarks ?? 'not finalized'} / {question.marks}</p>}
            <details><summary>Private marking key / rubric</summary><pre>{JSON.stringify(question, null, 2)}</pre></details>
          </article>;
        })}
        {!!Object.keys(grades).length && <button className="school-primary" disabled={busy || evaluation.status === 'in-progress' || !!evaluation.resultPublishedAt}>Save teacher evaluation</button>}
      </form>
      <p>{evaluation.obtainedMarks === null ? 'Final total awaits descriptive evaluation.' : `Final total: ${evaluation.obtainedMarks}/${evaluation.snapshot.maximumMarks}; grade ${evaluation.grade}; ${evaluation.passed ? 'passed' : 'not passed'}.`}</p>
      <button disabled={busy || evaluation.status !== 'evaluated' || !!evaluation.resultPublishedAt} onClick={publishResult}>Publish evaluated result</button>
    </section>}
    {data && view === 'results' && <section className="school-panel"><h2>Published examination results</h2>
      {data.records.length ? data.records.map(record => <article className="exam-question" key={record._id}>
        <h3>{record.snapshot.title}</h3><p>{record.snapshot.studentName} / {record.snapshot.className} {record.snapshot.sectionName} / {record.snapshot.subjectName}</p>
        <p>{record.obtainedMarks}/{record.snapshot.maximumMarks} ({record.percentage}%), grade {record.grade}, {record.passed ? 'passed' : 'not passed'}. Published {when(record.resultPublishedAt)}.</p>
        <details><summary>Question marks and feedback</summary><ol>{record.scoreDetails.map(detail => <li key={detail.questionId}>
          {detail.awardedMarks}/{detail.maximumMarks} marks. {detail.feedback}</li>)}</ol></details>
      </article>) : <p>No examination results have been published for this student.</p>}
      <Pages data={data} busy={busy} onPage={page => perform(() => load(page))} />
      {!!data.summary.length && <><h3>Subject performance across all published examinations</h3><WorkspaceTable label="Examination subject results"><thead><tr><th>Subject</th><th>Examinations</th><th>Weighted total</th></tr></thead>
        <tbody>{data.summary.map(row => <tr key={row._id}><td>{row.subjectName}</td><td>{row.examinations}</td>
          <td>{row.obtainedMarks}/{row.maximumMarks} ({Math.round(row.obtainedMarks / row.maximumMarks * 10000) / 100}%)</td></tr>)}</tbody></WorkspaceTable></>}
    </section>}
    {active && <ExamAttempt paper={active} onClose={() => { setActive(null); setInstructions(null); perform(() => load(data?.page || 1)); }} />}
  </section>;
}
