const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const requireRoles = require('../middleware/roles');
const { AcademicYear, SchoolClass, SchoolSection, SchoolSubject, StudentEnrollment } = require('../models/Academic');
const { Examination: LegacyPaper } = require('../models/Examination');
const { ExamPaper, ExamSitting } = require('../models/Exams');
const { AuditLog } = require('../models/Operations');
const { fail, schoolRecord, classAccess, teacherClassIds, reportStudentId, schoolToday, schoolError } = require('../services/schoolAccess');
const { exact, text, integer, normalizeExamQuestions, editableExamQuestions, studentExamQuestions, normalizeExamDraft, evaluateExam } = require('../services/examGrading');
const { finalizeSitting, finalizeExpired } = require('../services/examService');

const { can } = require('../services/staffAccess');
const router = express.Router();
router.use(auth, requireRoles('admin', 'teacher', 'student', 'parent'));
const staff = requireRoles('admin', 'teacher');
const student = requireRoles('student');
const revision = (body, record) => {
  integer(body.revision, 'Displayed examination revision', 0, Number.MAX_SAFE_INTEGER);
  if (body.revision !== record.__v) fail(409, 'Examination record changed. Reload its saved state before retrying');
};
const page = req => integer(req.query.page === undefined ? 1 : Number(req.query.page), 'Page', 1, 1000000);
const audit = (req, action, entity, record, before = null) => AuditLog.create({
  schoolId: req.currentUser.schoolId, actorId: req.user.id, action: `exams.${action}`, entity, entityId: record._id,
  before, after: record.toObject(), ipAddress: req.ip
});
const ownedPaper = async req => {
  const paper = await schoolRecord(ExamPaper, req.params.id, req.currentUser.schoolId);
  if (!can(req.currentUser, 'examinations') && String(paper.createdBy) !== String(req.user.id)) fail(404, 'Your examination paper was not found');
  await classAccess(req.currentUser, paper.classId, 'examinations');
  return paper;
};
const iso = (value, label) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 19) !== value.slice(0, 19)) fail(400, `${label} must be a real UTC ISO date and time`);
  return new Date(value);
};
const paperData = async (req, previous) => {
  exact(req.body, ['title', 'classId', 'sectionId', 'subjectId', 'startAt', 'endAt', 'durationMinutes', 'passingMarks', 'instructions', 'questions', ...(previous ? ['revision'] : [])]);
  const input = { instructions: '', sectionId: null, ...(previous?.toObject() || {}), ...req.body };
  const grade = await classAccess(req.currentUser, input.classId, 'examinations');
  const year = await schoolRecord(AcademicYear, grade.academicYearId, req.currentUser.schoolId);
  if (input.sectionId !== null) {
    const section = await schoolRecord(SchoolSection, input.sectionId, req.currentUser.schoolId);
    if (String(section.classId) !== String(grade._id)) fail(400, 'Examination section must belong to its class');
  }
  const subject = await schoolRecord(SchoolSubject, input.subjectId, req.currentUser.schoolId);
  if (!subject.classIds.some(id => String(id) === String(grade._id))) fail(400, 'Examination subject is not offered in this class');
  const startAt = iso(req.body.startAt === undefined && previous ? previous.startAt.toISOString() : input.startAt, 'Start time');
  const endAt = iso(req.body.endAt === undefined && previous ? previous.endAt.toISOString() : input.endAt, 'End time');
  const durationMinutes = integer(input.durationMinutes, 'Examination duration in minutes', 1, 240);
  if (endAt <= startAt || endAt - startAt > 86400000 || durationMinutes * 60000 > endAt - startAt) fail(400, 'Choose a positive examination window up to 24 hours containing the full duration');
  if (schoolToday(req.currentSchool, startAt) < year.startDate.toISOString().slice(0, 10) ||
      schoolToday(req.currentSchool, endAt) > year.endDate.toISOString().slice(0, 10)) fail(400, 'Examination window must fall within the class academic year');
  const normalized = normalizeExamQuestions(req.body.questions === undefined && previous ? editableExamQuestions(previous) : input.questions);
  const passingMarks = integer(input.passingMarks, 'Passing marks', 0, normalized.maximumMarks);
  return { title: text(input.title, 'Examination title', 160), instructions: text(input.instructions, 'Instructions', 10000, true),
    classId: grade._id, academicYearId: year._id, sectionId: input.sectionId, subjectId: subject._id,
    startAt, endAt, durationMinutes, passingMarks, ...normalized };
};
const enrollmentFor = async (paper, studentId) => {
  const records = await StudentEnrollment.find({ schoolId: paper.schoolId, studentId, status: 'active' }).limit(2).lean();
  if (records.length !== 1) return null;
  const record = records[0];
  if (String(record.classId) !== String(paper.classId) || String(record.academicYearId) !== String(paper.academicYearId) ||
      (paper.sectionId && String(record.sectionId) !== String(paper.sectionId))) return null;
  const section = await schoolRecord(SchoolSection, record.sectionId, paper.schoolId);
  if (String(section.classId) !== String(paper.classId)) fail(409, 'Student enrollment section requires administrator review');
  return { ...record, section };
};
const studentSitting = async req => {
  const paper = await schoolRecord(ExamPaper, req.params.id, req.currentUser.schoolId);
  const sitting = await ExamSitting.findOne({ schoolId: paper.schoolId, paperId: paper._id, studentId: req.currentUser._id });
  if (!sitting || paper.status === 'draft') fail(404, 'Your examination attempt was not found');
  return { paper, sitting: await finalizeSitting(sitting, paper) };
};
const visibleSitting = sitting => ({
  _id: sitting._id, paperId: sitting.paperId, revision: sitting.__v, status: sitting.status,
  answers: sitting.answers, reviewQuestionIds: sitting.reviewQuestionIds, startedAt: sitting.startedAt, expiresAt: sitting.expiresAt,
  savedAt: sitting.savedAt, submittedAt: sitting.submittedAt, submitReason: sitting.submitReason, resultPublishedAt: sitting.resultPublishedAt,
  ...(sitting.resultPublishedAt ? {
    snapshot: sitting.snapshot, obtainedMarks: sitting.obtainedMarks, percentage: sitting.percentage,
    passed: sitting.passed, grade: sitting.grade, scoreDetails: sitting.scoreDetails
  } : {})
});
const attemptResponse = async (req, res, paper, sitting) => res.json({
  success: true, paper: { _id: paper._id, title: paper.title, instructions: paper.instructions, maximumMarks: paper.maximumMarks,
    startAt: paper.startAt, endAt: paper.endAt, durationMinutes: paper.durationMinutes, questions: studentExamQuestions(paper) },
  attempt: visibleSitting(sitting), serverTime: new Date(),
  canSave: sitting.status === 'in-progress' && sitting.expiresAt > new Date() && paper.status === 'published' && !!await enrollmentFor(paper, req.currentUser._id)
});

router.get('/papers', requireRoles('admin', 'teacher', 'student'), async (req, res) => {
  const user = req.currentUser, filter = { schoolId: user.schoolId }, current = page(req);
  if (user.role === 'teacher' && !can(user, 'examinations')) {
    filter.createdBy = user._id; filter.classId = { $in: await teacherClassIds(user) };
  } else if (user.role === 'student') {
    const [enrollments, history] = await Promise.all([
      StudentEnrollment.find({ schoolId: user.schoolId, studentId: user._id, status: 'active' }).limit(2).lean(),
      ExamSitting.find({ schoolId: user.schoolId, studentId: user._id }).distinct('paperId')
    ]);
    const targets = enrollments.length === 1 ? [{
      classId: enrollments[0].classId, academicYearId: enrollments[0].academicYearId,
      $or: [{ sectionId: null }, { sectionId: enrollments[0].sectionId }], status: { $in: ['published', 'closed'] }
    }] : [];
    filter.$or = [...targets, { _id: { $in: history }, status: { $ne: 'draft' } }];
  }
  if (req.query.status !== undefined && req.query.status !== 'all') {
    if (!['draft', 'published', 'closed', 'archived'].includes(req.query.status)) fail(400, 'Choose a supported examination status');
    filter.status = req.query.status;
  }
  const [records, total, legacyCount] = await Promise.all([
    ExamPaper.find(filter).select('-questions').populate('classId', 'name').populate('sectionId', 'name').populate('subjectId', 'name')
      .sort({ startAt: -1, _id: -1 }).skip((current - 1) * 25).limit(25).lean(),
    ExamPaper.countDocuments(filter),
    user.role === 'student' ? 0 : LegacyPaper.countDocuments({ schoolId: user.schoolId, ...(user.role === 'teacher' && !can(user, 'examinations') ? { createdBy: user._id } : {}) })
  ]);
  if (user.role === 'student') {
    await finalizeExpired({ schoolId: user.schoolId, studentId: user._id, paperId: { $in: records.map(record => record._id) } }, 25);
    const attempts = await ExamSitting.find({ schoolId: user.schoolId, studentId: user._id, paperId: { $in: records.map(record => record._id) } })
      .select('paperId status expiresAt resultPublishedAt savedAt').lean();
    records.forEach(record => { record.attempt = attempts.find(attempt => String(attempt.paperId) === String(record._id)) || null; });
  }
  res.json({ success: true, records, total, page: current, totalPages: Math.max(1, Math.ceil(total / 25)), legacyCount, serverTime: new Date() });
});
router.post('/papers', staff, async (req, res) => {
  const record = await ExamPaper.create({ ...await paperData(req), schoolId: req.currentUser.schoolId, createdBy: req.currentUser._id });
  await audit(req, 'create', 'exam-paper', record);
  res.status(201).json({ success: true, record });
});
router.get('/papers/:id', staff, async (req, res) => {
  const record = await ownedPaper(req);
  res.json({ success: true, record, editableQuestions: editableExamQuestions(record) });
});
router.patch('/papers/:id', staff, async (req, res) => {
  const previous = await ownedPaper(req);
  if (previous.status !== 'draft') fail(409, 'Published examination content and timing are immutable; create another draft');
  revision(req.body, previous);
  const data = await paperData(req, previous);
  const record = await ExamPaper.findOneAndUpdate({ _id: previous._id, schoolId: previous.schoolId, __v: previous.__v, status: 'draft' },
    { $set: data, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Examination draft changed. Reload before editing');
  await audit(req, 'edit', 'exam-paper', record, previous.toObject());
  res.json({ success: true, record });
});
router.post('/papers/:id/publish', staff, async (req, res) => {
  exact(req.body, ['revision']);
  const previous = await ownedPaper(req);
  revision(req.body, previous);
  if (previous.status !== 'draft' || previous.endAt <= new Date()) fail(409, 'Only a draft with a future end time can be published');
  const validation = { ...req, body: {
    title: previous.title, classId: String(previous.classId), sectionId: previous.sectionId ? String(previous.sectionId) : null,
    subjectId: String(previous.subjectId), startAt: previous.startAt.toISOString(), endAt: previous.endAt.toISOString(),
    durationMinutes: previous.durationMinutes, passingMarks: previous.passingMarks, instructions: previous.instructions,
    questions: editableExamQuestions(previous)
  } };
  await paperData(validation);
  const record = await ExamPaper.findOneAndUpdate({ _id: previous._id, schoolId: previous.schoolId, __v: previous.__v, status: 'draft' },
    { $set: { status: 'published', publishedAt: new Date() }, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Examination changed before publication');
  await audit(req, 'publish', 'exam-paper', record, previous.toObject());
  res.json({ success: true, record });
});
router.post('/papers/:id/archive', staff, async (req, res) => {
  exact(req.body, ['revision']);
  const previous = await ownedPaper(req);
  revision(req.body, previous);
  if (previous.status === 'archived' || (previous.status !== 'draft' && previous.endAt > new Date())) fail(409, 'Only drafts or ended examinations can be archived');
  const record = await ExamPaper.findOneAndUpdate({ _id: previous._id, schoolId: previous.schoolId, __v: previous.__v, status: previous.status },
    { $set: { status: 'archived' }, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Examination changed before archival');
  await audit(req, 'archive', 'exam-paper', record, previous.toObject());
  res.json({ success: true, record });
});
router.post('/papers/:id/start', student, async (req, res) => {
  exact(req.body, []);
  const paper = await schoolRecord(ExamPaper, req.params.id, req.currentUser.schoolId);
  const filter = { paperId: paper._id, schoolId: paper.schoolId, studentId: req.currentUser._id };
  if (paper.status === 'draft') fail(404, 'Published examination was not found');
  let sitting = await ExamSitting.findOne(filter);
  if (!sitting) {
    const enrollment = await enrollmentFor(paper, req.currentUser._id);
    if (paper.status !== 'published' || !enrollment) fail(404, 'Published examination was not found for your enrollment');
    const grade = await schoolRecord(SchoolClass, paper.classId, paper.schoolId);
    const subject = await schoolRecord(SchoolSubject, paper.subjectId, paper.schoolId);
    const now = new Date();
    if (now < paper.startAt || now >= paper.endAt) fail(403, 'Examination is outside its scheduled start/end window');
    const data = { ...filter, startedAt: now, expiresAt: new Date(Math.min(paper.endAt.getTime(), now.getTime() + paper.durationMinutes * 60000)),
      snapshot: { title: paper.title, studentName: text(req.currentUser.name, 'Student name', 160), studentEmail: req.currentUser.email,
        className: text(grade.name, 'Class name', 240), sectionName: text(enrollment.section.name, 'Section name', 240),
        subjectId: subject._id, subjectName: text(subject.name, 'Subject name', 160), maximumMarks: paper.maximumMarks, passingMarks: paper.passingMarks } };
    try { sitting = await ExamSitting.findOneAndUpdate(filter, { $setOnInsert: data }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, runValidators: true }); }
    catch (error) {
      if (error.code !== 11000) throw error;
      sitting = await ExamSitting.findOne(filter);
      if (!sitting) throw error;
    }
  }
  return attemptResponse(req, res, paper, await finalizeSitting(sitting, paper));
});
router.get('/papers/:id/attempt', student, async (req, res) => {
  const { paper, sitting } = await studentSitting(req);
  return attemptResponse(req, res, paper, sitting);
});
router.patch('/papers/:id/answers', student, async (req, res) => {
  exact(req.body, ['revision', 'answers', 'reviewQuestionIds']);
  const { paper, sitting } = await studentSitting(req);
  if (sitting.status !== 'in-progress' || paper.status !== 'published' || !await enrollmentFor(paper, req.currentUser._id)) fail(409, 'Examination answers are no longer editable');
  const data = normalizeExamDraft(paper, req.body.answers, req.body.reviewQuestionIds);
  const saved = normalizeExamDraft(paper, sitting.answers.map(answer => answer.toObject()), sitting.reviewQuestionIds);
  integer(req.body.revision, 'Displayed answer revision', 0, Number.MAX_SAFE_INTEGER);
  if (req.body.revision < sitting.__v && JSON.stringify(data) === JSON.stringify(saved)) return res.json({ success: true, attempt: visibleSitting(sitting), serverTime: new Date() });
  revision(req.body, sitting);
  const record = await ExamSitting.findOneAndUpdate({ _id: sitting._id, schoolId: sitting.schoolId, __v: sitting.__v, status: 'in-progress',
    $expr: { $gt: ['$expiresAt', '$$NOW'] } }, { $set: { ...data, savedAt: new Date() }, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Saved answers changed or time expired. Reload the server-confirmed draft');
  res.json({ success: true, attempt: visibleSitting(record), serverTime: new Date() });
});
router.post('/papers/:id/submit', student, async (req, res) => {
  exact(req.body, ['revision']);
  const { paper, sitting } = await studentSitting(req);
  if (sitting.status !== 'in-progress') return attemptResponse(req, res, paper, sitting);
  revision(req.body, sitting);
  if (paper.status !== 'published' || !await enrollmentFor(paper, req.currentUser._id)) fail(403, 'Current enrollment no longer permits submission');
  return attemptResponse(req, res, paper, await finalizeSitting(sitting, paper, true));
});
router.get('/papers/:id/attempts', staff, async (req, res) => {
  const paper = await ownedPaper(req), current = page(req), filter = { schoolId: paper.schoolId, paperId: paper._id };
  await finalizeExpired(filter);
  const [records, total] = await Promise.all([
    ExamSitting.find(filter).select('-answers -scoreDetails -reviewQuestionIds').sort({ startedAt: -1, _id: -1 }).skip((current - 1) * 25).limit(25).lean(),
    ExamSitting.countDocuments(filter)
  ]);
  res.json({ success: true, records, total, page: current, totalPages: Math.max(1, Math.ceil(total / 25)), serverTime: new Date() });
});
const staffSitting = async (req, paper) => {
  const sitting = await schoolRecord(ExamSitting, req.params.attemptId, paper.schoolId);
  if (String(sitting.paperId) !== String(paper._id)) fail(404, 'Attempt does not belong to this examination');
  return finalizeSitting(sitting, paper);
};
router.get('/papers/:id/attempts/:attemptId', staff, async (req, res) => {
  const paper = await ownedPaper(req), record = await staffSitting(req, paper);
  res.json({ success: true, record });
});
router.post('/papers/:id/attempts/:attemptId/grade', staff, async (req, res) => {
  exact(req.body, ['revision', 'grades']);
  const paper = await ownedPaper(req), previous = await staffSitting(req, paper);
  revision(req.body, previous);
  if (previous.status === 'in-progress' || previous.resultPublishedAt) fail(409, 'Only submitted, unpublished results can be evaluated');
  if (!Array.isArray(req.body.grades)) fail(400, 'Provide explicit marks for every descriptive question');
  const evaluated = evaluateExam(paper, previous.answers.map(answer => answer.toObject()), req.body.grades);
  if (!evaluated.evaluated) fail(400, 'Every descriptive question requires explicit evaluation');
  const { answers, scoreDetails, autoMarks, obtainedMarks, percentage, passed, grade } = evaluated;
  const record = await ExamSitting.findOneAndUpdate({ _id: previous._id, schoolId: paper.schoolId, __v: previous.__v,
    status: { $in: ['submitted', 'evaluated'] }, resultPublishedAt: null },
  { $set: { answers, scoreDetails, autoMarks, obtainedMarks, percentage, passed, grade, status: 'evaluated',
    evaluatedBy: req.currentUser._id, evaluatedAt: new Date() }, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Evaluation changed before saving');
  await audit(req, 'grade', 'exam-sitting', record, previous.toObject());
  res.json({ success: true, record });
});
router.post('/papers/:id/attempts/:attemptId/publish', staff, async (req, res) => {
  exact(req.body, ['revision']);
  const paper = await ownedPaper(req), previous = await staffSitting(req, paper);
  revision(req.body, previous);
  if (paper.endAt > new Date() || previous.status !== 'evaluated' || previous.resultPublishedAt) fail(409, 'Publish a fully evaluated result only after the examination window ends');
  const record = await ExamSitting.findOneAndUpdate({ _id: previous._id, schoolId: paper.schoolId, __v: previous.__v,
    status: 'evaluated', resultPublishedAt: null },
  { $set: { resultPublishedAt: new Date(), resultPublishedBy: req.currentUser._id }, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Result changed before publication');
  await audit(req, 'publish-result', 'exam-sitting', record, previous.toObject());
  res.json({ success: true, record });
});
router.get('/results', requireRoles('student', 'parent'), async (req, res) => {
  const studentId = await reportStudentId(req.currentUser, req.query.studentId), current = page(req);
  const filter = { schoolId: req.currentUser.schoolId, studentId, resultPublishedAt: { $ne: null } };
  const [records, total, summary] = await Promise.all([
    ExamSitting.find(filter).select('paperId snapshot obtainedMarks percentage passed grade scoreDetails resultPublishedAt submittedAt submitReason')
      .sort({ resultPublishedAt: -1, _id: -1 }).skip((current - 1) * 25).limit(25).lean(),
    ExamSitting.countDocuments(filter),
    ExamSitting.aggregate([{ $match: { schoolId: new mongoose.Types.ObjectId(req.currentUser.schoolId), studentId: new mongoose.Types.ObjectId(studentId), resultPublishedAt: { $ne: null } } },
      { $sort: { resultPublishedAt: -1, _id: -1 } },
      { $group: { _id: '$snapshot.subjectId', subjectName: { $first: '$snapshot.subjectName' }, examinations: { $sum: 1 }, maximumMarks: { $sum: '$snapshot.maximumMarks' }, obtainedMarks: { $sum: '$obtainedMarks' } } },
      { $sort: { subjectName: 1, _id: 1 } }])
  ]);
  res.json({ success: true, records, total, summary, page: current, totalPages: Math.max(1, Math.ceil(total / 25)) });
});
router.use(schoolError);
module.exports = router;
