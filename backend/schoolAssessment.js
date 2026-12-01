const invalid = message => {
  const error = new Error(message);
  error.status = 400;
  throw error;
};

const normalizeQuestions = (questions, subject) => {
  if (!Array.isArray(questions) || !questions.length || questions.length > 200) {
    invalid('Provide between 1 and 200 questions');
  }
  const ids = new Set();
  return questions.map((question, index) => {
    if (!question || typeof question !== 'object') invalid(`Question ${index + 1} is invalid`);
    const id = question.id === undefined ? `q${index + 1}` : question.id;
    if (typeof id !== 'string' || !id.trim() || ids.has(id)) invalid('Question IDs must be unique non-empty strings');
    ids.add(id);
    if (typeof question.text !== 'string' || !question.text.trim()) invalid(`Question ${index + 1} needs text`);
    if (question.type && question.type !== 'mcq') invalid('School tests currently support single-answer multiple choice only');
    const points = question.points === undefined ? 1 : question.points;
    if (typeof points !== 'number' || !Number.isFinite(points) || points <= 0 || points > 10000) invalid('Question points must be greater than 0 and no more than 10000');
    if (!Array.isArray(question.options) || question.options.length < 2 || question.options.length > 10) {
      invalid(`Question ${index + 1} needs between 2 and 10 options`);
    }
    const optionIds = new Set();
    const options = question.options.map((option, optionIndex) => {
      if (!option || typeof option.text !== 'string' || !option.text.trim()) invalid('Every option needs text');
      const optionId = option.id === undefined ? `o${optionIndex + 1}` : option.id;
      if (typeof optionId !== 'string' || !optionId.trim() || optionIds.has(optionId)) invalid('Option IDs must be unique non-empty strings');
      optionIds.add(optionId);
      if (option.correct !== undefined && typeof option.correct !== 'boolean') invalid('Option correctness must be true or false, not text');
      return { id: optionId, text: option.text.trim(), correct: option.correct === true };
    });
    if (options.filter(option => option.correct).length !== 1) invalid(`Question ${index + 1} must have exactly one correct option`);
    const difficulty = question.difficulty || 'medium';
    if (!['easy', 'medium', 'hard'].includes(difficulty)) invalid('Invalid question difficulty');
    return { id, text: question.text.trim(), type: 'mcq', category: subject || 'General', difficulty, points, options };
  });
};

const studentQuiz = quiz => ({
  _id: quiz._id,
  title: quiz.title,
  description: quiz.description,
  subject: quiz.subject,
  timeLimit: quiz.timeLimit,
  questions: quiz.questions.map(question => ({
    id: question.id, text: question.text, points: question.points,
    options: question.options.map(option => ({ id: option.id, text: option.text }))
  }))
});

const scoreAnswers = (quiz, answers) => {
  if (!Array.isArray(answers)) invalid('Answers must be an array');
  const seen = new Set();
  let correctAnswers = 0;
  let earnedPoints = 0;
  const normalized = answers.map(answer => {
    const question = quiz.questions.find(item => item.id === answer?.questionId);
    if (!question || seen.has(question.id)) invalid('Answers contain an unknown or duplicate question');
    seen.add(question.id);
    const option = question.options.find(item => item.id === answer.optionId);
    if (!option) invalid('Answer contains an unknown option');
    if (option.correct) {
      correctAnswers += 1;
      earnedPoints += question.points;
    }
    return { questionId: question.id, optionId: option.id };
  });
  const totalPoints = quiz.questions.reduce((sum, question) => sum + question.points, 0);
  const percentage = totalPoints ? Math.round(earnedPoints / totalPoints * 100) : 0;
  return {
    answers: normalized, correctAnswers, earnedPoints, totalPoints,
    answeredQuestions: normalized.length, totalQuestions: quiz.questions.length,
    percentage, passed: totalPoints > 0 && earnedPoints / totalPoints * 100 >= quiz.passingScore
  };
};

const eligibleAssignment = (assignment, user, classIds = []) =>
  assignment.status === 'active' &&
  (assignment.targetType === 'all' ||
    (assignment.targetType === 'class' && (assignment.targetClassId
      ? classIds.some(id => String(id) === String(assignment.targetClassId))
      : assignment.targetClass === user.className)));

module.exports = { normalizeQuestions, studentQuiz, scoreAnswers, eligibleAssignment };
