const express = require('express');
const auth = require('../middleware/auth');
const requireRoles = require('../middleware/roles');
const { SchoolSection, SchoolSubject, StudentEnrollment } = require('../models/Academic');
const { Homework, HomeworkSubmission, StudyMaterial } = require('../models/SchoolModules');
const { AuditLog } = require('../models/Operations');
const { fail, schoolRecord, classAccess, teacherClassIds, reportStudentId, schoolError } = require('../services/schoolAccess');

const router = express.Router();
router.use(auth, requireRoles('admin', 'teacher', 'student', 'parent'));
const staff = requireRoles('admin', 'teacher');
const fields = {
  homework: ['title', 'instructions', 'classId', 'sectionId', 'subjectId', 'dueAt', 'totalMarks', 'status'],
  materials: ['title', 'description', 'classId', 'sectionId', 'subjectId', 'status']
};
const exactFields = (body, allowed) => {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !allowed.includes(key))) {
    fail(400, 'Unsupported or protected fields');
  }
};
const text = (value, label, maximum, required = false) => {
  if (typeof value !== 'string' || value.length > maximum || (required && !value.trim())) {
    fail(400, `${label} must be ${required ? '1' : '0'}-${maximum} characters`);
  }
  return value.trim();
};
const audit = (req, action, entity, record, before = null) => AuditLog.create({
  schoolId: req.currentUser.schoolId, actorId: req.user.id, action, entity, entityId: record._id,
  before, after: action === 'delete' ? null : record.toObject(), ipAddress: req.ip
});
const ownedRecord = async (req, Model, id) => {
  const record = await schoolRecord(Model, id, req.currentUser.schoolId);
  if (req.currentUser.role === 'teacher' && String(record.teacherId) !== String(req.user.id)) fail(404, 'Your teaching record was not found');
  await classAccess(req.currentUser, record.classId);
  return record;
};
const validate = async (req, key, existing) => {
  exactFields(req.body, existing ? [...fields[key], 'revision'] : fields[key]);
  if (existing && (!Number.isSafeInteger(req.body.revision) || req.body.revision < 0)) fail(400, 'Include the displayed record revision');
  if (existing && req.body.revision !== existing.__v) fail(409, 'This record changed. Reload before editing again');
  const data = { ...(existing ? existing.toObject() : {}), ...req.body };
  data.title = text(data.title, 'Title', 160, true);
  const content = key === 'homework' ? 'instructions' : 'description';
  data[content] = text(data[content], key === 'homework' ? 'Instructions' : 'Material content', 20000, true);
  const grade = await classAccess(req.currentUser, data.classId);
  if (data.sectionId) {
    const section = await schoolRecord(SchoolSection, data.sectionId, req.currentUser.schoolId);
    if (String(section.classId) !== String(grade._id)) fail(400, 'Section does not belong to this class');
  } else data.sectionId = null;
  if (data.subjectId) {
    const subject = await schoolRecord(SchoolSubject, data.subjectId, req.currentUser.schoolId);
    if (!subject.classIds.some(id => String(id) === String(grade._id))) fail(400, 'Subject is not offered in this class');
  } else data.subjectId = null;
  if (key === 'homework') {
    data.status ||= 'draft';
    if (!['draft', 'published', 'closed'].includes(data.status)) fail(400, 'Choose a valid homework status');
    const due = new Date(data.dueAt);
    if ((req.body.dueAt !== undefined && (typeof req.body.dueAt !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(req.body.dueAt) ||
        !Number.isFinite(due.getTime()) || due.toISOString().slice(0, 10) !== req.body.dueAt.slice(0, 10))) ||
        !Number.isFinite(due.getTime())) fail(400, 'Provide a valid UTC ISO homework deadline');
    if (data.status !== 'closed' && (!existing || due.getTime() !== existing.dueAt.getTime() ||
        (existing.status === 'draft' && data.status === 'published')) && due <= new Date()) fail(400, 'Choose a future homework deadline');
    if (!Number.isFinite(data.totalMarks) || data.totalMarks <= 0 || data.totalMarks > 10000) fail(400, 'Total marks must be greater than zero and at most 10000');
    if (existing && await HomeworkSubmission.exists({ schoolId: req.currentUser.schoolId, homeworkId: existing._id })) {
      if (['classId', 'sectionId', 'subjectId', 'totalMarks'].some(field => String(data[field] ?? '') !== String(existing[field] ?? '')) ||
          data.status === 'draft') fail(409, 'Submitted homework must retain its class, section, subject and marking scale, and cannot return to draft');
    }
  } else {
    data.status ||= 'active';
    if (!['active', 'archived'].includes(data.status)) fail(400, 'Choose a valid material status');
  }
  return Object.fromEntries(fields[key].map(field => [field, data[field]]));
};

const readScope = async (req, key) => {
  const user = req.currentUser;
  const filter = { schoolId: user.schoolId };
  if (user.role === 'admin') return { filter, studentId: null };
  if (user.role === 'teacher') {
    filter.classId = { $in: await teacherClassIds(user) };
    filter.teacherId = user._id;
    return { filter, studentId: null };
  }
  const studentId = await reportStudentId(user, req.query.studentId);
  const enrollments = await StudentEnrollment.find({ schoolId: user.schoolId, studentId, status: 'active' }).lean();
  const targets = enrollments.map(item => ({ classId: item.classId, $or: [{ sectionId: null }, { sectionId: item.sectionId }] }));
  if (key === 'homework') {
    const history = await HomeworkSubmission.find({ schoolId: user.schoolId, studentId }).distinct('homeworkId');
    filter.status = { $in: ['published', 'closed'] };
    filter.$or = [...targets, { _id: { $in: history } }];
  } else {
    filter.status = 'active';
    filter.$or = targets.length ? targets : [{ _id: { $in: [] } }];
  }
  return { filter, studentId, enrollments };
};

for (const [key, Model] of [['homework', Homework], ['materials', StudyMaterial]]) {
  router.get(`/${key}`, async (req, res) => {
    const { filter, studentId, enrollments = [] } = await readScope(req, key);
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) fail(400, 'Choose a valid positive page number');
    const [records, total] = await Promise.all([
      Model.find(filter).select('-attachments -files').populate('classId', 'name').populate('sectionId', 'name')
        .populate('subjectId', 'name').populate('teacherId', 'name').sort({ updatedAt: -1, _id: -1 })
        .skip((page - 1) * 25).limit(25).lean(),
      Model.countDocuments(filter)
    ]);
    const submissions = key === 'homework' && studentId ? await HomeworkSubmission.find({
      schoolId: req.currentUser.schoolId, studentId, homeworkId: { $in: records.map(item => item._id) }
    }).select('-attachments').lean() : [];
    const visible = records.map(record => {
      const submitted = submissions.find(item => String(item.homeworkId) === String(record._id));
      const canSubmit = key === 'homework' && req.currentUser.role === 'student' && record.status === 'published' &&
        (!submitted || submitted.status === 'resubmission') && enrollments.some(item =>
          String(item.classId) === String(record.classId?._id) &&
          (!record.sectionId || String(item.sectionId) === String(record.sectionId._id)));
      return { ...record, canSubmit };
    });
    res.json({ success: true, records: visible, submissions, total, page, totalPages: Math.ceil(total / 25) });
  });
  router.post(`/${key}`, staff, async (req, res) => {
    const data = await validate(req, key, null);
    const record = await Model.create({ ...data, schoolId: req.currentUser.schoolId, teacherId: req.user.id });
    await audit(req, 'create', key, record);
    res.status(201).json({ success: true, record });
  });
  router.patch(`/${key}/:id`, staff, async (req, res) => {
    const record = await ownedRecord(req, Model, req.params.id);
    const before = record.toObject();
    const data = await validate(req, key, record);
    const saved = await Model.findOneAndUpdate({ _id: record._id, schoolId: req.currentUser.schoolId, __v: record.__v }, {
      $set: data, $inc: { __v: 1 }
    }, { returnDocument: 'after', runValidators: true });
    if (!saved) fail(409, 'This record changed. Reload before editing again');
    await audit(req, 'update', key, saved, before);
    res.json({ success: true, record: saved });
  });
  router.delete(`/${key}/:id`, staff, async (req, res) => {
    const record = await ownedRecord(req, Model, req.params.id);
    if (key === 'homework' && await HomeworkSubmission.exists({ schoolId: req.currentUser.schoolId, homeworkId: record._id })) {
      fail(409, 'Submitted homework must be retained. Close it instead');
    }
    await audit(req, 'delete', key, record, record.toObject());
    await record.deleteOne();
    res.json({ success: true });
  });
}

router.post('/homework/:id/submit', requireRoles('student'), async (req, res) => {
  exactFields(req.body, ['textResponse']);
  const textResponse = text(req.body.textResponse, 'Response', 20000, true);
  const homework = await schoolRecord(Homework, req.params.id, req.currentUser.schoolId);
  if (homework.status !== 'published' || !await StudentEnrollment.exists({
    schoolId: req.currentUser.schoolId, studentId: req.user.id, classId: homework.classId,
    ...(homework.sectionId ? { sectionId: homework.sectionId } : {}), status: 'active'
  })) fail(404, 'Open homework for your enrolled class was not found');
  const filter = { schoolId: req.currentUser.schoolId, homeworkId: homework._id, studentId: req.user.id };
  const previous = await HomeworkSubmission.findOne(filter);
  const data = { textResponse, status: new Date() > homework.dueAt ? 'late' : 'submitted',
    submittedAt: new Date(), marks: null, evaluatedBy: null, evaluatedAt: null };
  let submission;
  if (previous) {
    if (previous.status !== 'resubmission') fail(409, 'Already submitted. A teacher must request resubmission before you can replace this response');
    submission = await HomeworkSubmission.findOneAndUpdate({ ...filter, status: 'resubmission', __v: previous.__v },
      { $set: data, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
    if (!submission) fail(409, 'Your submission changed. Reload before submitting again');
  } else submission = await HomeworkSubmission.create({ ...filter, ...data });
  await audit(req, 'submit', 'homework-submissions', submission, previous?.toObject() || null);
  res.status(201).json({ success: true, submission });
});

router.get('/homework/:id/submissions', staff, async (req, res) => {
  const homework = await ownedRecord(req, Homework, req.params.id);
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) fail(400, 'Choose a valid positive page number');
  const filter = { schoolId: req.currentUser.schoolId, homeworkId: homework._id };
  const [records, total] = await Promise.all([
    HomeworkSubmission.find(filter).select('-attachments').populate('studentId', 'name email').sort({ submittedAt: -1, _id: -1 })
      .skip((page - 1) * 25).limit(25).lean(),
    HomeworkSubmission.countDocuments(filter)
  ]);
  res.json({ success: true, records, total, page, totalPages: Math.ceil(total / 25) });
});

router.patch('/homework/:id/submissions/:submissionId', staff, async (req, res) => {
  exactFields(req.body, ['marks', 'feedback', 'status', 'revision']);
  const homework = await ownedRecord(req, Homework, req.params.id);
  const submission = await schoolRecord(HomeworkSubmission, req.params.submissionId, req.currentUser.schoolId);
  if (String(submission.homeworkId) !== String(homework._id)) fail(404, 'Submission not found for this homework');
  const { status, marks, revision } = req.body;
  if (!['evaluated', 'resubmission'].includes(status)) fail(400, 'Choose evaluated or resubmission status');
  const feedback = text(req.body.feedback, 'Feedback', 3000, status === 'resubmission');
  if (status === 'evaluated' && (!Number.isFinite(marks) || marks < 0 || marks > homework.totalMarks)) fail(400, 'Marks must be between zero and the homework total');
  if (!Number.isSafeInteger(revision) || revision < 0) fail(400, 'Include the displayed submission revision');
  const saved = await HomeworkSubmission.findOneAndUpdate({
    _id: submission._id, schoolId: req.currentUser.schoolId, __v: revision
  }, { $set: { status, marks: status === 'evaluated' ? marks : null, feedback, evaluatedBy: req.user.id, evaluatedAt: new Date() },
    $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!saved) fail(409, 'This submission changed. Reload before evaluating again');
  await audit(req, 'evaluate', 'homework-submissions', saved, submission.toObject());
  res.json({ success: true, submission: saved });
});

router.use(schoolError);
module.exports = router;
