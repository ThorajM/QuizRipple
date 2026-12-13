// Mounted after active school membership checks. Never send answer keys or drafts.
const router = require('express').Router();
const { ExamSitting } = require('../models/Exams');
const { Attendance } = require('../models/Operations');
const QuizSubmission = require('../models/QuizSubmission');
const User = require('../models/User');
const { reportStudentId, fail } = require('../services/schoolAccess');
const { can } = require('../services/staffAccess');
const validDate = require('../services/calendarDate');

router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  if (req.currentUser.role === 'teacher' && !['results','attendance','examinations'].every(key => can(req.currentUser, key))) {
    fail(403, 'Report cards require school-wide results, attendance and examination access');
  }
  next();
});

router.get('/students', async (req, res) => {
  if (!['teacher', 'admin'].includes(req.currentUser.role)) fail(403, 'Staff access required');
  const students = await User.find({ schoolId: req.currentSchool._id, role: 'student' })
    .select('name className email').sort({ name: 1, _id: 1 }).lean();
  res.json({ students });
});

router.get('/', async (req, res) => {
  const { from, to } = req.query;
  if (!validDate(from) || !validDate(to) || from > to || new Date(to) - new Date(from) >= 366 * 86400000) {
    fail(400, 'Select a date range of up to 366 days');
  }
  const school = req.currentSchool;
  const schoolId = school._id;
  const studentId = await reportStudentId(req.currentUser, req.query.studentId);
  if (!studentId) fail(400, 'Select a student');
  const filter = { schoolId, studentId };
  // Both endpoints are inclusive in the school calendar, even across DST changes.
  const day = { $dateToString: { date: '$submittedAt', timezone: school.timeZone || 'UTC', format: '%Y-%m-%d' } };
  const period = { $expr: { $and: [{ $gte: [day, from] }, { $lte: [day, to] }] } };
  const [student, exams, assessments, attendance] = await Promise.all([
    User.findOne({ _id: studentId, schoolId, role: 'student' }).select('name className').lean(),
    ExamSitting.find({ ...filter, ...period, status: 'evaluated', resultPublishedAt: { $ne: null } })
      .select('snapshot.title snapshot.subjectName snapshot.maximumMarks obtainedMarks grade submittedAt')
      .sort({ submittedAt: 1, _id: 1 }).lean(),
    QuizSubmission.find({ ...filter, ...period }).select('quizId earnedPoints totalPoints percentage passed submittedAt')
      .populate({ path: 'quizId', match: { schoolId }, select: 'title subject' }).sort({ submittedAt: 1, _id: 1 }).lean(),
    Attendance.find({ ...filter, date: { $gte: from, $lte: to } }).select('status').lean()
  ]);
  if (!student) fail(404, 'Student unavailable');
  const counts = { present: 0, late: 0, 'half-day': 0, leave: 0, absent: 0 };
  for (const item of attendance) if (Object.hasOwn(counts, item.status)) counts[item.status]++;
  res.json({ student, from, to, school: { name: school.name, board: school.board, timeZone: school.timeZone || 'UTC' },
    exams, assessments, attendance: counts });
});

module.exports = router;
