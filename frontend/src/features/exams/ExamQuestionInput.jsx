import React from 'react';

export default function ExamQuestionInput({ question, answer, onChange, disabled = false }) {
  const replace = value => onChange({ questionId: question.id, ...value });
  if (['mcq', 'true-false', 'multiple-select'].includes(question.type)) return <div className="exam-answer-options">
    {question.options.map(option => <label className="exam-choice" key={option.id}>
      <input type={question.type === 'multiple-select' ? 'checkbox' : 'radio'} name={`exam-${question.id}`}
        disabled={disabled} checked={answer?.optionIds?.includes(option.id) || false} onChange={event => {
          const selected = answer?.optionIds || [];
          replace({ optionIds: question.type === 'multiple-select'
            ? event.target.checked ? [...selected, option.id] : selected.filter(id => id !== option.id) : [option.id] });
        }} />{option.text}
    </label>)}
  </div>;
  if (question.type === 'numerical') return <label>Numerical response
    <input type="text" inputMode="decimal" maxLength={60} disabled={disabled} value={answer?.numberText ?? ''}
      onChange={event => replace({ numberText: event.target.value })} />
  </label>;
  if (question.type === 'matching') return <div className="exam-matches"><p>Use each right item once. Clear a match before swapping two items.</p>{question.leftItems.map(left => <label key={left.id}>
    {left.text}<select disabled={disabled} value={answer?.matches?.find(pair => pair.leftId === left.id)?.rightId || ''} onChange={event => {
      const matches = (answer?.matches || []).filter(pair => pair.leftId !== left.id);
      replace({ matches: event.target.value ? [...matches, { leftId: left.id, rightId: event.target.value }] : matches });
    }}><option value="">Not matched</option>{question.rightItems.map(right => <option key={right.id} value={right.id}
      disabled={(answer?.matches || []).some(pair => pair.rightId === right.id && pair.leftId !== left.id)}>{right.text}</option>)}</select>
  </label>)}</div>;
  return <label>{question.type === 'fill-blank' ? 'Fill in the blank' : 'Written response'}
    <textarea rows={question.type === 'long-answer' ? 8 : 3} maxLength={question.type === 'fill-blank' ? 500 : 10000}
      disabled={disabled} value={answer?.text || ''} onChange={event => replace({ text: event.target.value })} />
  </label>;
}
