const { ExamPaper, ExamSitting } = require('../models/Exams');
const { evaluateExam } = require('./examGrading');
const { fail } = require('./schoolAccess');

async function finalizeSitting(source, paper, manual = false) {
  let sitting = source;
  for (let retry = 0; retry < 3; retry++) {
    if (sitting.status !== 'in-progress') return sitting;
    const now = new Date(), expired = sitting.expiresAt <= now;
    if (!manual && !expired) return sitting;
    const evaluated = evaluateExam(paper, sitting.answers.map(answer => answer.toObject()));
    const { answers, scoreDetails, autoMarks, obtainedMarks, percentage, passed, grade } = evaluated;
    const record = await ExamSitting.findOneAndUpdate({
      _id: sitting._id, schoolId: sitting.schoolId, paperId: paper._id, status: 'in-progress', __v: sitting.__v,
      ...(expired ? { expiresAt: { $lte: now } } : { $expr: { $gt: ['$expiresAt', '$$NOW'] } })
    }, { $set: {
      answers, scoreDetails, autoMarks, obtainedMarks, percentage, passed, grade,
      status: evaluated.evaluated ? 'evaluated' : 'submitted',
      submittedAt: expired ? sitting.expiresAt : now, finalizedAt: now, submitReason: expired ? 'time-expired' : 'manual',
      evaluatedAt: evaluated.evaluated ? now : null
    }, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
    if (record) return record;
    const current = await ExamSitting.findOne({ _id: sitting._id, schoolId: sitting.schoolId, paperId: paper._id });
    if (!current) fail(404, 'Examination attempt no longer exists');
    if (current.status !== 'in-progress') return current;
    if (manual && current.expiresAt > new Date()) fail(409, 'Saved examination answers changed. Reload before submitting');
    sitting = current;
  }
  fail(409, 'Examination attempt changed during finalization. Refresh its saved status');
}

async function finalizeExpired(scope = {}, limit = 100) {
  const pending = await ExamSitting.find({ ...scope, status: 'in-progress', expiresAt: { $lte: new Date() } })
    .sort({ expiresAt: 1, _id: 1 }).limit(limit);
  for (const sitting of pending) {
    const paper = await ExamPaper.findOne({ _id: sitting.paperId, schoolId: sitting.schoolId });
    if (!paper) throw new Error(`Examination paper missing for pending sitting ${sitting._id}`);
    await finalizeSitting(sitting, paper);
  }
  return pending.length;
}

function startExamFinalizer() {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await finalizeExpired(); }
    catch (error) { console.error('Examination deadline finalization failed:', error); }
    finally { running = false; }
  };
  const timer = setInterval(tick, 15000);
  timer.unref();
  tick();
  return () => clearInterval(timer);
}

module.exports = { finalizeSitting, finalizeExpired, startExamFinalizer };
