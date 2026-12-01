import React, { useEffect, useState } from 'react';

export const examTypes = [
  ['mcq', 'Single-choice MCQ'], ['multiple-select', 'Multiple select'], ['true-false', 'True / false'],
  ['fill-blank', 'Fill in the blank'], ['short-answer', 'Short answer'], ['long-answer', 'Long answer'],
  ['numerical', 'Numerical'], ['matching', 'Matching']
];
const blankQuestion = (type = 'mcq') => ({
  type, text: '', marks: 1, explanation: '',
  ...(['mcq', 'multiple-select'].includes(type) ? { options: ['', ''], correctAnswers: [] } :
    type === 'true-false' ? { correctAnswer: '' } : type === 'fill-blank' ? { correctAnswers: [''] } :
      type === 'numerical' ? { correctAnswer: '', tolerance: 0 } :
        type === 'matching' ? { pairs: [{ left: '', right: '' }, { left: '', right: '' }] } : {})
});
const localTime = value => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const number = (value, label) => {
  if (value === '' || !['number', 'string'].includes(typeof value) || !Number.isFinite(Number(value))) throw new Error(`Complete ${label} with a finite number`);
  return Number(value);
};
const importFields = {
  mcq: ['options', 'correctAnswers'], 'multiple-select': ['options', 'correctAnswers'],
  'true-false': ['correctAnswer'], 'fill-blank': ['correctAnswers'], numerical: ['correctAnswer', 'tolerance'],
  matching: ['pairs'], 'short-answer': [], 'long-answer': []
};
const importableQuestion = question => {
  if (!question || typeof question !== 'object' || Array.isArray(question) || typeof question.type !== 'string' ||
      !Object.hasOwn(importFields, question.type)) return false;
  const allowed = ['type', 'text', 'marks', 'explanation', ...importFields[question.type]];
  const validText = (value, maximum) => typeof value === 'string' && !!value.trim() && value.length <= maximum;
  const textList = (values, minimum) => Array.isArray(values) && values.length >= minimum &&
    values.length <= 10 && values.every(value => validText(value, 500));
  if (Object.keys(question).some(key => !allowed.includes(key)) || !validText(question.text, 6000) ||
      !Number.isSafeInteger(question.marks) || question.marks < 1 || question.marks > 1000 ||
      (question.explanation !== undefined && (typeof question.explanation !== 'string' || question.explanation.length > 2000))) return false;
  if (['mcq', 'multiple-select'].includes(question.type)) return textList(question.options, 2) &&
    Array.isArray(question.correctAnswers) && question.correctAnswers.length >= 1 &&
    question.correctAnswers.length <= (question.type === 'mcq' ? 1 : question.options.length) &&
    new Set(question.correctAnswers).size === question.correctAnswers.length &&
    question.correctAnswers.every(index => Number.isSafeInteger(index) && index >= 0 && index < question.options.length);
  if (question.type === 'true-false') return typeof question.correctAnswer === 'boolean';
  if (question.type === 'fill-blank') return textList(question.correctAnswers, 1);
  if (question.type === 'numerical') return Number.isFinite(question.correctAnswer) && Math.abs(question.correctAnswer) <= 1e12 &&
    (question.tolerance === undefined || (Number.isFinite(question.tolerance) && question.tolerance >= 0 && question.tolerance <= 1e9));
  if (question.type === 'matching') return Array.isArray(question.pairs) && question.pairs.length >= 2 &&
    question.pairs.length <= 10 && question.pairs.every(pair => pair && Object.keys(pair).every(key => ['left', 'right'].includes(key)) &&
      validText(pair.left, 500) && validText(pair.right, 500));
  return true;
};

export default function ExamEditor({ record, editableQuestions, setup, busy, onSave, onDirtyChange }) {
  const [form, setForm] = useState(() => record ? {
    title: record.title, classId: record.classId, sectionId: record.sectionId || '', subjectId: record.subjectId,
    startAt: localTime(record.startAt), endAt: localTime(record.endAt), durationMinutes: record.durationMinutes,
    passingMarks: record.passingMarks, instructions: record.instructions
  } : {
    title: '', classId: '', sectionId: '', subjectId: '', startAt: localTime(Date.now() + 3600000),
    endAt: localTime(Date.now() + 7200000), durationMinutes: 60, passingMarks: 0, instructions: ''
  });
  const [questions, setQuestions] = useState(editableQuestions || [blankQuestion()]);
  const [importText, setImportText] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(false);
  const editable = !record || record.status === 'draft';
  useEffect(() => { onDirtyChange?.(false); }, [onDirtyChange, record?._id, record?.__v]);
  const field = (key, value) => { onDirtyChange?.(true); setForm(previous => ({ ...previous, [key]: value, ...(key === 'classId' ? { sectionId: '', subjectId: '' } : {}) })); };
  const updateQuestions = next => { onDirtyChange?.(true); setQuestions(next); };
  const change = (index, values) => updateQuestions(previous => previous.map((question, current) => current === index ? { ...question, ...values } : question));
  const submit = event => {
    event.preventDefault(); setError('');
    try {
      const prepared = questions.map(question => ({ ...question, marks: number(question.marks, 'question marks'),
        ...(question.type === 'numerical' ? { correctAnswer: number(question.correctAnswer, 'the numerical key'), tolerance: number(question.tolerance, 'the numerical tolerance') } : {}) }));
      onSave({ ...form, sectionId: form.sectionId || null, startAt: new Date(form.startAt).toISOString(), endAt: new Date(form.endAt).toISOString(),
        durationMinutes: number(form.durationMinutes, 'duration'), passingMarks: number(form.passingMarks, 'passing marks'),
        questions: prepared, ...(record ? { revision: record.__v } : {}) });
    } catch (error) { setError(error.message); }
  };
  const importQuestions = () => {
    setError('');
    try {
      const parsed = JSON.parse(importText);
      if (!Array.isArray(parsed) || !parsed.length || parsed.length > 200 || !parsed.every(importableQuestion)) {
        throw new Error('Import a JSON array of 1-200 typed questions, with the choice arrays or matching pairs required by their types. The server validates every answer key when saving.');
      }
      if (!window.confirm('Replace the current question builder with this JSON? Review every question and answer key before saving.')) return;
      updateQuestions(parsed); setPreview(false);
    } catch (error) { setError(error.message); }
  };
  return <form className="school-form school-exams" onSubmit={submit}>
    <h2>{record ? `${record.title}: ${record.status}` : 'Create examination draft'}</h2>
    <p>Questions need explicit answer keys; descriptive responses are marked by a teacher. Maximum marks are calculated from the questions. A saved paper needs 1-200 complete questions.</p>
    {error && <p role="alert" className="school-message error">{error}</p>}
    <fieldset disabled={busy || !editable}>
      <div className="school-form-row"><label>Examination title<input required maxLength={160} value={form.title} onChange={event => field('title', event.target.value)} /></label>
        <label>Class<select required value={form.classId} onChange={event => field('classId', event.target.value)}><option value="">Choose class</option>
          {setup.classes.map(grade => <option key={grade._id} value={grade._id}>{grade.name} / {setup.years.find(year => year._id === grade.academicYearId)?.name}</option>)}</select></label>
        <label>Section<select value={form.sectionId} onChange={event => field('sectionId', event.target.value)}><option value="">All class sections</option>
          {setup.sections.filter(section => section.classId === form.classId).map(section => <option key={section._id} value={section._id}>{section.name}</option>)}</select></label>
        <label>Subject<select required value={form.subjectId} onChange={event => field('subjectId', event.target.value)}><option value="">Choose subject</option>
          {setup.subjects.filter(subject => subject.classIds.includes(form.classId)).map(subject => <option key={subject._id} value={subject._id}>{subject.name}</option>)}</select></label>
        <label>Window starts<input type="datetime-local" required value={form.startAt} onChange={event => field('startAt', event.target.value)} /></label>
        <label>Window ends<input type="datetime-local" required value={form.endAt} onChange={event => field('endAt', event.target.value)} /></label>
        <label>Duration (minutes)<input type="number" min={1} max={240} step={1} required value={form.durationMinutes} onChange={event => field('durationMinutes', event.target.value)} /></label>
        <label>Passing marks<input type="number" min={0} step={1} required value={form.passingMarks} onChange={event => field('passingMarks', event.target.value)} /></label>
      </div>
      <p>Times use this device's timezone; the examination window must fit the class academic year in {setup.timeZone}. Windows may span up to 24 hours.</p>
      <label>Instructions<textarea maxLength={10000} value={form.instructions} onChange={event => field('instructions', event.target.value)} /></label>
    </fieldset>
    <div className="school-module-tabs"><button type="button" onClick={() => setPreview(!preview)}>{preview ? 'Return to question builder' : 'Preview paper and keys'}</button>
      <strong>Maximum marks: {questions.reduce((sum, question) => sum + (Number(question.marks) || 0), 0)}</strong></div>
    {preview ? questions.map((question, index) => <article className="exam-question" key={index}>
      <h3>{index + 1}. {question.text} ({question.marks} marks)</h3>
      {question.options && <ol>{question.options.map((option, index) => <li key={index}>{String(option)}</li>)}</ol>}
      {question.type === 'matching' && <p>{question.pairs.map(pair => pair.left).join(' / ')} - match with: {question.pairs.map(pair => pair.right).sort().join(' / ')}</p>}
      <details><summary>Staff-only answer key / rubric</summary><pre>{JSON.stringify(question, null, 2)}</pre></details>
    </article>) : <fieldset disabled={busy || !editable}>{questions.map((question, index) => <fieldset className="exam-question" key={index}>
      <legend>Question {index + 1}</legend>
      <label>Question type<select value={question.type} onChange={event => updateQuestions(previous => previous.map((entry, current) =>
        current === index ? { ...blankQuestion(event.target.value), text: entry.text, marks: entry.marks, explanation: entry.explanation || '' } : entry))}>
        {examTypes.map(([type, label]) => <option key={type} value={type}>{label}</option>)}</select></label>
      <label>Question text<textarea required maxLength={6000} value={question.text} onChange={event => change(index, { text: event.target.value })} /></label>
      <label>Marks<input type="number" min={1} max={1000} step={1} required value={question.marks} onChange={event => change(index, { marks: event.target.value })} /></label>
      {['mcq', 'multiple-select'].includes(question.type) && <>
        <p>Mark {question.type === 'mcq' ? 'one correct answer' : 'every correct answer'}. Choice indexes in JSON start at zero.</p>
        {question.options.map((option, position) => <div key={position} className="exam-option">
          <label>Option {position + 1}<input required maxLength={500} value={option} onChange={event => change(index, { options: question.options.map((entry, current) => current === position ? event.target.value : entry) })} /></label>
          <label className="exam-choice"><input type={question.type === 'mcq' ? 'radio' : 'checkbox'} name={`correct-${index}`}
            checked={question.correctAnswers.includes(position)} onChange={event => change(index, { correctAnswers: question.type === 'mcq' ? [position] :
              event.target.checked ? [...question.correctAnswers, position] : question.correctAnswers.filter(value => value !== position) })} />Correct</label>
          <button type="button" disabled={question.options.length <= 2} onClick={() => change(index, {
            options: question.options.filter((_, current) => current !== position),
            correctAnswers: question.correctAnswers.filter(value => value !== position).map(value => value > position ? value - 1 : value)
          })}>Remove option {position + 1}</button>
        </div>)}
        <button type="button" disabled={question.options.length >= 10} onClick={() => change(index, { options: [...question.options, ''] })}>Add choice</button>
      </>}
      {question.type === 'true-false' && <label>Correct answer<select required value={question.correctAnswer === true ? 'true' : question.correctAnswer === false ? 'false' : ''}
        onChange={event => change(index, { correctAnswer: event.target.value === '' ? '' : event.target.value === 'true' })}>
        <option value="">Choose the answer key</option><option value="true">True</option><option value="false">False</option></select></label>}
      {question.type === 'fill-blank' && <label>Accepted answers, one per line (1-10)<textarea required value={question.correctAnswers.join('\n')}
        onChange={event => change(index, { correctAnswers: event.target.value.split('\n') })} /></label>}
      {question.type === 'numerical' && <div className="school-form-row">
        <label>Correct number<input type="number" step="any" min={-1e12} max={1e12} required value={question.correctAnswer} onChange={event => change(index, { correctAnswer: event.target.value })} /></label>
        <label>Absolute tolerance (inclusive)<input type="number" step="any" min={0} max={1e9} required value={question.tolerance ?? 0} onChange={event => change(index, { tolerance: event.target.value })} /></label>
      </div>}
      {question.type === 'matching' && <>
        {question.pairs.map((pair, position) => <div key={position} className="school-form-row">
          {['left', 'right'].map(side => <label key={side}>{side === 'left' ? 'Left item' : 'Correct right item'} {position + 1}
            <input maxLength={500} required value={pair[side]} onChange={event => change(index, { pairs: question.pairs.map((entry, current) => current === position ? { ...entry, [side]: event.target.value } : entry) })} /></label>)}
          <button type="button" disabled={question.pairs.length <= 2} onClick={() => change(index, { pairs: question.pairs.filter((_, current) => current !== position) })}>Remove pair {position + 1}</button>
        </div>)}
        <button type="button" disabled={question.pairs.length >= 10} onClick={() => change(index, { pairs: [...question.pairs, { left: '', right: '' }] })}>Add matching pair</button>
      </>}
      <label>Private explanation / marking rubric<textarea maxLength={2000} value={question.explanation || ''} onChange={event => change(index, { explanation: event.target.value })} /></label>
      <button type="button" disabled={questions.length <= 1} onClick={() => updateQuestions(previous => previous.filter((_, current) => current !== index))}>Remove question {index + 1}</button>
    </fieldset>)}
      <button type="button" disabled={questions.length >= 200} onClick={() => updateQuestions(previous => [...previous, blankQuestion()])}>Add question</button>
    </fieldset>}
    {editable && <details><summary>Import question JSON for manual review</summary>
      <p>This imports structured questions only, not PDFs, images, OCR or AI extraction. Review keys before saving. Multi-select and matching are all-or-nothing; blank answers ignore case and repeated whitespace.</p>
      <textarea aria-label="Question JSON" maxLength={1500000} rows={8} disabled={busy} value={importText} onChange={event => setImportText(event.target.value)} />
      <button type="button" disabled={busy} onClick={importQuestions}>Replace builder with JSON</button>
    </details>}
    {editable ? <button className="school-primary" disabled={busy || preview} type="submit">Save complete draft</button> :
      <p>Published content and timing are locked. New questions or schedules require a new examination draft.</p>}
  </form>;
}
