const express = require('express');
const auth = require('../middleware/auth');
const requireRoles = require('../middleware/roles');
const User = require('../models/User');
const School = require('../models/School');
const {
  ParentStudent,
  Notification
} = require('../models/Operations');
const QuizSubmission = require('../models/QuizSubmission');

const router = express.Router();

const tenantFilter = async req => {
  const user = await User.findById(req.user.id).select('role schoolId').lean();
  return { user, filter: user?.schoolId ? { schoolId: user.schoolId } : null };
};

router.use(auth, (req, res, next) => {
  if (/^\/(academic-years|classes|sections|subjects|enrollments|attendance|homework|homework-submissions|materials|timetable|library|vehicles|transport-routes|certificates|fee-categories|fee-structures|student-fees|payments|examinations)(\/|$)/.test(req.path)) {
    return res.status(410).json({ success: false, message: 'Use the validated /api/academics, /api/attendance, /api/learning, /api/timetable, /api/library, /api/transport, /api/certificates, /api/finance or /api/exams endpoints for this operation' });
  }
  // Only the verified child directory is exposed outside administration until
  // these older module endpoints have class-level authorization.
  const roles = /^\/parent-children(?:\/[a-fA-F0-9]{24}\/progress)?\/?$/.test(req.path) && req.method === 'GET'
    ? ['parent'] : ['admin'];
  return requireRoles(...roles)(req, res, next);
});

const crud = (Model, singular) => {
  router.get(`/${singular}`, async (req, res) => {
    const { user, filter } = await tenantFilter(req);
    if (!user?.schoolId && user?.role !== 'superadmin') return res.status(403).json({ success: false, message: 'School membership required' });
    const records = await Model.find(user.role === 'superadmin' ? {} : filter).sort({ createdAt: -1 }).lean();
    res.json({ success: true, [singular]: records });
  });
};

crud(Notification, 'notifications');

const createCrudRecord = (Model, singular) => {
  const editable = Object.keys(Model.schema.paths).filter(key =>
    !['_id', '__v', 'schoolId', 'createdAt', 'updatedAt'].includes(key) && !key.includes('.'));
  const payload = (req, res) => {
    if (!req.body || Object.keys(req.body).some(key => !editable.includes(key))) {
      res.status(400).json({ success: false, message: 'Unsupported or protected record fields' });
      return null;
    }
    return Object.fromEntries(Object.entries(req.body).filter(([key]) => editable.includes(key)));
  };
  router.post(`/${singular}`, requireRoles('admin'), async (req, res) => {
    const data = payload(req, res);
    if (!data) return;
    const record = await Model.create({ ...data, schoolId: req.currentUser.schoolId });
    res.status(201).json({ success: true, [singular]: record });
  });
  router.patch(`/${singular}/:id`, requireRoles('admin'), async (req, res) => {
    const data = payload(req, res);
    if (!data) return;
    const record = await Model.findOneAndUpdate(
      { _id: req.params.id, schoolId: req.currentUser.schoolId },
      { $set: data },
      { returnDocument: 'after', runValidators: true }
    );
    if (!record) return res.status(404).json({ success: false, message: 'Record not found' });
    res.json({ success: true, [singular]: record });
  });
  router.delete(`/${singular}/:id`, requireRoles('admin'), async (req, res) => {
    const record = await Model.findOneAndDelete({ _id: req.params.id, schoolId: req.currentUser.schoolId });
    if (!record) return res.status(404).json({ success: false, message: 'Record not found' });
    res.json({ success: true });
  });
};

createCrudRecord(Notification, 'notifications');

router.post('/parent-links', requireRoles('admin'), async (req, res) => {
  const { parentId, studentId, relationship } = req.body;
  if (!parentId || !studentId) return res.status(400).json({ success: false, message: 'Parent and student are required' });
  const [parent, student] = await Promise.all([
    User.findOne({ _id: parentId, schoolId: req.currentUser.schoolId, role: 'parent' }),
    User.findOne({ _id: studentId, schoolId: req.currentUser.schoolId, role: 'student' })
  ]);
  if (!parent || !student) return res.status(404).json({ success: false, message: 'Parent or student not found in this school' });
  const link = await ParentStudent.findOneAndUpdate(
    { schoolId: req.currentUser.schoolId, parentId, studentId },
    { relationship, verified: true },
    { upsert: true, returnDocument: 'after' }
  );
  res.status(201).json({ success: true, link });
});

router.get('/parent-children', requireRoles('parent'), async (req, res) => {
  const links = await ParentStudent.find({
    schoolId: req.currentUser.schoolId,
    parentId: req.user.id,
    verified: true
  }).populate('studentId', 'name email className avatar').lean();
  res.json({
    success: true,
    school: { name: req.currentSchool.name, palette: req.currentSchool.palette, monogram: req.currentSchool.monogram, timeZone: req.currentSchool.timeZone },
    children: links.map(link => link.studentId).filter(Boolean)
  });
});

router.get('/parent-children/:id/progress', requireRoles('parent'), async (req, res) => {
  const link = await ParentStudent.exists({
    schoolId: req.currentUser.schoolId, parentId: req.user.id, studentId: req.params.id, verified: true
  });
  const student = await User.exists({ _id: req.params.id, schoolId: req.currentUser.schoolId, role: 'student' });
  if (!link || !student) return res.status(404).json({ success: false, message: 'Verified child not found' });
  const submissions = await QuizSubmission.find({
    schoolId: req.currentUser.schoolId, studentId: req.params.id
  }).select('quizId assignmentId percentage passed earnedPoints totalPoints submittedAt')
    .populate('quizId', 'title subject').sort({ submittedAt: -1 }).lean();
  res.json({ success: true, submissions });
});

module.exports = router;
