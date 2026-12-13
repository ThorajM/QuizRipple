import React, { useState } from 'react';
import QuestionFileImport from '../questions/QuestionFileImport';
import { MAX_QUESTIONS, parsePastedQuestions } from '../questions/questionFiles';

function nextId(items, prefix) {
  const ids = new Set(items.map(item => item.id));
  let number = items.length + 1;
  while (ids.has(prefix + number)) number++;
  return prefix + number;
}

export function assessmentQuestionIds(questions) {
  return questions.map((question, index) => ({
    ...question, id: question.id ?? 'q' + (index + 1),
    options: question.options.map((option, position) => ({ ...option, id: option.id ?? 'o' + (position + 1) }))
  }));
}

export default function AssessmentQuestions({ questions, busy, onChange, onImport }) {
  const [paste, setPaste] = useState('');
  const [error, setError] = useState('');
  const applyPaste = () => {
    setError('');
    try {
      const result = parsePastedQuestions(paste, 'assessment');
      if (questions.length && !window.confirm('Replace the questions currently in this assessment draft?')) return;
      onImport(result);
      setPaste('');
    } catch (failure) { setError(failure.message); }
  };
  const changeQuestion = (id, changes) => onChange(questions.map(question => question.id === id ? { ...question, ...changes } : question));

  return <section className="assessment-questions">
    <QuestionFileImport kind="assessment" busy={busy} hasQuestions={questions.length > 0}
      onImport={result => { setError(''); onImport(result); }} />
    <div><h3>Question builder</h3><p>{questions.length} {questions.length === 1 ? 'question' : 'questions'}. Choose one correct option for each.</p></div>
    {questions.map((question, index) => <fieldset disabled={busy} key={question.id}>
      <legend>Question {index + 1}</legend>
      <label>Question text<textarea required rows={2} value={question.text}
        onChange={event => changeQuestion(question.id, { text: event.target.value })} /></label>
      <div className="school-form-row">
        <label>Points<input type="number" step="any" min={0} max={10000} required value={question.points ?? 1}
          onChange={event => changeQuestion(question.id, { points: event.target.value })} /></label>
        <label>Difficulty<select value={question.difficulty || 'medium'}
          onChange={event => changeQuestion(question.id, { difficulty: event.target.value })}>
          <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
        </select></label>
      </div>
      <div className="assessment-options">
        {question.options.map((option, position) => <div key={option.id}>
          <div className="assessment-answer">
            <label>Option {position + 1}<input required value={option.text} onChange={event => changeQuestion(question.id, {
              options: question.options.map(entry => entry.id === option.id ? { ...entry, text: event.target.value } : entry)
            })} /></label>
            <label className="assessment-correct"><input type="radio" name={'assessment-key-' + question.id} checked={Boolean(option.correct)}
              onChange={() => changeQuestion(question.id, {
                options: question.options.map(entry => ({ ...entry, correct: entry.id === option.id }))
              })} />Correct</label>
          </div>
          {question.options.length > 2 && <div className="assessment-row-actions"><button type="button" onClick={() => changeQuestion(question.id, {
            options: question.options.filter(entry => entry.id !== option.id)
          })}>Remove option {position + 1}</button></div>}
        </div>)}
      </div>
      <div className="assessment-row-actions">
        <button type="button" disabled={question.options.length >= 10} onClick={() => changeQuestion(question.id, {
          options: [...question.options, { id: nextId(question.options, 'o'), text: '', correct: false }]
        })}>Add option</button>
        <button type="button" onClick={() => onChange(questions.filter(entry => entry.id !== question.id))}>Remove question {index + 1}</button>
      </div>
    </fieldset>)}
    <div className="assessment-row-actions"><button type="button" disabled={busy || questions.length >= MAX_QUESTIONS} onClick={() => onChange([...questions, {
      id: nextId(questions, 'q'), text: '', points: 1, difficulty: 'medium',
      options: [{ id: 'o1', text: '', correct: false }, { id: 'o2', text: '', correct: false }]
    }])}>Add question</button></div>
    <details className="question-paste">
      <summary>Paste JSON or plain text</summary>
      <p>Paste a JSON question array or put the question on its own line. Use <code>[x]</code> for the correct option and leave an empty line between questions.</p>
      {error && <p className="school-message error" role="alert">{error}</p>}
      <textarea aria-label="Paste assessment questions" rows={6} value={paste} onChange={event => setPaste(event.target.value)} disabled={busy} />
      <button type="button" onClick={applyPaste} disabled={busy}>Use pasted questions</button>
    </details>
  </section>;
}
