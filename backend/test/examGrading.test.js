const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeExamQuestions, editableExamQuestions, studentExamQuestions, normalizeExamDraft, evaluateExam } = require('../services/examGrading');

const source = [
  { type: 'mcq', text: 'Single choice', marks: 3, options: ['No', 'Yes'], correctAnswers: [1], explanation: 'Private answer explanation' },
  { type: 'multiple-select', text: 'Select all correct', marks: 4, options: ['First', 'Wrong', 'Third'], correctAnswers: [0, 2] },
  { type: 'true-false', text: 'False statement', marks: 2, correctAnswer: false },
  { type: 'fill-blank', text: 'Name water', marks: 2, correctAnswers: ['H2O', 'water'] },
  { type: 'short-answer', text: 'Explain briefly', marks: 5 },
  { type: 'long-answer', text: 'Explain fully', marks: 10 },
  { type: 'numerical', text: 'Numerical response', marks: 3, correctAnswer: 4.5, tolerance: 0.01 },
  { type: 'matching', text: 'Match countries', marks: 4, pairs: [{ left: 'Denmark', right: 'Copenhagen' }, { left: 'India', right: 'New Delhi' }] }
];
const paper = () => ({ ...normalizeExamQuestions(source), passingMarks: 20 });
const correctAnswers = paper => paper.questions.map(question => ({
  questionId: question.id,
  ...(['mcq', 'multiple-select', 'true-false'].includes(question.type) ? { optionIds: question.correctOptionIds } :
    question.type === 'numerical' ? { number: 4.505 } : question.type === 'matching' ? { matches: question.correctPairs } :
      { text: question.type === 'fill-blank' ? ' WATER ' : 'Written student response' })
}));

test('eight examination question types preserve explicit keys and exclude keys from student questions', () => {
  const saved = paper();
  assert.equal(saved.maximumMarks, 33);
  assert.deepEqual(editableExamQuestions(saved), source.map(question => ({ ...question, explanation: question.explanation || '' })));
  const safe = studentExamQuestions(saved);
  for (const question of safe) {
    for (const key of ['correctOptionIds', 'acceptedTexts', 'correctNumber', 'tolerance', 'correctPairs', 'explanation']) assert.equal(question[key], undefined);
  }
  assert.ok(saved.questions[7].leftItems.every(left => !saved.questions[7].rightItems.some(right => right.id === left.id)));
});

test('automatic evaluation never publishes an incomplete descriptive total and manual grading uses bounded marks', () => {
  const saved = paper(), answers = correctAnswers(saved);
  const partial = evaluateExam(saved, answers);
  assert.equal(partial.autoMarks, 18);
  assert.equal(partial.evaluated, false);
  assert.equal(partial.obtainedMarks, null);
  assert.equal(partial.passed, null);
  const grades = [{ questionId: saved.questions[4].id, marks: 4, feedback: 'Clear answer' }, { questionId: saved.questions[5].id, marks: 8 }];
  const complete = evaluateExam(saved, answers, grades);
  assert.equal(complete.obtainedMarks, 30);
  assert.equal(complete.percentage, 90.91);
  assert.equal(complete.passed, true);
  assert.equal(complete.grade, 'A');
  assert.throws(() => evaluateExam(saved, answers, [grades[0], grades[0]]), { status: 400 });
  assert.throws(() => evaluateExam(saved, answers, [{ ...grades[0], marks: 6 }, grades[1]]), { status: 400 });
  assert.throws(() => evaluateExam(saved, answers, [grades[0]]), { status: 400 });
});

test('duplicate, unknown, ambiguous and overlong examination data cannot inflate scores', () => {
  const saved = paper(), answers = correctAnswers(saved);
  const bad = answer => assert.throws(() => normalizeExamDraft(saved, [answer]), { status: 400 });
  bad({ ...answers[1], optionIds: [answers[1].optionIds[0], answers[1].optionIds[0]] });
  bad({ ...answers[0], optionIds: ['unknown'] });
  bad({ ...answers[6], number: Infinity });
  bad({ ...answers[7], matches: [answers[7].matches[0], answers[7].matches[0]] });
  bad({ ...answers[4], text: 'x'.repeat(10001) });
  bad({ ...answers[4], awardedMarks: 5 });
  assert.throws(() => normalizeExamDraft(saved, [answers[0], answers[0]]), { status: 400 });
  assert.throws(() => normalizeExamDraft(saved, [], [saved.questions[0].id, saved.questions[0].id]), { status: 400 });
  for (const question of [
    { ...source[0], correctAnswers: [] }, { ...source[0], correctAnswers: [0, 1] }, { ...source[0], options: ['Same', ' same '] },
    { ...source[0], marks: 0.5 }, { ...source[2], correctAnswer: 'false' }, { ...source[6], tolerance: -1 },
    { ...source[7], pairs: [{ left: 'A', right: 'B' }, { left: 'A', right: 'C' }] }
  ]) assert.throws(() => normalizeExamQuestions([question]), { status: 400 });
});

test('multi-select and matching are all-or-nothing and display rounding cannot change pass status', () => {
  const saved = paper();
  const answer = correctAnswers(saved);
  const scored = evaluateExam(saved, [
    { ...answer[1], optionIds: answer[1].optionIds.slice(0, 1) },
    { ...answer[7], matches: answer[7].matches.slice(0, 1) }
  ]);
  assert.equal(scored.autoMarks, 0);
  const boundary = { ...normalizeExamQuestions([
    { ...source[0], marks: 1000 }, { ...source[0], marks: 1000 }, { ...source[0], marks: 1 }
  ]), passingMarks: 2001 };
  const twoCorrect = boundary.questions.slice(0, 2).map(question => ({ questionId: question.id, optionIds: question.correctOptionIds }));
  assert.equal(evaluateExam(boundary, twoCorrect).passed, false);
});

test('numerical absolute tolerance includes the exact decimal boundary without accepting values beyond it', () => {
  const saved = { ...normalizeExamQuestions([{ type: 'numerical', text: 'Inclusive tolerance', marks: 1, correctAnswer: 1, tolerance: 0.1 }]), passingMarks: 1 };
  const answer = number => [{ questionId: saved.questions[0].id, number }];
  assert.equal(evaluateExam(saved, answer(1.1)).obtainedMarks, 1);
  assert.equal(evaluateExam(saved, answer(1.1000000000000003)).obtainedMarks, 0);
  assert.equal(evaluateExam(saved, answer(0.9)).obtainedMarks, 1);
});
