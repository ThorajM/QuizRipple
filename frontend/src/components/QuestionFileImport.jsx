import React, { useEffect, useRef, useState } from 'react';
import { MAX_QUESTION_FILE_BYTES, parseQuestionFile } from '../questionFiles';
import { questionTemplate } from '../questionTemplates';
import '../styles/QuestionFiles.css';

function TemplateLink({ kind, format }) {
  const file = questionTemplate(kind, format);
  return <a className="question-file-download" href={'data:' + file.mime + ';charset=utf-8,' + encodeURIComponent(file.content)} download={file.name}>
    Download {format.toUpperCase()} template
  </a>;
}

export default function QuestionFileImport({ kind, busy, hasQuestions, onImport }) {
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reading, setReading] = useState(false);
  const reader = useRef(null);
  useEffect(() => () => reader.current?.abort(), []);

  const choose = event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPending(null); setNotice(''); setError('');
    if (file.size > MAX_QUESTION_FILE_BYTES) { setError('Choose a CSV or JSON file smaller than 10 MB.'); return; }

    const fileReader = new FileReader();
    reader.current = fileReader;
    setReading(true);
    fileReader.onload = () => {
      try { setPending({ ...parseQuestionFile(fileReader.result, kind, file.name), filename: file.name }); }
      catch (failure) { setError(failure.message); }
      finally { setReading(false); }
    };
    fileReader.onerror = () => { setError('The file could not be read. Choose it again.'); setReading(false); };
    fileReader.readAsText(file);
  };

  const apply = () => {
    const count = pending.questions.length;
    onImport(pending);
    setNotice(count + (count === 1 ? ' question loaded.' : ' questions loaded.') + ' Review the text and answer keys, then save your draft.');
    setPending(null);
  };

  return <section className="question-files">
    <h3>Import questions from a file</h3>
    <p>Download a template, replace the sample questions, then upload your edited CSV or JSON.{kind === 'exam' && ' Set the class and schedule below.'}</p>
    <div className="question-file-actions">
      <TemplateLink kind={kind} format="csv" />
      <TemplateLink kind={kind} format="json" />
    </div>
    <label className="question-file-input">Upload CSV or JSON
      <input type="file" accept=".csv,.json,text/csv,application/json" disabled={busy || reading} onChange={choose} />
    </label>
    <details className="question-file-guide">
      <summary>How to enter answer keys</summary>
      {kind === 'exam' ? <ul>
        <li>CSV choices use option positions starting at 1 in the <code>correct</code> column. For multiple select, enter positions like <code>1|3</code>.</li>
        <li>Enter <code>true</code> or <code>false</code> for true/false. Separate accepted fill-blank answers with <code>|</code>.</li>
        <li>Put a numerical answer in <code>correct</code> and its allowed difference in <code>tolerance</code>. Put matching pairs in <code>left1</code>, <code>right1</code> and the following numbered columns.</li>
        <li>Add more numbered option or matching columns if needed, up to 10. Use <code>explanation</code> for a private marking rubric. JSON choice indexes start at 0.</li>
      </ul> : <ul>
        <li>CSV <code>correct</code> must match the text of exactly one option. Add <code>option5</code> through <code>option10</code> if needed.</li>
        <li>In JSON, set <code>"correct": true</code> on one option per question. The <code>points</code> field controls question weight.</li>
      </ul>}
    </details>
    {reading && <p role="status">Reading the question file…</p>}
    {error && <p className="school-message error" role="alert">{error}</p>}
    {notice && <p className="school-message" role="status">{notice}</p>}
    {pending && <div className="question-file-preview">
      <p role="status"><strong>{pending.format} detected · {pending.questions.length} {pending.questions.length === 1 ? 'question' : 'questions'}</strong></p>
      <p>{pending.filename}</p>
      <ol>{pending.questions.slice(0, 3).map((question, index) => <li key={index}>{question.text}</li>)}</ol>
      {pending.questions.length > 3 && <p>All questions will be available for review in the builder.</p>}
      {hasQuestions && <p>Using this file will replace the questions currently in the builder.</p>}
      <div className="question-file-actions">
        <button className="school-primary" type="button" disabled={busy} onClick={apply}>Use imported questions</button>
        <button type="button" onClick={() => setPending(null)}>Cancel import</button>
      </div>
    </div>}
  </section>;
}
