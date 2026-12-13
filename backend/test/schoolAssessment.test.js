const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeQuestions, scoreAnswers } = require('../services/schoolAssessment');

const question = () => ({
  text: 'Which is even?',
  options: [{ text: '2', correct: true }, { text: '3', correct: false }]
});

test('question imports reject ambiguous answers instead of silently changing them', () => {
  for (const questions of [
    [],
    [question(), { ...question(), id: 'q1' }],
    [{ ...question(), options: [{ text: '2', correct: 'false' }, { text: '3' }] }],
    [{ ...question(), options: [{ text: '2' }, { text: '3' }] }],
    [{ ...question(), options: [{ text: '2', correct: true }, { text: '3', correct: true }] }],
    [{ ...question(), options: [{ id: 'a', text: '2', correct: true }, { id: 'a', text: '3' }] }],
    [{ ...question(), text: ' ' }],
    [{ ...question(), points: -1 }],
    [{ ...question(), points: 10001 }],
    [{ ...question(), type: 'long' }]
  ]) {
    assert.throws(() => normalizeQuestions(questions), error => error.status === 400);
  }
});

test('weighted grading rejects duplicate, unknown and malformed answers', () => {
  const quiz = {
    passingScore: 70,
    questions: normalizeQuestions([{ ...question(), points: 3 }, { ...question(), points: 1 }])
  };
  const result = scoreAnswers(quiz, [{ questionId: 'q1', optionId: 'o1' }]);
  assert.equal(result.percentage, 75);
  assert.equal(result.earnedPoints, 3);
  assert.equal(result.totalPoints, 4);
  assert.equal(result.answeredQuestions, 1);
  assert.equal(result.passed, true);
  assert.equal(scoreAnswers(quiz, []).percentage, 0);
  for (const answers of [
    [{ questionId: 'q1', optionId: 'o1' }, { questionId: 'q1', optionId: 'o1' }],
    [{ questionId: 'q3', optionId: 'o1' }],
    [{ questionId: 'q1', optionId: 'missing' }],
    [null], null
  ]) assert.throws(() => scoreAnswers(quiz, answers), error => error.status === 400);
});

test('a rounded display percentage cannot turn a failing score into a pass', () => {
  const quiz = { passingScore: 67, questions: normalizeQuestions([{ ...question(), points: 2 }, question()]) };
  const result = scoreAnswers(quiz, [{ questionId: 'q1', optionId: 'o1' }]);
  assert.equal(result.percentage, 67);
  assert.equal(result.passed, false);
});
