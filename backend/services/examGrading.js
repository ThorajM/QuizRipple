const crypto = require('crypto');
const { fail } = require('./schoolAccess');

const questionTypes = ['mcq', 'multiple-select', 'true-false', 'fill-blank', 'short-answer', 'long-answer', 'numerical', 'matching'];
const isManual = question => ['short-answer', 'long-answer'].includes(question.type);
const exact = (value, fields) => {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !fields.includes(key))) fail(400, 'Unsupported or protected examination fields');
};
const text = (value, label, maximum, optional = false) => {
  if (optional && value === undefined) return '';
  if (typeof value !== 'string' || value.length > maximum || (!optional && !value.trim())) fail(400, `${label} must contain ${optional ? '0' : '1'}-${maximum} characters`);
  return value.trim();
};
const integer = (value, label, minimum, maximum) => {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) fail(400, `${label} must be an integer from ${minimum} to ${maximum}`);
  return value;
};
const finite = (value, label, minimum, maximum) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) fail(400, `${label} must be a finite number from ${minimum} to ${maximum}`);
  return value;
};
const normalizedText = value => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const id = () => crypto.randomBytes(12).toString('hex');
const distinctTexts = (values, minimum, maximum, label) => {
  if (!Array.isArray(values) || values.length < minimum || values.length > maximum) fail(400, `${label} needs ${minimum}-${maximum} entries`);
  const result = values.map(value => text(value, label, 500));
  if (new Set(result.map(normalizedText)).size !== result.length) fail(400, `${label} must contain distinct text`);
  return result;
};
const choice = value => ({ id: id(), text: value });
const sameSet = (actual, expected) => actual.length === expected.length && expected.every(value => actual.includes(value));
const withinTolerance = (actual, expected, tolerance) => {
  // Compare canonical decimal values without moving the inclusive boundary through binary subtraction.
  const parts = [actual, expected, tolerance].map(value => {
    const [mantissa, exponent = '0'] = String(value).split('e');
    const [whole, fraction = ''] = mantissa.split('.');
    return { units: BigInt(whole + fraction), scale: fraction.length - Number(exponent) };
  });
  const scale = Math.max(...parts.map(part => part.scale));
  const [value, answer, allowed] = parts.map(part => part.units * 10n ** BigInt(scale - part.scale));
  const difference = value - answer;
  return (difference < 0n ? -difference : difference) <= allowed;
};

function normalizeExamQuestions(input) {
  if (!Array.isArray(input) || !input.length || input.length > 200) fail(400, 'Provide 1-200 complete examination questions');
  const questions = input.map((raw, index) => {
    if (!raw || !questionTypes.includes(raw.type)) fail(400, `Question ${index + 1} needs a supported question type`);
    const additional = {
      mcq: ['options', 'correctAnswers'], 'multiple-select': ['options', 'correctAnswers'],
      'true-false': ['correctAnswer'], 'fill-blank': ['correctAnswers'],
      numerical: ['correctAnswer', 'tolerance'], matching: ['pairs'],
      'short-answer': [], 'long-answer': []
    }[raw.type];
    exact(raw, ['type', 'text', 'marks', 'explanation', ...additional]);
    const result = { id: id(), type: raw.type, text: text(raw.text, 'Question text', 6000),
      marks: integer(raw.marks, 'Question marks', 1, 1000), explanation: text(raw.explanation, 'Explanation/rubric', 2000, true) };
    if (['mcq', 'multiple-select'].includes(raw.type)) {
      result.options = distinctTexts(raw.options, 2, 10, 'Choice options').map(choice);
      if (!Array.isArray(raw.correctAnswers) || raw.correctAnswers.length < 1 ||
          raw.correctAnswers.length > (raw.type === 'mcq' ? 1 : result.options.length) ||
          new Set(raw.correctAnswers).size !== raw.correctAnswers.length) fail(400, 'Choose distinct correct option indexes; MCQ needs exactly one');
      result.correctOptionIds = raw.correctAnswers.map(value => result.options[integer(value, 'Correct option index', 0, result.options.length - 1)].id);
    } else if (raw.type === 'true-false') {
      if (typeof raw.correctAnswer !== 'boolean') fail(400, 'True/false questions require an explicit boolean correct answer');
      result.options = ['True', 'False'].map(choice);
      result.correctOptionIds = [result.options[raw.correctAnswer ? 0 : 1].id];
    } else if (raw.type === 'fill-blank') result.acceptedTexts = distinctTexts(raw.correctAnswers, 1, 10, 'Accepted blank answers');
    else if (raw.type === 'numerical') {
      result.correctNumber = finite(raw.correctAnswer, 'Correct numerical answer', -1e12, 1e12);
      result.tolerance = finite(raw.tolerance === undefined ? 0 : raw.tolerance, 'Numerical absolute tolerance', 0, 1e9);
    } else if (raw.type === 'matching') {
      if (!Array.isArray(raw.pairs) || raw.pairs.length < 2 || raw.pairs.length > 10) fail(400, 'Matching questions require 2-10 correct pairs');
      raw.pairs.forEach(pair => exact(pair, ['left', 'right']));
      result.leftItems = distinctTexts(raw.pairs.map(pair => pair.left), 2, 10, 'Left matching items').map(choice);
      result.rightItems = distinctTexts(raw.pairs.map(pair => pair.right), 2, 10, 'Right matching items').map(choice);
      result.correctPairs = result.leftItems.map((left, index) => ({ leftId: left.id, rightId: result.rightItems[index].id }));
      for (let index = result.rightItems.length - 1; index > 0; index--) {
        const other = crypto.randomInt(index + 1);
        [result.rightItems[index], result.rightItems[other]] = [result.rightItems[other], result.rightItems[index]];
      }
    }
    return result;
  });
  if (Buffer.byteLength(JSON.stringify(questions)) > 1500000) fail(400, 'Examination questions exceed the 1.5 MB structured-paper limit');
  return { questions, maximumMarks: questions.reduce((sum, question) => sum + question.marks, 0) };
}

function editableExamQuestions(paper) {
  return paper.questions.map(question => {
    const result = { type: question.type, text: question.text, marks: question.marks, explanation: question.explanation };
    if (['mcq', 'multiple-select'].includes(question.type)) {
      result.options = question.options.map(option => option.text);
      result.correctAnswers = question.correctOptionIds.map(id => question.options.findIndex(option => option.id === id));
    } else if (question.type === 'true-false') result.correctAnswer = question.correctOptionIds[0] === question.options[0].id;
    else if (question.type === 'fill-blank') result.correctAnswers = [...question.acceptedTexts];
    else if (question.type === 'numerical') { result.correctAnswer = question.correctNumber; result.tolerance = question.tolerance; }
    else if (question.type === 'matching') result.pairs = question.leftItems.map(left => ({
      left: left.text, right: question.rightItems.find(right => right.id === question.correctPairs.find(pair => pair.leftId === left.id).rightId).text
    }));
    return result;
  });
}

const studentExamQuestions = paper => paper.questions.map(question => ({
  id: question.id, type: question.type, text: question.text, marks: question.marks,
  ...(question.options?.length ? { options: question.options.map(option => ({ id: option.id, text: option.text })) } : {}),
  ...(question.type === 'matching' ? {
    leftItems: question.leftItems.map(item => ({ id: item.id, text: item.text })),
    rightItems: question.rightItems.map(item => ({ id: item.id, text: item.text }))
  } : {})
}));

function normalizeExamDraft(paper, answers, reviewQuestionIds = []) {
  if (!Array.isArray(answers) || answers.length > paper.questions.length) fail(400, 'Answers must be a bounded question-answer array');
  if (!Array.isArray(reviewQuestionIds) || reviewQuestionIds.length > paper.questions.length ||
      new Set(reviewQuestionIds).size !== reviewQuestionIds.length ||
      reviewQuestionIds.some(id => !paper.questions.some(question => question.id === id))) fail(400, 'Review markers must reference distinct examination questions');
  const entries = new Map();
  for (const raw of answers) {
    const question = paper.questions.find(question => question.id === raw?.questionId);
    if (!question || entries.has(question.id)) fail(400, 'Unknown or duplicate examination answer');
    let result = { questionId: question.id }, empty = false;
    if (['mcq', 'multiple-select', 'true-false'].includes(question.type)) {
      exact(raw, ['questionId', 'optionIds']);
      if (!Array.isArray(raw.optionIds) || raw.optionIds.length > (question.type === 'multiple-select' ? question.options.length : 1) ||
          new Set(raw.optionIds).size !== raw.optionIds.length ||
          raw.optionIds.some(id => !question.options.some(option => option.id === id))) fail(400, 'Answer contains invalid or duplicate choices');
      result.optionIds = question.options.filter(option => raw.optionIds.includes(option.id)).map(option => option.id);
      empty = result.optionIds.length === 0;
    } else if (question.type === 'numerical') {
      exact(raw, ['questionId', 'number']);
      result.number = finite(raw.number, 'Numerical response', -1e12, 1e12);
    } else if (question.type === 'matching') {
      exact(raw, ['questionId', 'matches']);
      if (!Array.isArray(raw.matches) || raw.matches.length > question.leftItems.length) fail(400, 'Provide a bounded matching response');
      const left = new Set(), right = new Set();
      for (const pair of raw.matches) {
        exact(pair, ['leftId', 'rightId']);
        if (!question.leftItems.some(item => item.id === pair.leftId) || !question.rightItems.some(item => item.id === pair.rightId) ||
            left.has(pair.leftId) || right.has(pair.rightId)) fail(400, 'Matching responses must use valid distinct left/right items');
        left.add(pair.leftId); right.add(pair.rightId);
      }
      result.matches = question.leftItems.filter(item => left.has(item.id)).map(item => {
        const pair = raw.matches.find(pair => pair.leftId === item.id);
        return { leftId: pair.leftId, rightId: pair.rightId };
      });
      empty = result.matches.length === 0;
    } else {
      exact(raw, ['questionId', 'text']);
      text(raw.text, 'Written response', question.type === 'fill-blank' ? 500 : 10000, true);
      result.text = raw.text === undefined ? '' : raw.text;
      empty = !result.text.trim();
    }
    entries.set(question.id, empty ? null : result);
  }
  const normalized = paper.questions.map(question => entries.get(question.id)).filter(Boolean);
  if (Buffer.byteLength(JSON.stringify(normalized)) > 500000) fail(400, 'Saved responses exceed the 500 KB draft limit');
  return { answers: normalized, reviewQuestionIds: paper.questions.filter(question => reviewQuestionIds.includes(question.id)).map(question => question.id) };
}

function evaluateExam(paper, input, manualGrades) {
  const answers = normalizeExamDraft(paper, input).answers, grades = new Map();
  const manual = paper.questions.filter(isManual);
  if (manualGrades !== undefined) {
    if (!Array.isArray(manualGrades) || manualGrades.length !== manual.length) fail(400, 'Evaluate every descriptive question exactly once');
    for (const grade of manualGrades) {
      exact(grade, ['questionId', 'marks', 'feedback']);
      const question = manual.find(question => question.id === grade.questionId);
      if (!question || grades.has(question.id)) fail(400, 'Only distinct descriptive questions can receive manual marks');
      grades.set(question.id, { marks: integer(grade.marks, 'Awarded marks', 0, question.marks), feedback: text(grade.feedback, 'Evaluation feedback', 2000, true) });
    }
  }
  let autoMarks = 0;
  const scoreDetails = paper.questions.map(question => {
    const answer = answers.find(answer => answer.questionId === question.id);
    if (isManual(question)) return { questionId: question.id, maximumMarks: question.marks,
      awardedMarks: grades.has(question.id) ? grades.get(question.id).marks : null, feedback: grades.get(question.id)?.feedback || '' };
    let correct = false;
    if (answer) {
      if (['mcq', 'multiple-select', 'true-false'].includes(question.type)) correct = sameSet(answer.optionIds, question.correctOptionIds);
      else if (question.type === 'fill-blank') correct = question.acceptedTexts.some(value => normalizedText(value) === normalizedText(answer.text));
      else if (question.type === 'numerical') correct = withinTolerance(answer.number, question.correctNumber, question.tolerance);
      else if (question.type === 'matching') correct = answer.matches.length === question.correctPairs.length &&
        question.correctPairs.every(pair => answer.matches.some(answer => answer.leftId === pair.leftId && answer.rightId === pair.rightId));
    }
    const awardedMarks = correct ? question.marks : 0;
    autoMarks += awardedMarks;
    return { questionId: question.id, maximumMarks: question.marks, awardedMarks, feedback: '' };
  });
  const evaluated = scoreDetails.every(detail => detail.awardedMarks !== null);
  const obtainedMarks = evaluated ? scoreDetails.reduce((sum, detail) => sum + detail.awardedMarks, 0) : null;
  const passed = evaluated ? obtainedMarks >= paper.passingMarks : null;
  const grade = !evaluated ? null : !passed ? 'F' : obtainedMarks * 100 >= paper.maximumMarks * 90 ? 'A'
    : obtainedMarks * 100 >= paper.maximumMarks * 80 ? 'B' : obtainedMarks * 100 >= paper.maximumMarks * 70 ? 'C'
      : obtainedMarks * 100 >= paper.maximumMarks * 60 ? 'D' : 'P';
  return { answers, scoreDetails, autoMarks, evaluated, obtainedMarks,
    percentage: evaluated ? Math.round(obtainedMarks / paper.maximumMarks * 10000) / 100 : null, passed, grade };
}

module.exports = { questionTypes, isManual, exact, text, integer, normalizeExamQuestions, editableExamQuestions, studentExamQuestions, normalizeExamDraft, evaluateExam };
