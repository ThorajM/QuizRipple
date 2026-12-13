import Papa from 'papaparse';

export const MAX_QUESTIONS = 200;
export const MAX_QUESTION_FILE_BYTES = 10 * 1024 * 1024;

const examFields = {
  mcq: ['options', 'correctAnswers'],
  'multiple-select': ['options', 'correctAnswers'],
  'true-false': ['correctAnswer'],
  'fill-blank': ['correctAnswers'],
  'short-answer': [],
  'long-answer': [],
  numerical: ['correctAnswer', 'tolerance'],
  matching: ['pairs']
};

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const looksLikeJson = value => value.startsWith('[') || value.startsWith('{');
const normalizedText = value => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const validText = (value, maximum) => typeof value === 'string' && !!value.trim() && value.length <= maximum;
const finite = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;

function ensure(ok, message) {
  if (!ok) throw new Error(message);
}

function distinctTextList(values, label, minimum) {
  ensure(Array.isArray(values) && values.length >= minimum && values.length <= 10 &&
    values.every(value => validText(value, 500)), label + ' needs ' + minimum + '–10 entries of up to 500 characters.');
  ensure(new Set(values.map(normalizedText)).size === values.length, label + ' must contain distinct text.');
}

function validateExamQuestion(question) {
  ensure(isRecord(question) && Object.hasOwn(examFields, question.type), 'Choose a supported examination question type.');
  const { type, text, marks, explanation, options, correctAnswers, correctAnswer, tolerance, pairs } = question;
  const allowed = ['type', 'text', 'marks', 'explanation', ...examFields[type]];
  const unsupported = Object.keys(question).find(key => !allowed.includes(key));
  ensure(!unsupported, 'Unexpected field "' + unsupported + '" for ' + type + '.');
  ensure(validText(text, 6000), 'Add question text of up to 6000 characters.');
  ensure(integer(marks, 1, 1000), 'Marks must be a whole number from 1 to 1000.');
  ensure(explanation === undefined || (typeof explanation === 'string' && explanation.length <= 2000),
    'The explanation or rubric must be text of up to 2000 characters.');

  if (type === 'mcq' || type === 'multiple-select') {
    distinctTextList(options, 'Options', 2);
    ensure(Array.isArray(correctAnswers) && correctAnswers.length >= 1 &&
      (type !== 'mcq' || correctAnswers.length === 1) && new Set(correctAnswers).size === correctAnswers.length &&
      correctAnswers.every(index => integer(index, 0, options.length - 1)),
    type === 'mcq' ? 'Choose exactly one correct option.' : 'Choose valid, distinct correct options.');
  } else if (type === 'true-false') {
    ensure(typeof correctAnswer === 'boolean', 'The correct answer must be true or false.');
  } else if (type === 'fill-blank') {
    distinctTextList(correctAnswers, 'Accepted answers', 1);
  } else if (type === 'numerical') {
    ensure(finite(correctAnswer, -1e12, 1e12), 'Enter a correct number between −1 trillion and 1 trillion.');
    ensure(tolerance === undefined || finite(tolerance, 0, 1e9), 'Enter a tolerance between 0 and 1 billion.');
  } else if (type === 'matching') {
    ensure(Array.isArray(pairs) && pairs.every(pair => isRecord(pair) && Object.keys(pair).every(key => key === 'left' || key === 'right')),
      'Provide matching pairs with a left and a right entry.');
    distinctTextList(pairs.map(pair => pair.left), 'Left matching items', 2);
    distinctTextList(pairs.map(pair => pair.right), 'Right matching items', 2);
  }
}

function validateAssessmentQuestion(question, id, questionIds) {
  ensure(isRecord(question) && (!question.type || question.type === 'mcq'), 'Assessments use single-answer multiple-choice questions.');
  ensure(typeof question.text === 'string' && !!question.text.trim(), 'Add question text.');
  ensure(typeof id === 'string' && !!id.trim() && !questionIds.has(id), 'Question IDs must be unique and non-empty.');
  questionIds.add(id);
  const { options, points = 1, difficulty = 'medium' } = question;
  ensure(Array.isArray(options) && options.length >= 2 && options.length <= 10, 'Provide 2–10 options.');
  ensure(finite(points, Number.MIN_VALUE, 10000), 'Points must be greater than 0 and at most 10000.');
  ensure(['easy', 'medium', 'hard'].includes(difficulty), 'Difficulty must be easy, medium or hard.');
  const optionIds = new Set();
  for (const [index, option] of options.entries()) {
    ensure(isRecord(option) && typeof option.text === 'string' && !!option.text.trim(), 'Every option needs text.');
    const optionId = option.id === undefined ? 'o' + (index + 1) : option.id;
    ensure(typeof optionId === 'string' && !!optionId.trim() && !optionIds.has(optionId), 'Option IDs must be unique and non-empty.');
    optionIds.add(optionId);
    ensure(option.correct === undefined || typeof option.correct === 'boolean', 'Use true or false for option correctness.');
  }
  ensure(options.filter(option => option.correct).length === 1, 'Choose exactly one correct option.');
}

export function validateQuestions(questions, kind, label = index => 'Question ' + (index + 1)) {
  ensure(Array.isArray(questions) && questions.length > 0 && questions.length <= MAX_QUESTIONS, 'Provide 1–200 questions.');
  const ids = new Set();
  questions.forEach((question, index) => {
    try {
      if (kind === 'exam') validateExamQuestion(question);
      else validateAssessmentQuestion(question, question?.id === undefined ? 'q' + (index + 1) : question.id, ids);
    } catch (error) {
      throw new Error(label(index) + ': ' + error.message);
    }
  });
  return questions;
}

const commonHeaders = {
  text: 'question', prompt: 'question', answer: 'correct', correctanswer: 'correct',
  rubric: 'explanation'
};
const normalizeHeader = (kind, value) => {
  const key = value.toLowerCase().replace(/[\s_-]+/g, '');
  if (/^[a-j]$/.test(key)) return 'option' + (key.charCodeAt(0) - 96);
  if (kind === 'assessment' && key === 'marks') return 'points';
  return Object.hasOwn(commonHeaders, key) ? commonHeaders[key] : key;
};

const numberCell = (value, label) => {
  ensure(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value), 'Enter a number in the ' + label + ' column.');
  return Number(value);
};

function readNumberedCells(row, prefix) {
  const cells = Array.from({ length: 10 }, (_, index) => row[prefix + (index + 1)] || '');
  while (cells.length && !cells[cells.length - 1]) cells.pop();
  return cells;
}

function examCsvQuestion(row) {
  const { type, question: text, marks, explanation, correct, tolerance } = row;
  const question = { type: type?.toLowerCase(), text, marks: numberCell(marks, 'marks') };
  ensure(Object.hasOwn(examFields, question.type), 'Choose a supported examination question type.');
  const options = readNumberedCells(row, 'option');
  const left = readNumberedCells(row, 'left');
  const right = readNumberedCells(row, 'right');
  ensure(!options.length || ['mcq', 'multiple-select'].includes(question.type), 'Option columns are only used for choice questions.');
  ensure((!left.length && !right.length) || question.type === 'matching', 'Left and right columns are only used for matching questions.');
  ensure(!tolerance || question.type === 'numerical', 'Tolerance is only used for numerical questions.');
  ensure(!correct || (!['matching', 'short-answer', 'long-answer'].includes(question.type)),
    'Leave the correct column empty for matching and written questions. Use pairs or an explanation as appropriate.');
  if (explanation) question.explanation = explanation;
  switch (question.type) {
    case 'mcq':
    case 'multiple-select':
      question.options = options;
      question.correctAnswers = (correct || '').split('|').map(value => {
        const position = value.trim();
        ensure(/^\d+$/.test(position), 'Use option numbers starting at 1 in the correct column. Separate multiple numbers with |.');
        return Number(position) - 1;
      });
      break;
    case 'true-false':
      ensure(/^(true|false)$/i.test(correct || ''), 'Enter True or False in the correct column.');
      question.correctAnswer = correct.toLowerCase() === 'true';
      break;
    case 'fill-blank':
      question.correctAnswers = (correct || '').split('|').map(answer => answer.trim());
      break;
    case 'numerical':
      question.correctAnswer = numberCell(correct, 'correct');
      if (tolerance) question.tolerance = numberCell(tolerance, 'tolerance');
      break;
    case 'matching': {
      ensure(left.length === right.length, 'Provide a left and right item for every matching pair.');
      question.pairs = left.map((entry, index) => ({ left: entry, right: right[index] }));
      break;
    }
    default:
      break;
  }
  return question;
}

function assessmentCsvQuestion(row) {
  ensure(!row.type || row.type.toLowerCase() === 'mcq', 'Assessments use single-answer multiple-choice questions.');
  const options = readNumberedCells(row, 'option').filter(Boolean);
  const correct = (row.correct || '').toLowerCase();
  ensure(correct && options.filter(option => option.toLowerCase() === correct).length === 1,
    'The correct column must match exactly one option’s text.');
  return {
    text: row.question,
    options: options.map(text => ({ text, correct: text.toLowerCase() === correct })),
    ...(row.points ? { points: numberCell(row.points, 'points') } : {}),
    ...(row.difficulty ? { difficulty: row.difficulty.toLowerCase() } : {}),
    ...(row.explanation ? { explanation: row.explanation } : {})
  };
}

function parseCsv(source, kind) {
  const { data, errors } = Papa.parse(source, { delimitersToGuess: [',', ';', '\t'] });
  const failure = errors.find(error => error.code !== 'UndetectableDelimiter');
  ensure(!failure, failure && 'CSV row ' + ((failure.row ?? 0) + 1) + ': ' + failure.message);
  const populated = data.map((cells, index) => ({ cells: cells.map(cell => cell.trim()), index: index + 1 }))
    .filter(({ cells }) => cells.some(Boolean));
  const header = populated.shift();
  ensure(header && populated.length, 'The CSV needs a header and at least one question row.');
  ensure(populated.length <= MAX_QUESTIONS, 'Provide 1–200 questions.');
  const headers = header.cells.map(value => normalizeHeader(kind, value));
  ensure(headers.every(Boolean) && new Set(headers).size === headers.length, 'CSV column headings must be unique and non-empty.');
  ensure(headers.every(key => {
    const numbered = /^(?:option|left|right)(\d+)$/.exec(key);
    return !numbered || /^(?:[1-9]|10)$/.test(numbered[1]);
  }), 'Numbered option and pair columns must use numbers 1 through 10.');
  ensure(kind !== 'assessment' || !headers.some(key => /^(left\d+|right\d+|tolerance)$/.test(key)),
    'This CSV uses examination columns. Use the Assessment CSV template for a multiple-choice assessment.');
  const required = kind === 'exam' ? ['type', 'question', 'marks'] : ['question', 'option1', 'option2', 'correct'];
  const missing = required.filter(name => !headers.includes(name));
  ensure(!missing.length, 'Missing CSV column' + (missing.length > 1 ? 's' : '') + ': ' + missing.join(', ') + '. Start from the available template.');
  const questions = populated.map(({ cells, index }) => {
    try {
      ensure(cells.length <= headers.length, 'This row has more fields than the header. Quote text containing the separator.');
      const row = Object.fromEntries(headers.map((key, column) => [key, cells[column] || '']));
      return kind === 'exam' ? examCsvQuestion(row) : assessmentCsvQuestion(row);
    } catch (error) {
      throw new Error('CSV row ' + index + ': ' + error.message);
    }
  });
  return { format: 'CSV', questions: validateQuestions(questions, kind, index => 'CSV row ' + populated[index].index) };
}

function parseJson(source, kind) {
  let parsed;
  try { parsed = JSON.parse(source); }
  catch { throw new Error('The JSON is incomplete or invalid. Check commas, quotation marks and brackets.'); }
  const questions = Array.isArray(parsed) ? parsed
    : isRecord(parsed) && Object.hasOwn(parsed, 'questions') ? parsed.questions
      : kind === 'assessment' && isRecord(parsed) ? [parsed] : null;
  ensure(Array.isArray(questions), 'Use a JSON question array or an object with a questions array.');
  const metadata = kind === 'assessment' && isRecord(parsed) && Array.isArray(parsed.questions)
    ? Object.fromEntries(['title', 'subject', 'description', 'timeLimit', 'passingScore']
      .filter(key => parsed[key] !== undefined).map(key => [key, parsed[key]]))
    : {};
  ensure(['title', 'subject', 'description'].every(key => metadata[key] === undefined || typeof metadata[key] === 'string'),
    'Assessment title, subject and description must be text.');
  ensure(metadata.timeLimit === undefined || integer(metadata.timeLimit, 60, 14400), 'Assessment timeLimit must be 60–14400 seconds.');
  ensure(metadata.passingScore === undefined || finite(metadata.passingScore, 0, 100), 'Assessment passingScore must be 0–100.');
  return { format: 'JSON', questions: validateQuestions(questions, kind), metadata };
}

export function parseQuestionFile(text, kind, filename = '') {
  const source = text.replace(/^\uFEFF/, '').trimStart();
  ensure(source.trim(), 'This file does not contain any questions.');
  return looksLikeJson(source) || /\.json$/i.test(filename) ? parseJson(source, kind) : parseCsv(source, kind);
}

export function parsePastedQuestions(text, kind) {
  const source = text.trim().replace(/^\uFEFF/, '');
  ensure(source, 'Paste at least one question.');
  if (kind === 'exam' || looksLikeJson(source)) return parseJson(source, kind);
  const questions = source.split(/\r?\n[ \t]*\r?\n/).map(block => {
    const [question, ...lines] = block.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    return {
      text: question,
      options: lines.map(line => ({
        text: line.replace(/^\[[x ]\]\s*/i, '').replace(/^[A-D][).]\s*/i, ''),
        correct: /^\[x\]/i.test(line)
      }))
    };
  });
  return { format: 'text', questions: validateQuestions(questions, kind) };
}
