import React, { useCallback, useEffect, useRef, useState } from 'react';
import { schoolRequest } from '../../shared/schoolApi';

export default function AssessmentAttempt({ assignment, onClose, onSubmitted }) {
  const [data, setData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [clock, setClock] = useState(Date.now());
  const [serverOffset, setServerOffset] = useState(0);
  const requestState = useRef({ version: 0 });
  const base = `/api/school/assignments/${assignment._id}`;
  const load = useCallback(async (read = assignment.started) => {
    const current = ++requestState.current.version;
    setLoading(true); setError('');
    try {
      const next = await schoolRequest(`${base}/${read ? 'attempt' : 'start'}`, { method: read ? 'GET' : 'POST' });
      if (current !== requestState.current.version) return;
      setData(next); setAnswers(Object.fromEntries(next.draftAnswers.map(answer => [answer.questionId, answer.optionId])));
      setServerOffset(Date.parse(next.serverTime) - Date.now()); setClock(Date.now());
      setDirty(false); setSaveError('');
    } catch (error) { if (current === requestState.current.version) setError(error.message); }
    finally { if (current === requestState.current.version) setLoading(false); }
  }, [base, assignment.started]);
  useEffect(() => {
    const state = requestState.current;
    load();
    return () => { state.version++; };
  }, [load]);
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
  const remaining = data ? Math.max(0, Math.ceil((Date.parse(data.expiresAt) - clock - serverOffset) / 1000)) : 0;
  const editable = data?.phase === 'in-progress' && remaining > 0;
  const answerList = values => data.quiz.questions.filter(question => Object.hasOwn(values, question.id))
    .map(question => ({ questionId: question.id, optionId: values[question.id] }));
  const save = async next => {
    setAnswers(next); setDirty(true); setSaving(true); setSaveError('');
    try {
      const result = await schoolRequest(`${base}/answers`, { method: 'PATCH', body: { answers: answerList(next), revision: data.draftRevision } });
      setData(previous => ({ ...previous, ...result })); setDirty(false);
    } catch (error) { setSaveError(error.message); }
    finally { setSaving(false); }
  };
  const submit = async () => {
    setSubmitting(true); setError('');
    try {
      await schoolRequest(`${base}/submit`, { method: 'POST', body: { answers: answerList(answers) } });
      await onSubmitted();
    } catch (error) { setError(error.message); }
    finally { setSubmitting(false); }
  };
  return <div className="school-modal" role="dialog" aria-modal="true" aria-label={assignment.title}><div className="school-test">
    <header><div>
      <h2>{assignment.title}</h2>
      {data && <p>{data.phase === 'submitted' ? 'This test has already been submitted.' : remaining
        ? `Time remaining: ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`
        : 'Time expired. Saved answers are read-only; they have not been submitted automatically.'}</p>}
      <p>Each answer is saved to your school account. Wait for the saved confirmation before closing or refreshing. Resuming never restarts the timer. Submit before time expires.</p>
    </div><button disabled={saving || submitting} onClick={onClose}>{dirty ? 'Discard unsaved answers and close' : 'Close'}</button></header>
    {loading && <p role="status">Loading saved test...</p>}
    {error && <p role="alert">{error}</p>}
    {saveError && <p role="alert">Answers were not confirmed saved: {saveError}</p>}
    {data && <>
      <p role="status">{saving ? 'Saving answers...' : dirty ? 'Local answer changes are not confirmed saved.'
        : data.draftSavedAt ? `Answers saved to your school account at ${new Date(data.draftSavedAt).toLocaleTimeString()}.` : 'No answer changes saved yet.'}</p>
      {saveError && <button disabled={saving || submitting || loading || !editable} onClick={() => save(answers)}>Retry saving answers</button>}
      <fieldset className="school-request-fields" disabled={!editable || saving || submitting || loading || Boolean(saveError)}>
        {data.quiz.questions.map((question, index) => <article key={question.id}>
          <h3>{index + 1}. {question.text} ({question.points} points)</h3>
          {question.options.map(option => <label key={option.id}><input type="radio" name={question.id}
            checked={answers[question.id] === option.id} onChange={() => save({ ...answers, [question.id]: option.id })} />{option.text}</label>)}
        </article>)}
      </fieldset>
      <button className="school-primary" disabled={saving || submitting || loading || dirty || !editable} onClick={submit}>{submitting ? 'Submitting...' : 'Submit test'}</button>
    </>}
    <button disabled={loading || saving || submitting} onClick={() => load(Boolean(data) || assignment.started)}>
      {data ? 'Discard local changes and reload saved answers' : 'Retry loading test'}
    </button>
  </div></div>;
}
