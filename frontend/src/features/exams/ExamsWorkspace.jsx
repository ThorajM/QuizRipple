import React, { useCallback, useEffect, useRef, useState } from 'react';
import WorkspaceTable from '../../shared/WorkspaceTable';
import { schoolRequest } from '../../shared/schoolApi';
import ExamEditor from './ExamEditor';
import ExamAttempt from './ExamAttempt';
import ExamQuestionInput from './ExamQuestionInput';
import ExamMarkingKey from './ExamMarkingKey';
import { ExamFacts, ExamPaperCard, ExamResults, ExamStatus, examAvailability, examDate } from './ExamRegister';
import './Exams.css';

function Pages({ data, busy, onPage }) {
  return data?.totalPages > 1 && <nav className="exam-pages" aria-label="Examination pages">
    <button disabled={busy || data.page <= 1} onClick={() => onPage(data.page - 1)}>Previous page</button>
    <span>Page {data.page} of {data.totalPages}</span>
    <button disabled={busy || data.page >= data.totalPages} onClick={() => onPage(data.page + 1)}>Next page</button>
  </nav>;
}

export default function ExamsWorkspace({ schoolWide = false, role, students = [], initialStudentId = '' }) {
  const staff = role === 'admin' || role === 'teacher';
  const [view, setView] = useState(role === 'parent' ? 'results' : 'papers');
  const [screen, setScreen] = useState('register');
  const [studentId, setStudentId] = useState(initialStudentId);
  const [setup, setSetup] = useState(null);
  const [setupError, setSetupError] = useState('');
  const [response, setResponse] = useState(null);
  const [editor, setEditor] = useState(null);
  const [editorDirty, setEditorDirty] = useState(false);
  const [attempts, setAttempts] = useState(null);
  const [evaluation, setEvaluation] = useState(null);
  const [grades, setGrades] = useState({});
  const [gradesDirty, setGradesDirty] = useState(false);
  const [instructions, setInstructions] = useState(null);
  const [active, setActive] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [clock, setClock] = useState(Date.now);
  const heading = useRef(null);
  const feedback = useRef(null);
  const currentScreen = `${view}:${screen}`;
  const previousScreen = useRef(currentScreen);
  const path = `/api/exams/${view === 'results' ? 'results' : 'papers'}`;
  const requestKey = `${role}:${path}:${studentId}`;
  const data = response?.key === requestKey ? response.data : null;
  const receivedAt = response?.receivedAt;
  const now = data?.serverTime ? Date.parse(data.serverTime) + Math.max(0, clock - receivedAt) : clock;
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (previousScreen.current === currentScreen) return;
    previousScreen.current = currentScreen;
    heading.current?.focus();
  }, [currentScreen]);
  useEffect(() => {
    if (error || message) feedback.current?.scrollIntoView?.({ block: 'nearest' });
  }, [error, message]);
  useEffect(() => {
    if (!editorDirty && !gradesDirty) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [editorDirty, gradesDirty]);

  const load = useCallback(async (page = 1) => {
    if (role === 'parent' && !studentId) return;
    const query = new URLSearchParams({ page, ...(role === 'parent' ? { studentId } : {}) });
    const result = await schoolRequest(`${path}?${query}`);
    setResponse({ key: requestKey, data: result, receivedAt: Date.now() });
  }, [path, requestKey, role, studentId]);
  useEffect(() => {
    if (!staff) return;
    let cancelled = false;
    schoolRequest(schoolWide ? '/api/academics?scope=examinations' : '/api/academics').then(result => { if (!cancelled) setSetup(result); })
      .catch(error => { if (!cancelled) setSetupError(error.message); });
    return () => { cancelled = true; };
  }, [staff, schoolWide]);
  useEffect(() => {
    let cancelled = false;
    setResponse(null); setError(''); setMessage(''); setBusy(true);
    if (role === 'parent' && !studentId) { setBusy(false); return; }
    const query = new URLSearchParams({ page: 1, ...(role === 'parent' ? { studentId } : {}) });
    schoolRequest(`${path}?${query}`).then(result => { if (!cancelled) setResponse({ key: requestKey, data: result, receivedAt: Date.now() }); })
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
  const openPaper = record => perform(async () => {
    const detail = await schoolRequest(`/api/exams/papers/${record._id}`);
    setEditor(detail); setEvaluation(null); setAttempts(null);
    setScreen(detail.record.status === 'draft' ? 'editor' : 'attempts');
    if (detail.record.status !== 'draft') await loadAttempts(record._id);
  });
  const returnToRegister = () => {
    if (editorDirty && !window.confirm('Discard the unsaved examination draft changes?')) return;
    setEditor(null); setAttempts(null); setEvaluation(null); setInstructions(null);
    setEditorDirty(false); setError(''); setMessage(''); setScreen('register');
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
      const result = await schoolRequest(`/api/exams/papers/${record._id}/${action}`, { method: 'POST', body: { revision: record.__v } });
      setEditor(action === 'publish' ? { ...editor, record: result.record } : null);
      setAttempts(null); setEvaluation(null); setScreen(action === 'publish' ? 'attempts' : 'register');
      await load(data?.page || 1);
      if (action === 'publish') await loadAttempts(record._id);
    }, action === 'publish' ? 'Examination published for its scheduled window.' : 'Examination archived; history retained.');
  };
  const openAttempt = record => perform(async () => {
    const result = await schoolRequest(`/api/exams/papers/${editor.record._id}/attempts/${record._id}`);
    setEvaluation(result.record);
    setGradesDirty(false); setScreen('evaluation');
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
      setEvaluation(result.record); setGradesDirty(false); await loadAttempts(editor.record._id, attempts?.page || 1);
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
  const selectedPaper = editor?.record;
  const windowEnded = selectedPaper && now >= Date.parse(selectedPaper.endAt);
  const canMark = evaluation && evaluation.status !== 'in-progress' && !evaluation.resultPublishedAt;
  const canArchive = selectedPaper && selectedPaper.status !== 'archived' && (selectedPaper.status === 'draft' || windowEnded);
  const showPaper = screen === 'editor' || screen === 'paper';
  const openStudentPaper = record => {
    setError('');
    if (record.attempt) setActive(record);
    else { setInstructions(record); setScreen('instructions'); }
  };
  const backToSubmissions = () => {
    if (gradesDirty && !window.confirm('Discard the unsaved marks and feedback?')) return;
    setEvaluation(null); setGradesDirty(false); setError(''); setMessage(''); setScreen('attempts');
  };
  const updateGrade = (questionId, field, value) => {
    setGradesDirty(true);
    setGrades(previous => ({ ...previous, [questionId]: { ...previous[questionId], [field]: value } }));
  };

  return <section className="school-exams exam-workspace">
    <div ref={feedback} className="exam-alerts">
      {error && <p className="school-message error" role="alert">{error}</p>}
      {message && <p className="school-message" role="status">{message}</p>}
    </div>

    {screen === 'register' && <>
      {role === 'student' && <nav className="exam-tabs" aria-label="Examination views">
        <button aria-pressed={view === 'papers'} disabled={busy} onClick={() => setView('papers')}>Scheduled examinations</button>
        <button aria-pressed={view === 'results'} disabled={busy} onClick={() => setView('results')}>Published examination results</button>
      </nav>}
      <header className="exam-heading">
        <div><h2 tabIndex={-1} ref={heading}>{view === 'results' ? 'Published results' : staff ? 'Exam register' : 'Your examination schedule'}</h2>
          {view === 'papers' && <p>{staff ? 'Create papers, manage scheduled exams, and mark student submissions.' : 'Check when an exam opens and how much time you’ll have.'}</p>}
        </div>
        <div className="exam-actions">
          {role === 'parent' && (students.length > 1 || !initialStudentId) && <label>Verified child
            <select disabled={busy} value={studentId} onChange={event => setStudentId(event.target.value)}>
              <option value="">Choose child</option>{students.map(student => <option key={student._id} value={student._id}>{student.name}</option>)}
            </select>
          </label>}
          <button disabled={busy || (role === 'parent' && !studentId)} onClick={() => perform(() => load(data?.page || 1))}>Refresh {view === 'results' ? 'results' : 'exams'}</button>
          {staff && <button className="school-primary" disabled={busy} onClick={() => { setMessage(''); setError(''); setScreen('editor'); }}>New examination draft</button>}
        </div>
      </header>
      {busy && <p className="exam-muted" role="status">Loading examination records…</p>}
      {!studentId && role === 'parent' && <p className="exam-muted">Choose a child to see their published results.</p>}
      {data && view === 'papers' && <>
        {!!data.legacyCount && <p className="school-message" role="status">{data.legacyCount} older examination records need review and recreation before they can be used here.</p>}
        {data.records.length ? <div className="exam-card-grid">{data.records.map(record => <ExamPaperCard key={record._id}
          record={record} staff={staff} busy={busy} now={now} onOpen={staff ? openPaper : openStudentPaper} />)}</div>
          : <div className="exam-empty"><h3>{staff ? 'No examination papers yet' : 'No scheduled examinations'}</h3>
            <p>{staff ? 'Start a draft to set the class, schedule and questions for your first paper.' : 'Your exams will appear here when your school publishes the schedule.'}</p></div>}
      </>}
      {data && view === 'results' && <ExamResults data={data} />}
      <Pages data={data} busy={busy} onPage={page => perform(() => load(page))} />
    </>}

    {screen === 'instructions' && instructions && <section className="school-panel exam-detail">
      <button className="exam-back" disabled={busy} onClick={returnToRegister}><span aria-hidden="true">← </span>Back to exams</button>
      <header className="exam-heading">
        <div><h2 ref={heading} tabIndex={-1}>{instructions.title}</h2><p>Examination instructions</p></div>
        <ExamStatus state={examAvailability(instructions, now)} />
      </header>
      <ExamFacts record={instructions} />
      {instructions.instructions && <p className="exam-instructions school-long-text">{instructions.instructions}</p>}
      <div className="exam-guidance"><h3>Before you start</h3>
        <ul><li>The timer keeps running if you close or refresh the page.</li>
          <li>Answers save as you work. At the deadline, your confirmed answers are submitted automatically.</li></ul>
      </div>
      <div className="exam-detail-footer">
        {examAvailability(instructions, now) !== 'open' && <p>{now < Date.parse(instructions.startAt)
          ? 'You can start on ' + examDate(instructions.startAt) + '.' : 'The examination window has closed.'}</p>}
        <button className="school-primary" disabled={busy || examAvailability(instructions, now) !== 'open'} onClick={() => {
          if (window.confirm('Start this examination now? Your timer will keep running if you close or refresh the page.')) setActive(instructions);
        }}>Start examination now</button>
      </div>
    </section>}

    {staff && screen !== 'register' && <section className="exam-staff">
      <header className="exam-heading exam-staff-heading">
        <div>
          <button className="exam-back" disabled={busy} onClick={screen === 'evaluation' ? backToSubmissions : returnToRegister}>
            <span aria-hidden="true">← </span>{screen === 'evaluation' ? 'Back to submissions' : 'Back to exam register'}
          </button>
          <h2 ref={heading} tabIndex={-1}>{screen === 'evaluation' ? evaluation.snapshot.studentName : selectedPaper?.title || 'New examination draft'}</h2>
          {screen === 'evaluation' && <p>{selectedPaper.title} · {evaluation.snapshot.studentEmail}</p>}
          {screen === 'editor' && <p>{editorDirty ? 'Draft has unsaved changes.' : 'Set the exam window, add questions, and save your draft before publishing.'}</p>}
        </div>
        {selectedPaper && <ExamStatus state={screen === 'evaluation'
          ? evaluation.resultPublishedAt ? 'published' : evaluation.status : examAvailability(selectedPaper, now)} />}
      </header>

      {selectedPaper && ['attempts', 'paper'].includes(screen) && <nav className="exam-tabs" aria-label="Manage examination">
        <button aria-pressed={screen === 'attempts'} disabled={busy} onClick={() => setScreen('attempts')}>Student submissions</button>
        <button aria-pressed={screen === 'paper'} disabled={busy} onClick={() => setScreen('paper')}>Paper and schedule</button>
      </nav>}

      {showPaper && <>
        {!setup && <section className="exam-empty">
          {setupError ? <><p role="alert">{setupError}</p><button disabled={busy} onClick={() => perform(async () => {
            setSetup(await schoolRequest(schoolWide ? '/api/academics?scope=examinations' : '/api/academics')); setSetupError('');
          })}>Retry academic setup</button></> : <p role="status">Loading academic setup…</p>}
        </section>}
        {setup && <>
          {screen === 'editor' && !setup.classes.length && <p className="school-message" role="status">
            {role === 'admin' ? 'Add a class and subject in Academic setup to create an examination.' : 'Ask an administrator to assign you a class and subject before creating an examination.'}
          </p>}
          <ExamEditor key={selectedPaper ? selectedPaper._id + '-' + selectedPaper.__v : 'new'} record={selectedPaper}
            editableQuestions={editor?.editableQuestions} setup={setup} busy={busy} onSave={save} onDirtyChange={setEditorDirty} />
          {selectedPaper && <div className="exam-detail-footer school-panel">
            {selectedPaper.status === 'draft' && <div>
              <h3>Publish this paper</h3>
              <p>{editorDirty ? 'Save your changes to enable publishing.' : windowEnded ? 'Update and save the examination window to enable publishing.' : 'Publishing locks the paper and makes the schedule visible to students.'}</p>
            </div>}
            <div className="exam-actions">
              {canArchive && <button disabled={busy || editorDirty} onClick={() => paperAction('archive', selectedPaper)}>Archive {selectedPaper.status === 'draft' ? 'draft' : 'examination'}</button>}
              {selectedPaper.status === 'draft' && <button className="school-primary" disabled={busy || editorDirty || windowEnded}
                onClick={() => paperAction('publish', selectedPaper)}>Publish reviewed paper</button>}
            </div>
          </div>}
        </>}
      </>}

      {screen === 'attempts' && <section className="school-panel exam-submissions">
        <header className="exam-heading">
          <div><h3>Student submissions</h3><p>{attempts ? attempts.total + (attempts.total === 1 ? ' attempt' : ' attempts') : 'Review, mark, and publish student results.'}</p></div>
          <button disabled={busy} onClick={() => perform(() => loadAttempts(selectedPaper._id, attempts?.page || 1))}>Refresh submissions</button>
        </header>
        {attempts?.records.length ? <WorkspaceTable label="Examination sittings"><thead><tr><th>Student</th><th>Status</th><th>Marks</th><th>Action</th></tr></thead><tbody>
          {attempts.records.map(record => <tr key={record._id}><td><strong>{record.snapshot.studentName}</strong><br />{record.snapshot.studentEmail}</td>
            <td><ExamStatus state={record.resultPublishedAt ? 'published' : record.status} /></td>
            <td>{record.status === 'in-progress' ? '—' : record.obtainedMarks === null ? record.autoMarks + ' objective marks' : record.obtainedMarks + ' / ' + record.snapshot.maximumMarks + ' (' + record.percentage + '%)'}</td>
            <td><button disabled={busy} onClick={() => openAttempt(record)}>{record.status === 'submitted' ? 'Mark responses' : 'Review saved responses'}</button></td></tr>)}</tbody></WorkspaceTable>
          : attempts ? <div className="exam-empty"><h3>No attempts yet</h3><p>Students appear here when they start the examination.</p></div>
            : busy && <p role="status">Loading submissions…</p>}
        <Pages data={attempts} busy={busy} onPage={page => perform(() => loadAttempts(selectedPaper._id, page))} />
      </section>}

      {screen === 'evaluation' && <section className="school-panel exam-evaluation">
        <div className="exam-evaluation-banner">
          <div><h3>{evaluation.obtainedMarks === null ? 'Marking pending' : evaluation.obtainedMarks + ' / ' + evaluation.snapshot.maximumMarks + ' marks'}</h3>
            <p>{evaluation.resultPublishedAt ? 'Published ' + examDate(evaluation.resultPublishedAt)
              : evaluation.status === 'in-progress' ? 'This student is still taking the examination.'
                : windowEnded ? 'Published results are visible to the student and verified parents.' : 'Results can be published once the examination window closes.'}</p></div>
          {evaluation.grade && <strong className="exam-grade">Grade {evaluation.grade}</strong>}
        </div>
        <form className="school-form" onSubmit={grade}>
          {selectedPaper.questions.map((question, index) => {
            const answer = evaluation.answers.find(item => item.questionId === question.id);
            const score = evaluation.scoreDetails.find(item => item.questionId === question.id);
            return <article className="exam-question" key={question.id}>
              <h3>{index + 1}. {question.text} ({question.marks} marks)</h3>
              <ExamQuestionInput question={question} answer={answer && Object.hasOwn(answer, 'number') ? { numberText: String(answer.number) } : answer} disabled onChange={() => {}} />
              {!answer && <p className="exam-muted">No response saved for this question.</p>}
              {grades[question.id] ? <fieldset className="school-form-row exam-grade-fields" disabled={busy || !canMark}>
                <label>Awarded marks for question {index + 1}<input type="number" min={0} max={question.marks} step={1} required value={grades[question.id].marks}
                  onChange={event => updateGrade(question.id, 'marks', event.target.value)} /></label>
                <label>Feedback for question {index + 1}<textarea maxLength={2000} value={grades[question.id].feedback}
                  onChange={event => updateGrade(question.id, 'feedback', event.target.value)} /></label>
              </fieldset> : <p className="exam-muted">Automatic marks: {score?.awardedMarks ?? 'pending'} / {question.marks}</p>}
              <ExamMarkingKey question={editor.editableQuestions[index]} />
            </article>;
          })}
          <div className="exam-detail-footer">
            {gradesDirty && <p role="status">Save your marks and feedback before publishing.</p>}
            <div className="exam-actions">
              {!!Object.keys(grades).length && canMark && <button className="school-primary" type="submit" disabled={busy}>Save teacher evaluation</button>}
              {!evaluation.resultPublishedAt && <button type="button" disabled={busy || gradesDirty || !windowEnded || evaluation.status !== 'evaluated'}
                onClick={publishResult}>Publish evaluated result</button>}
            </div>
          </div>
        </form>
      </section>}
    </section>}

    {active && <ExamAttempt paper={active} onClose={() => {
      setActive(null); setInstructions(null); setScreen('register'); perform(() => load(data?.page || 1));
    }} />}
  </section>;
}
