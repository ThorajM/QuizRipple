import React, { useCallback, useEffect, useRef, useState } from 'react';
import { schoolRequest } from '../../shared/schoolApi';
import ExamQuestionInput from './ExamQuestionInput';

const localDraft = attempt => ({
  answers: Object.fromEntries(attempt.answers.map(answer => [answer.questionId, Object.hasOwn(answer, 'number')
    ? { questionId: answer.questionId, numberText: String(answer.number) } : answer])),
  reviewQuestionIds: [...attempt.reviewQuestionIds]
});
const hasResponse = answer => Boolean(answer && (answer.numberText?.trim() || answer.text?.trim() || answer.optionIds?.length || answer.matches?.length));
const serialize = (paper, draft) => ({
  answers: paper.questions.flatMap(question => {
    const answer = draft.answers[question.id];
    if (!hasResponse(answer)) return [];
    if (question.type === 'numerical') {
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(answer.numberText.trim()) ||
          !Number.isFinite(Number(answer.numberText)) || Math.abs(Number(answer.numberText)) > 1e12) {
        throw new Error('Complete the numerical response using a finite decimal number from -1000000000000 to 1000000000000.');
      }
      return [{ questionId: question.id, number: Number(answer.numberText) }];
    }
    return [answer];
  }),
  reviewQuestionIds: draft.reviewQuestionIds
});

export default function ExamAttempt({ paper, onClose }) {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState({ answers: {}, reviewQuestionIds: [] });
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submissionUnconfirmed, setSubmissionUnconfirmed] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [validationError, setValidationError] = useState('');
  const [clock, setClock] = useState(Date.now());
  const [offset, setOffset] = useState(0);
  const state = useRef({ generation: 0, serial: 0, saving: false, pending: null, data: null, draft: null, checkedExpiry: false });
  const heading = useRef(null);
  const questionHeading = useRef(null);
  const previousQuestion = useRef(0);
  const base = `/api/exams/papers/${paper._id}`;
  const accept = useCallback(next => {
    state.current.data = next; setData(next);
    setOffset(Date.parse(next.serverTime) - Date.now()); setClock(Date.now());
  }, []);
  const load = useCallback(async (read = !!paper.attempt) => {
    const version = ++state.current.generation;
    setLoading(true); setError('');
    try {
      const next = await schoolRequest(`${base}/${read ? 'attempt' : 'start'}`, read ? {} : { method: 'POST', body: {} });
      if (version !== state.current.generation) return;
      accept(next);
      const restored = localDraft(next.attempt);
      Object.assign(state.current, { draft: restored, serial: 0, pending: null, checkedExpiry: next.attempt.status !== 'in-progress' });
      setDraft(restored); setDirty(false); setSaveError(''); setValidationError(''); setSubmissionUnconfirmed(false);
    } catch (error) { if (version === state.current.generation) setError(error.message); }
    finally { if (version === state.current.generation) setLoading(false); }
  }, [accept, base, paper.attempt]);
  useEffect(() => {
    const current = state.current;
    load();
    return () => { current.generation++; };
  }, [load]);
  useEffect(() => {
    const previous = document.activeElement;
    heading.current?.focus();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, []);
  useEffect(() => {
    if (previousQuestion.current !== index) {
      previousQuestion.current = index;
      questionHeading.current?.focus();
    }
  }, [index]);
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!dirty && !saving) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, saving]);
  const remaining = data ? Math.max(0, Math.ceil((Date.parse(data.attempt.expiresAt) - clock - offset) / 1000)) : 0;
  const editable = data?.canSave && data.attempt.status === 'in-progress' && remaining > 0 && !submissionUnconfirmed;
  const save = useCallback(async (retry = false) => {
    if (state.current.saving || !state.current.data) return;
    let pending = retry ? state.current.pending : null;
    try {
      if (!pending) pending = { body: { revision: state.current.data.attempt.revision, ...serialize(state.current.data.paper, state.current.draft) }, serial: state.current.serial };
    } catch (error) { setValidationError(error.message); return; }
    const version = state.current.generation;
    state.current.saving = true; state.current.pending = pending;
    setSaving(true); setSaveError(''); setValidationError('');
    try {
      const result = await schoolRequest(`${base}/answers`, { method: 'PATCH', body: pending.body });
      if (version !== state.current.generation) return;
      accept({ ...state.current.data, ...result });
      state.current.pending = null;
      setDirty(state.current.serial !== pending.serial);
    } catch (error) { if (version === state.current.generation) { setSaveError(error.message); setDirty(true); } }
    finally { if (version === state.current.generation) { state.current.saving = false; setSaving(false); } }
  }, [accept, base]);
  useEffect(() => {
    if (!dirty || saving || saveError || !editable || loading || submitting) return;
    const timer = setTimeout(() => save(), 500);
    return () => clearTimeout(timer);
  }, [dirty, draft, editable, loading, save, saveError, saving, submitting]);
  const checkDeadline = useCallback(async () => {
    const version = state.current.generation;
    try {
      const next = await schoolRequest(`${base}/attempt`);
      if (version === state.current.generation) { accept(next); setError(''); }
    } catch (error) { if (version === state.current.generation) setError(error.message); }
  }, [accept, base]);
  useEffect(() => {
    if (!data || loading || saving || submitting || remaining || data.attempt.status !== 'in-progress' || state.current.checkedExpiry) return;
    state.current.checkedExpiry = true;
    checkDeadline();
  }, [checkDeadline, data, loading, remaining, saving, submitting]);
  const change = next => {
    state.current.draft = next; state.current.serial++;
    setDraft(next); setDirty(true); setValidationError('');
  };
  const close = () => {
    if (dirty && !window.confirm('Close and discard local, unconfirmed edits? Only answers saved on the server can be recovered. Closing does not stop the examination timer.')) return;
    onClose();
  };
  const reload = () => {
    if (dirty && !window.confirm('Discard local, unconfirmed edits and load the server-confirmed answers? This does not undo any saved answer.')) return;
    load(Boolean(data) || !!paper.attempt);
  };
  const submit = async () => {
    const unanswered = state.current.data.paper.questions.length - state.current.data.attempt.answers.length;
    const summary = unanswered ? unanswered + (unanswered === 1 ? ' question is unanswered. ' : ' questions are unanswered. ') : '';
    if (!window.confirm(summary + 'Submit your saved answers now? Your submission will be final.')) return;
    const version = state.current.generation;
    setSubmitting(true); setError('');
    try {
      const next = await schoolRequest(`${base}/submit`, { method: 'POST', body: { revision: state.current.data.attempt.revision } });
      if (version !== state.current.generation) return;
      accept(next);
      const saved = localDraft(next.attempt);
      state.current.draft = saved; state.current.pending = null;
      setDraft(saved); setDirty(false); setSaveError(''); setValidationError('');
    } catch (error) { if (version === state.current.generation) { setError(error.message); setSubmissionUnconfirmed(true); } }
    finally { if (version === state.current.generation) setSubmitting(false); }
  };
  const keyDown = event => {
    if (event.key === 'Escape' && !loading && !saving && !submitting) close();
    if (event.key !== 'Tab') return;
    const controls = [...event.currentTarget.querySelectorAll('button, input, select, textarea, [tabindex="0"]')].filter(element => !element.matches(':disabled'));
    const first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === heading.current)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };
  const question = data?.paper.questions[index];
  const savedQuestionIds = new Set(data?.attempt.answers.map(answer => answer.questionId));
  const finalized = data && data.attempt.status !== 'in-progress';
  const questionCount = data?.paper.questions.length;
  return <div className="school-modal exam-modal" role="dialog" aria-modal="true" aria-label={paper.title} onKeyDown={keyDown}>
    <div className="school-test school-exams exam-session">
      <header className="exam-session-header">
        <div><h2 ref={heading} tabIndex={-1}>{paper.title}</h2>
          {data && <p>{finalized ? data.attempt.submitReason === 'time-expired' ? 'Submitted when time expired' : 'Submission received' : savedQuestionIds.size + ' of ' + questionCount + ' answers saved'}</p>}
        </div>
        {data && !finalized && <div className="exam-timer" data-urgent={remaining < 300} role="timer" aria-label="Time remaining">
          <span>Time left</span><strong>{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</strong>
        </div>}
        <button disabled={saving || submitting || loading} onClick={close}>Close examination</button>
      </header>
      <div className="exam-session-body">
        {loading && <p role="status">Loading examination…</p>}
        {error && <p role="alert" className="school-message error">{error}</p>}
        {submissionUnconfirmed && <p role="alert" className="school-message error">Submission could not be confirmed. Reload your saved answers to check the submission status.</p>}
        {saveError && <p role="alert" className="school-message error">{saveError}. Your edits are still here. Retry saving or reload the confirmed answers.</p>}
        {validationError && <p role="alert" className="school-message error">{validationError}</p>}
        {data && <>
          {remaining === 0 && !finalized && <p className="school-message" role="status">Time is up. We’re checking your saved submission.</p>}
          {!data.canSave && !finalized && remaining > 0 && <p className="school-message error" role="alert">This enrollment no longer permits edits. Contact your school administrator.</p>}
          {finalized && <section className="exam-guidance"><h3>{data.attempt.resultPublishedAt ? 'Published result' : 'Submission saved'}</h3>
            <p>{data.attempt.resultPublishedAt
              ? data.attempt.obtainedMarks + ' / ' + data.paper.maximumMarks + ' marks · ' + data.attempt.percentage + '% · Grade ' + data.attempt.grade
              : 'Your submission is saved. You’ll see the result here after your teacher publishes it.'}</p></section>}
          <div className="exam-attempt-grid">
            {question && <article className="exam-question school-form exam-current-question">
              <div className="exam-card-top"><p>Question {index + 1} of {questionCount}</p><span className="exam-status">{question.marks} {question.marks === 1 ? 'mark' : 'marks'}</span></div>
              <h3 ref={questionHeading} tabIndex={-1} className="school-long-text">{question.text}</h3>
              <ExamQuestionInput question={question} answer={draft.answers[question.id]} disabled={!editable || loading || submitting || Boolean(saveError)}
                onChange={answer => change({ ...state.current.draft, answers: { ...state.current.draft.answers, [question.id]: answer } })} />
              {!finalized && <div className="exam-response-actions">
                <label className="exam-choice"><input type="checkbox" checked={draft.reviewQuestionIds.includes(question.id)}
                  disabled={!editable || loading || submitting || Boolean(saveError)} onChange={event => change({
                    ...state.current.draft, reviewQuestionIds: event.target.checked ? [...state.current.draft.reviewQuestionIds, question.id] : state.current.draft.reviewQuestionIds.filter(id => id !== question.id)
                  })} />Mark for review</label>
                <button disabled={!editable || loading || submitting || Boolean(saveError) || !hasResponse(draft.answers[question.id])} onClick={() => {
                  const answers = { ...state.current.draft.answers };
                  delete answers[question.id];
                  change({ ...state.current.draft, answers });
                }}>Clear response</button>
              </div>}
              {data.attempt.resultPublishedAt && <p className="school-long-text">Marks awarded: {data.attempt.scoreDetails.find(detail => detail.questionId === question.id)?.awardedMarks} / {question.marks}.
                {' '}{data.attempt.scoreDetails.find(detail => detail.questionId === question.id)?.feedback}</p>}
              <div className="exam-question-pager"><button disabled={index === 0} onClick={() => setIndex(index - 1)}>← Previous</button>
                {index < questionCount - 1 && <button className="school-primary" onClick={() => setIndex(index + 1)}>Next question →</button>}</div>
            </article>}
            <aside className="exam-attempt-aside">
              <h3>Jump to question</h3>
              <div className="exam-palette-notes"><span><i aria-hidden="true" /> Saved</span><span><b aria-hidden="true">◆</b> Review</span></div>
              <nav className="exam-navigation" aria-label="Examination question navigation">{data.paper.questions.map((item, current) => {
                const review = draft.reviewQuestionIds.includes(item.id);
                const answered = savedQuestionIds.has(item.id);
                return <button key={item.id} aria-current={current === index ? 'step' : undefined} data-review={review} data-answered={answered}
                  aria-label={'Question ' + (current + 1) + (answered ? ', saved' : '') + (review ? ', marked for review' : '')}
                  onClick={() => setIndex(current)}>{current + 1}{review && <span aria-hidden="true">◆</span>}</button>;
              })}</nav>
            </aside>
          </div>
          {(!finalized || submissionUnconfirmed) && <div className="exam-save-actions">
            <button disabled={!editable || saving || submitting || loading || !dirty} onClick={() => save(Boolean(saveError))}>{saveError ? 'Retry the same answer save' : 'Save answers now'}</button>
            <button disabled={loading || saving || submitting} onClick={reload}>Reload server-confirmed answers</button>
            {remaining === 0 && !finalized && <button disabled={loading || saving || submitting} onClick={checkDeadline}>Check deadline status</button>}
          </div>}
        </>}
        {!data && !loading && <button onClick={reload}>Retry loading examination</button>}
      </div>
      {data && <footer className="exam-session-footer">
        <p role="status" className="exam-save-status" data-saving={saving || dirty}>
          {saving ? 'Saving examination answers…' : dirty ? 'Changes waiting to save' : data.attempt.savedAt
            ? 'Saved at ' + new Date(data.attempt.savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }) : 'Answers save as you work'}
        </p>
        <button className="school-primary" disabled={!editable || loading || saving || submitting || dirty || Boolean(saveError)}
          onClick={submit}>{submitting ? 'Submitting…' : finalized ? 'Submitted' : 'Submit exam'}</button>
      </footer>}
    </div>
  </div>;
}
