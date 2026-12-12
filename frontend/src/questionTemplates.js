import Papa from 'papaparse';

const exams = [
  { type: 'mcq', text: 'After buying 3 notebooks at ₹20 each, how much did Maya spend?', marks: 1,
    options: ['₹20', '₹60', '₹80'], correctAnswers: [1] },
  { type: 'multiple-select', text: 'Select all the prime numbers.', marks: 2, options: ['2', '4', '5', '9'], correctAnswers: [0, 2] },
  { type: 'true-false', text: 'A square has four equal sides.', marks: 1, correctAnswer: true },
  { type: 'fill-blank', text: 'The force pulling objects toward Earth is called ____.', marks: 1, correctAnswers: ['gravity', 'gravitation'] },
  { type: 'short-answer', text: 'Explain why 3/4 is greater than 1/2.', marks: 3, explanation: 'Award credit for using a common denominator or an equivalent diagram.' },
  { type: 'long-answer', text: 'Explain the main stages of the water cycle.', marks: 5, explanation: 'Award marks for evaporation, condensation, precipitation, collection, and a clear explanation.' },
  { type: 'numerical', text: 'Round 10 divided by 3 to two decimal places.', marks: 2, correctAnswer: 3.33, tolerance: 0.01 },
  { type: 'matching', text: 'Match the shape to its number of sides.', marks: 2, pairs: [{ left: 'Triangle', right: '3' }, { left: 'Pentagon', right: '5' }] }
];

const assessment = [
  { text: 'If a basket has apples, oranges, and pears, how many types of fruit are there?', points: 1, difficulty: 'easy',
    options: [{ text: 'Two', correct: false }, { text: 'Three', correct: true }, { text: 'Four', correct: false }] },
  { text: 'What does the word "predict" mean?', points: 2, difficulty: 'medium',
    options: [{ text: 'Say what may happen', correct: true }, { text: 'Remember the past', correct: false }, { text: 'Describe a colour', correct: false }] }
];

function examRow(question) {
  const { correctAnswer, correctAnswers, options, pairs } = question;
  const correct = options ? correctAnswers.map(index => index + 1).join('|') : correctAnswers?.join('|') ?? correctAnswer ?? '';
  return [
    question.type, question.text, question.marks, correct,
    ...Array.from({ length: 4 }, (_, index) => options?.[index] ?? ''),
    pairs?.[0].left ?? '', pairs?.[0].right ?? '', pairs?.[1].left ?? '', pairs?.[1].right ?? '',
    question.tolerance ?? '', question.explanation ?? ''
  ];
}

const templates = {
  exam: {
    filename: 'examination-question-template',
    questions: exams,
    csv: {
      fields: ['type', 'question', 'marks', 'correct', 'option1', 'option2', 'option3', 'option4',
        'left1', 'right1', 'left2', 'right2', 'tolerance', 'explanation'],
      data: exams.map(examRow)
    }
  },
  assessment: {
    filename: 'assessment-question-template',
    questions: assessment,
    csv: {
      fields: ['question', 'option1', 'option2', 'option3', 'option4', 'correct', 'points', 'difficulty'],
      data: assessment.map(question => [
        question.text,
        ...Array.from({ length: 4 }, (_, index) => question.options[index]?.text ?? ''),
        question.options.find(option => option.correct).text, question.points, question.difficulty
      ])
    }
  }
};

export function questionTemplate(kind, format) {
  const template = templates[kind];
  const csv = format === 'csv';
  return {
    name: template.filename + '.' + format,
    mime: csv ? 'text/csv' : 'application/json',
    content: csv ? '\uFEFF' + Papa.unparse(template.csv) : JSON.stringify(template.questions, null, 2) + '\n'
  };
}
