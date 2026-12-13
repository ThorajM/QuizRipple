const express = require('express');
const auth = require('../middleware/auth');
const requireRoles = require('../middleware/roles');
const User = require('../models/User');
const { AcademicYear, SchoolClass, SchoolSection, SchoolSubject, StudentEnrollment } = require('../models/Academic');
const { Timetable, AuditLog } = require('../models/Operations');
const TeacherAssignment = require('../models/TeacherAssignment');
const { fail, schoolRecord, classAccess, reportStudentId, schoolError } = require('../services/schoolAccess');

const { can, requireAccess } = require('../services/staffAccess');
const router = express.Router();
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const time = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
router.use(auth, requireRoles('admin', 'teacher', 'student', 'parent'));

router.get('/', async (req, res) => {
  const { classId, sectionId, studentId } = req.query;
  const schoolId = req.currentUser.schoolId;
  const filter = { schoolId };
  if (['admin', 'teacher'].includes(req.currentUser.role)) {
    filter.classId = (await classAccess(req.currentUser, classId, 'timetable'))._id;
  } else {
    const selected = await reportStudentId(req.currentUser, studentId);
    const enrollments = await StudentEnrollment.find({ schoolId, studentId: selected, status: 'active' }).lean();
    filter.$or = enrollments.length ? enrollments.map(item => ({ classId: item.classId, sectionId: item.sectionId })) : [{ _id: { $in: [] } }];
    if (classId) filter.classId = (await schoolRecord(SchoolClass, classId, schoolId))._id;
  }
  if (sectionId) {
    const section = await schoolRecord(SchoolSection, sectionId, schoolId);
    if (filter.classId && String(section.classId) !== String(filter.classId)) fail(400, 'Section does not belong to this class');
    filter.sectionId = section._id;
  }
  const records = await Timetable.find({ ...filter, schemaVersion: 2 }).select('classId sectionId day entries __v')
    .populate('classId', 'name').populate('sectionId', 'name')
    .populate('entries.teacherId', 'name').populate('entries.subjectId', 'name').lean();
  const legacyFilter = { ...filter, schemaVersion: { $ne: 2 } };
  const legacyCount = await Timetable.countDocuments(legacyFilter);
  if (can(req.currentUser, 'timetable')) {
    const legacy = await Timetable.find(legacyFilter).select('classId sectionId day __v')
      .populate('classId', 'name').populate('sectionId', 'name').lean();
    records.push(...legacy.map(record => ({ ...record, __v: record.__v ?? 0, entries: [], requiresReview: true })));
  }
  records.sort((a, b) => days.indexOf(a.day) - days.indexOf(b.day) || String(a.sectionId?.name).localeCompare(String(b.sectionId?.name)));
  res.json({ success: true, records, legacyCount, timeZone: req.currentSchool.timeZone || 'UTC' });
});

const validate = async (req, existing) => {
  const body = req.body;
  if (!body || Array.isArray(body) || Object.keys(body).some(key => !['classId', 'sectionId', 'day', 'entries', 'revision'].includes(key))) fail(400, 'Unsupported timetable fields');
  if (existing && (!Number.isSafeInteger(body.revision) || body.revision !== (existing.__v ?? 0))) fail(409, 'Reload this schedule before editing it again');
  if (!days.includes(body.day) || !Array.isArray(body.entries) || !body.entries.length || body.entries.length > 20) fail(400, 'Choose a weekday and 1-20 periods');
  const schoolId = req.currentUser.schoolId;
  const grade = await schoolRecord(SchoolClass, body.classId, schoolId);
  const section = await schoolRecord(SchoolSection, body.sectionId, schoolId);
  if (String(section.classId) !== String(grade._id)) fail(400, 'Section does not belong to this class');
  const year = await schoolRecord(AcademicYear, grade.academicYearId, schoolId);
  const overlappingYears = await AcademicYear.find({
    schoolId, startDate: { $lte: year.endDate }, endDate: { $gte: year.startDate }
  }).distinct('_id');
  const overlappingClasses = await SchoolClass.find({ schoolId, academicYearId: { $in: overlappingYears } }).distinct('_id');
  const entries = [];
  for (const entry of body.entries) {
    if (!entry || Object.keys(entry).some(key => !['name', 'startTime', 'endTime', 'teacherId', 'subjectId', 'room'].includes(key)) ||
        typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 80 ||
        !time(entry.startTime) || !time(entry.endTime) || entry.startTime >= entry.endTime ||
        (entry.room !== undefined && (typeof entry.room !== 'string' || entry.room.length > 60))) fail(400, 'Each period needs a name, valid HH:mm time range and a room of at most 60 characters');
    const teacher = await schoolRecord(User, entry.teacherId, schoolId);
    const subject = await schoolRecord(SchoolSubject, entry.subjectId, schoolId);
    if (teacher.role !== 'teacher' || teacher.isActive === false || !await TeacherAssignment.exists({
      schoolId, teacherId: teacher._id, classId: grade._id, status: 'active'
    })) fail(400, 'Each scheduled teacher must be active and assigned to this class');
    if (!subject.classIds.some(id => String(id) === String(grade._id))) fail(400, 'Scheduled subject is not offered in this class');
    const room = entry.room === undefined ? '' : entry.room.trim().toUpperCase();
    if (room.length > 60) fail(400, 'Normalized room codes must be at most 60 characters');
    if (await Timetable.exists({
      schoolId, schemaVersion: 2, day: body.day, classId: { $in: overlappingClasses }, ...(existing ? { _id: { $ne: existing._id } } : {}),
      entries: { $elemMatch: {
        startTime: { $lt: entry.endTime }, endTime: { $gt: entry.startTime },
        $or: [{ teacherId: teacher._id }, ...(room ? [{ room }] : [])]
      } }
    })) fail(409, 'A teacher or room already has an overlapping period on this weekday');
    entries.push({ name: entry.name.trim(), startTime: entry.startTime, endTime: entry.endTime,
      teacherId: teacher._id, subjectId: subject._id, room });
  }
  entries.sort((a, b) => a.startTime.localeCompare(b.startTime));
  if (entries.some((entry, index) => index > 0 && entries[index - 1].endTime > entry.startTime)) fail(409, 'Periods in the same section must not overlap');
  return { schemaVersion: 2, classId: grade._id, sectionId: section._id, day: body.day, entries };
};
const audit = (req, action, record, before = null) => AuditLog.create({
  schoolId: req.currentUser.schoolId, actorId: req.user.id, action, entity: 'timetable', entityId: record._id,
  before, after: action === 'delete' ? null : record.toObject(), ipAddress: req.ip
});
router.post('/', requireAccess('timetable'), async (req, res) => {
  const data = await validate(req);
  const record = await Timetable.create({ ...data, schoolId: req.currentUser.schoolId });
  await audit(req, 'create', record);
  res.status(201).json({ success: true, record });
});
router.patch('/:id', requireAccess('timetable'), async (req, res) => {
  const previous = await schoolRecord(Timetable, req.params.id, req.currentUser.schoolId);
  const data = await validate(req, previous);
  const record = await Timetable.findOneAndUpdate({ _id: previous._id, schoolId: req.currentUser.schoolId,
    __v: previous.__v === undefined ? { $exists: false } : req.body.revision },
    { $set: data, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Schedule changed. Reload before editing again');
  await audit(req, 'update', record, previous.toObject());
  res.json({ success: true, record });
});
router.delete('/:id', requireAccess('timetable'), async (req, res) => {
  const previous = await schoolRecord(Timetable, req.params.id, req.currentUser.schoolId);
  if (!req.body || Object.keys(req.body).some(key => key !== 'revision') || !Number.isSafeInteger(req.body.revision)) fail(400, 'Include only the displayed schedule revision');
  if (req.body.revision !== (previous.__v ?? 0)) fail(409, 'Schedule changed. Reload before deleting again');
  const record = await Timetable.findOneAndDelete({ _id: previous._id, schoolId: req.currentUser.schoolId,
    __v: previous.__v === undefined ? { $exists: false } : req.body.revision });
  if (!record) fail(409, 'Schedule changed. Reload before deleting again');
  await audit(req, 'delete', record, record.toObject());
  res.json({ success: true });
});
router.use(schoolError);
module.exports = router;
