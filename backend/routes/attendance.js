const express = require('express');
const auth = require('../middleware/auth');
const requireRoles = require('../middleware/roles');
const { AcademicYear, SchoolSection, StudentEnrollment } = require('../models/Academic');
const { Attendance, AuditLog } = require('../models/Operations');
const { fail, schoolRecord, classAccess, reportStudentId, schoolError, schoolToday: today } = require('../services/schoolAccess');

const { can } = require('../services/staffAccess');
const router = express.Router();
const statuses = ['present', 'absent', 'late', 'half-day', 'leave'];
const isoDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
router.use(auth, requireRoles('admin', 'teacher', 'student', 'parent'));

const register = async req => {
  const { classId, sectionId, date } = req.method === 'GET' ? req.query : req.body;
  const grade = await classAccess(req.currentUser, classId, 'attendance');
  const section = await schoolRecord(SchoolSection, sectionId, req.currentUser.schoolId);
  if (String(section.classId) !== String(grade._id)) fail(400, 'Section does not belong to this class');
  if (!isoDate(date) || date > today(req.currentSchool)) fail(400, 'Choose a valid attendance date, not a future date');
  const year = await schoolRecord(AcademicYear, grade.academicYearId, req.currentUser.schoolId);
  if (date < year.startDate.toISOString().slice(0, 10) || date > year.endDate.toISOString().slice(0, 10)) {
    fail(400, 'Attendance date must fall within the class academic year');
  }
  const enrollments = await StudentEnrollment.find({
    schoolId: req.currentUser.schoolId, classId, sectionId, academicYearId: year._id, status: 'active'
  }).populate('studentId', 'name email isActive role schoolId').sort({ rollNumber: 1 }).lean();
  const students = enrollments.filter(item => item.studentId?.isActive !== false &&
    item.studentId?.role === 'student' && String(item.studentId.schoolId) === String(req.currentUser.schoolId));
  return { grade, section, date, students };
};

router.get('/roster', requireRoles('admin', 'teacher'), async (req, res) => {
  const { grade, section, date, students } = await register(req);
  const records = await Attendance.find({
    schoolId: req.currentUser.schoolId, classId: grade._id, sectionId: section._id, date
  }).lean();
  res.json({ success: true, students: students.map(item => ({
    id: item.studentId._id, name: item.studentId.name, email: item.studentId.email, rollNumber: item.rollNumber
  })), records, schoolToday: today(req.currentSchool) });
});

router.post('/', requireRoles('admin', 'teacher'), async (req, res) => {
  const { grade, section, date, students } = await register(req);
  const records = req.body.records;
  if (!Array.isArray(records) || !records.length || records.length !== students.length) {
    fail(400, 'Provide one attendance entry for every active student in this register');
  }
  const eligible = new Set(students.map(item => String(item.studentId._id)));
  const seen = new Set();
  for (const record of records) {
    if (!record || !eligible.has(record.studentId) || seen.has(record.studentId) || !statuses.includes(record.status) ||
        (record.remarks !== undefined && (typeof record.remarks !== 'string' || record.remarks.length > 300))) {
      fail(400, 'Attendance includes an invalid/duplicate student, status or remarks');
    }
    seen.add(record.studentId);
  }
  const filter = { schoolId: req.currentUser.schoolId, classId: grade._id, sectionId: section._id, date };
  const before = await Attendance.find(filter).lean();
  await Attendance.bulkWrite(records.map(record => ({
    updateOne: {
      filter: { schoolId: req.currentUser.schoolId, studentId: record.studentId, date },
      update: { $set: { ...filter, studentId: record.studentId, status: record.status, remarks: record.remarks || '', markedBy: req.user.id } },
      upsert: true
    }
  })));
  await AuditLog.create({
    schoolId: req.currentUser.schoolId, actorId: req.user.id, action: 'mark-attendance', entity: 'attendance',
    entityId: grade._id, before, after: { sectionId: section._id, date, records }, ipAddress: req.ip
  });
  res.json({ success: true, count: records.length });
});

const reportFilter = async req => {
  const schoolId = req.currentUser.schoolId;
  const { classId, sectionId, studentId } = req.query;
  const to = req.query.to || today(req.currentSchool);
  if (!isoDate(to)) fail(400, 'Choose a valid report end date');
  const from = req.query.from || new Date(Date.parse(to) - 29 * 86400000).toISOString().slice(0, 10);
  if (!isoDate(from) || !isoDate(to) || from > to || Date.parse(to) - Date.parse(from) > 366 * 86400000) {
    fail(400, 'Choose a valid report range of no more than 366 days');
  }
  const filter = { schoolId, date: { $gte: from, $lte: to } };
  const selectedStudentId = await reportStudentId(req.currentUser, studentId);
  if (selectedStudentId) filter.studentId = selectedStudentId;
  if (['admin', 'teacher'].includes(req.currentUser.role)) {
    if (!can(req.currentUser, 'attendance') || classId) {
      const grade = await classAccess(req.currentUser, classId, 'attendance');
      filter.classId = grade._id;
    }
  }
  if (sectionId) {
    const section = await schoolRecord(SchoolSection, sectionId, schoolId);
    if (filter.classId && String(section.classId) !== String(filter.classId)) fail(400, 'Section does not belong to this class');
    filter.sectionId = section._id;
  }
  return filter;
};

router.get('/export', async (req, res) => {
  const filter = await reportFilter(req);
  if (await Attendance.countDocuments(filter) > 10000) fail(400, 'Narrow the report before exporting more than 10000 records');
  const records = await Attendance.find(filter).populate('studentId', 'name email').populate('classId', 'name')
    .populate('sectionId', 'name').sort({ date: -1, studentId: 1 }).lean();
  const cell = value => {
    const text = String(value ?? '');
    return `"${(/^\s*[=+\-@]|^[\t\r\n]/.test(text) ? "'" : '') + text.replace(/"/g, '""')}"`;
  };
  const rows = [['Date', 'Student', 'Email', 'Class', 'Section', 'Status', 'Remarks'],
    ...records.map(item => [item.date, item.studentId?.name, item.studentId?.email, item.classId?.name,
      item.sectionId?.name, item.status, item.remarks])];
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="attendance.csv"');
  res.send(rows.map(row => row.map(cell).join(',')).join('\r\n'));
});

router.get('/', async (req, res) => {
  const filter = await reportFilter(req);
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const limit = 50;
  if (!Number.isInteger(page) || page < 1) fail(400, 'Page must be a positive integer');
  // Aggregation does not cast IDs, so let Mongoose cast the same filter used by find.
  const castFilter = Attendance.find(filter).cast(Attendance);
  const [records, summary] = await Promise.all([
    Attendance.find(filter).populate('studentId', 'name email').populate('classId', 'name').populate('sectionId', 'name')
      .sort({ date: -1, studentId: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Attendance.aggregate([{ $match: castFilter }, { $group: { _id: '$status', count: { $sum: 1 } } }])
  ]);
  const counts = Object.fromEntries(statuses.map(status => [status, summary.find(item => item._id === status)?.count || 0]));
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  res.json({ success: true, records, counts, total, page, totalPages: Math.ceil(total / limit), schoolToday: today(req.currentSchool) });
});

router.use(schoolError);
module.exports = router;
