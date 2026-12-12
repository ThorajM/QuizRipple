import React from 'react';

function KeyContent({ question }) {
  switch (question.type) {
    case 'mcq':
    case 'multiple-select':
      return <p>{question.correctAnswers.map(index => question.options[index]).join(' · ') || 'Select the correct choices in the builder.'}</p>;
    case 'true-false':
      return <p>{question.correctAnswer === '' ? 'Choose True or False in the builder.' : question.correctAnswer ? 'True' : 'False'}</p>;
    case 'fill-blank':
      return <p>{question.correctAnswers.filter(Boolean).join(' · ') || 'Enter the accepted answers in the builder.'}</p>;
    case 'numerical':
      return <p>{question.correctAnswer === '' ? 'Enter the correct number in the builder.'
        : question.correctAnswer + ' (tolerance ±' + (question.tolerance || 0) + ')'}</p>;
    case 'matching':
      return <ul>{question.pairs.map((pair, index) => <li key={index}>{pair.left} → {pair.right}</li>)}</ul>;
    default:
      return question.explanation ? null : <p>A teacher awards marks using their marking criteria.</p>;
  }
}

export default function ExamMarkingKey({ question }) {
  if (!question) return null;
  return <details className="exam-disclosure exam-key">
    <summary>Answer key and rubric · staff only</summary>
    <KeyContent question={question} />
    {question.explanation && <p className="school-long-text">{question.explanation}</p>}
  </details>;
}
