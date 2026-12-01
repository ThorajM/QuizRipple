import React, { useCallback, useEffect, useRef, useState } from 'react';
import { schoolRequest } from '../schoolApi';
import ExamQuestionInput from './ExamQuestionInput';

const localDraft = attempt => ({
  answers: Object.fromEntries(attempt.answers.map(answer => [answer.questionId, Object.hasOwn(answer, 'number')
    ? { questionId: answer.questionId, numberText: String(answer.number) } : answer])),
  reviewQuestionIds: [...attempt.reviewQuestionIds]
});
const serialize = (paper, draft) => ({
  answers: paper.questions.flatMap(question => {
    const answer = draft.answers[question.id];
    if (!answer) return [];
    if (question.type === 'numerical') {
      if (!answer.numberText.trim()) return [];
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(answer.numberText.trim()) ||
          !Number.isFinite(Number(answer.numberText)) || Math.abs(Number(answer.numberText)) > 1e12) {
        throw new Error('Complete the numerical response using a finite decimal number from -1000000000000 to 1000000000000.');
      }
      return [{ questionId: question.id, number: Number(answer.numberText) }];
    }
    if ((answer.text !== undefined && !answer.text.trim()) || answer.optionIds?.length === 0 || answer.matches?.length === 0) return [];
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
    if (!window.confirm('Submit the server-confirmed answers now? Submitted answers cannot be changed.')) return;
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
  return <div className="school-modal" role="dialog" aria-modal="true" aria-label={paper.title} onKeyDown={keyDown}>
    <div className="school-test school-exams">
      <header><div><h2 ref={heading} tabIndex={-1}>{paper.title}</h2>
        {data && <p>{data.attempt.status !== 'in-progress' ? `Submitted (${data.attempt.submitReason}). Answers are read-only.` :
          remaining ? `Time remaining: ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}` : 'Time expired. Checking the finalized attempt.'}</p>}
      </div><button disabled={saving || submitting || loading} onClick={close}>Close examination</button></header>
      <p>Changes autosave after a short pause. Wait for confirmation before refreshing. Resuming never restarts the server timer; expiry finalizes only saved answers.</p>
      {loading && <p role="status">Loading examination...</p>}
      {error && <p role="alert" className="school-message error">{error}</p>}
      {submissionUnconfirmed && <p role="alert">Submission could not be confirmed. Editing is blocked until you reload the server-confirmed answers and submission status.</p>}
      {saveError && <p role="alert" className="school-message error">Answers were not confirmed saved: {saveError}. Your local edits are retained. Retry the same save or explicitly reload the confirmed draft.</p>}
      {validationError && <p role="alert" className="school-message error">{validationError}</p>}
      {data && <>
        <p role="status">{saving ? 'Saving examination answers...' : dirty ? 'Local edits are not confirmed saved.' :
          data.attempt.savedAt ? `Server-confirmed answers saved at ${new Date(data.attempt.savedAt).toLocaleTimeString()}.` : 'No answer changes saved yet.'}</p>
        {remaining === 0 && <p role="alert">Time has expired. Only server-confirmed answers count; unconfirmed local edits do not count. Reload to review the finalized answers.</p>}
        {!data.canSave && data.attempt.status === 'in-progress' && remaining > 0 && <p role="alert">Current enrollment no longer permits answer changes. Contact your school administrator.</p>}
        <div className="school-module-tabs">
          <button disabled={!editable || saving || submitting || loading || !dirty} onClick={() => save(Boolean(saveError))}>{saveError ? 'Retry the same answer save' : 'Save answers now'}</button>
          <button disabled={loading || saving || submitting} onClick={reload}>Reload server-confirmed answers</button>
          {remaining === 0 && data.attempt.status === 'in-progress' && <button disabled={loading || saving || submitting} onClick={checkDeadline}>Check deadline status</button>}
        </div>
        <nav className="exam-navigation" aria-label="Examination question navigation">{data.paper.questions.map((question, current) =>
          <button key={question.id} aria-current={current === index ? 'true' : 'false'} data-review={draft.reviewQuestionIds.includes(question.id)}
            data-answered={Boolean(draft.answers[question.id])} onClick={() => setIndex(current)}>{current + 1}{draft.reviewQuestionIds.includes(question.id) ? ' *' : ''}</button>)}</nav>
        {question && <article className="exam-question school-form">
          <h3>{index + 1}. {question.text} ({question.marks} marks)</h3>
          <ExamQuestionInput question={question} answer={draft.answers[question.id]} disabled={!editable || loading || submitting || Boolean(saveError)}
            onChange={answer => change({ ...state.current.draft, answers: { ...state.current.draft.answers, [question.id]: answer } })} />
          <button disabled={!editable || loading || submitting || Boolean(saveError)} onClick={() => {
            const answers = { ...state.current.draft.answers };
            delete answers[question.id];
            change({ ...state.current.draft, answers });
          }}>Clear this response</button>
          <label className="exam-choice"><input type="checkbox" checked={draft.reviewQuestionIds.includes(question.id)}
            disabled={!editable || loading || submitting || Boolean(saveError)} onChange={event => change({
              ...state.current.draft, reviewQuestionIds: event.target.checked ? [...state.current.draft.reviewQuestionIds, question.id] : state.current.draft.reviewQuestionIds.filter(id => id !== question.id)
            })} />Mark for review</label>
          {data.attempt.resultPublishedAt && <p>Marks awarded: {data.attempt.scoreDetails.find(detail => detail.questionId === question.id)?.awardedMarks} / {question.marks}.
            {' '}{data.attempt.scoreDetails.find(detail => detail.questionId === question.id)?.feedback}</p>}
        </article>}
        <div className="school-module-tabs"><button disabled={index === 0} onClick={() => setIndex(index - 1)}>Previous question</button>
          <button disabled={index >= data.paper.questions.length - 1} onClick={() => setIndex(index + 1)}>Next question</button></div>
        <button className="school-primary" disabled={!editable || loading || saving || submitting || dirty || Boolean(saveError)}
          onClick={submit}>{submitting ? 'Submitting saved answers...' : 'Submit confirmed answers'}</button>
        {data.attempt.status !== 'in-progress' && <p>{data.attempt.resultPublishedAt
          ? `Published result: ${data.attempt.obtainedMarks}/${data.paper.maximumMarks} (${data.attempt.percentage}%), grade ${data.attempt.grade}, ${data.attempt.passed ? 'passed' : 'not passed'}.`
          : 'Your submission is saved. Results become visible after teacher evaluation and publication.'}</p>}
      </>}
      {!data && !loading && <button onClick={reload}>Retry loading examination</button>}
    </div>
  </div>;
}
