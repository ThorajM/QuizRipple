const express = require('express');
const auth = require('../middleware/auth');
const requireRoles = require('../middleware/roles');
const User = require('../models/User');
const School = require('../models/School');
const { AcademicYear, SchoolClass, SchoolSection, SchoolSubject, StudentEnrollment } = require('../models/Academic');
const TeacherAssignment = require('../models/TeacherAssignment');
const { AuditLog, Attendance, Timetable } = require('../models/Operations');
const { Homework, StudyMaterial, FeeStructure } = require('../models/SchoolModules');
const { FeePlan, FeeInvoice } = require('../models/Finance');
const { Examination } = require('../models/Examination');
const { ExamPaper } = require('../models/Exams');
const Assignment = require('../models/Assignment');
const { fail, schoolRecord, teacherClassIds, schoolError, schoolToday } = require('../services/schoolAccess');

const { can, requireAccess } = require('../services/staffAccess');
const router = express.Router();
router.use(auth, requireRoles('admin', 'teacher'));

const resources = {
  years: { Model: AcademicYear, fields: ['name', 'startDate', 'endDate'] },
  classes: { Model: SchoolClass, fields: ['name', 'academicYearId', 'capacity'] },
  sections: { Model: SchoolSection, fields: ['name', 'classId', 'capacity'] },
  subjects: { Model: SchoolSubject, fields: ['name', 'code', 'classIds'] },
  enrollments: { Model: StudentEnrollment, fields: ['studentId', 'classId', 'sectionId', 'rollNumber', 'status'] },
  'teacher-assignments': { Model: TeacherAssignment, fields: ['teacherId', 'classId', 'subjectId', 'status'] }
};

const dependencies = {
  years: [[SchoolClass, 'academicYearId'], [StudentEnrollment, 'academicYearId'], [FeeStructure, 'academicYearId'],
    [FeePlan, 'academicYearId'], [FeeInvoice, 'academicYearId'], [ExamPaper, 'academicYearId']],
  classes: [[SchoolSection, 'classId'], [SchoolSubject, 'classIds'], [StudentEnrollment, 'classId'], [TeacherAssignment, 'classId'],
    [Attendance, 'classId'], [Timetable, 'classId'], [Homework, 'classId'], [StudyMaterial, 'classId'], [FeeStructure, 'classId'],
    [Examination, 'classId'], [Assignment, 'targetClassId'], [FeePlan, 'classId'], [FeeInvoice, 'classId'], [ExamPaper, 'classId']],
  sections: [[StudentEnrollment, 'sectionId'], [Attendance, 'sectionId'], [Timetable, 'sectionId'], [Homework, 'sectionId'], [StudyMaterial, 'sectionId'], [ExamPaper, 'sectionId']],
  subjects: [[TeacherAssignment, 'subjectId'], [Homework, 'subjectId'], [StudyMaterial, 'subjectId'], [Timetable, 'entries.subjectId'], [ExamPaper, 'subjectId']]
};

router.get('/', async (req, res) => {
  const schoolId = req.currentUser.schoolId;
  // A delegated view must never broaden the default teaching/assignment picker.
  const scopeKey = req.query.scope;
  if (scopeKey !== undefined && (!['academics', 'attendance', 'timetable', 'examinations'].includes(scopeKey) ||
      !can(req.currentUser, scopeKey))) fail(403, 'School-wide access is not available for this module');
  const admin = req.currentUser.role === 'admin';
  const enrollmentAccess = admin || scopeKey === 'academics';
  const scheduleAccess = admin || scopeKey === 'timetable';
  const classIds = admin || scopeKey ? null : await teacherClassIds(req.currentUser);
  const scope = classIds ? { _id: { $in: classIds } } : {};
  const [years, classes, sections, subjects, enrollments, teacherAssignments, people] = await Promise.all([
    AcademicYear.find({ schoolId }).sort({ startDate: -1 }).lean(),
    SchoolClass.find({ schoolId, ...scope }).sort({ name: 1 }).lean(),
    SchoolSection.find({ schoolId, ...(classIds ? { classId: { $in: classIds } } : {}) }).sort({ name: 1 }).lean(),
    SchoolSubject.find({ schoolId, ...(classIds ? { classIds: { $in: classIds } } : {}) }).sort({ name: 1 }).lean(),
    enrollmentAccess ? StudentEnrollment.find({ schoolId }).sort({ createdAt: -1 }).lean() : [],
    TeacherAssignment.find({ schoolId, ...(!scheduleAccess ? { teacherId: req.user.id } : {}) }).lean(),
    enrollmentAccess || scheduleAccess ? User.find({ schoolId,
      role: admin ? { $in: ['teacher', 'student'] } : enrollmentAccess ? 'student' : 'teacher'
    }).select(enrollmentAccess ? 'name email role isActive' : 'name role isActive').sort({ name: 1 }).lean() : []
  ]);
  res.json({ success: true, years, classes, sections, subjects, enrollments, teacherAssignments, people,
    currentAcademicYearId: req.currentSchool.currentAcademicYearId || null,
    schoolToday: schoolToday(req.currentSchool), timeZone: req.currentSchool.timeZone || 'UTC' });
});

router.get('/audit', requireRoles('admin'), async (req, res) => {
  const logs = await AuditLog.find({ schoolId: req.currentUser.schoolId })
    .populate('actorId', 'name').sort({ createdAt: -1 }).limit(100).lean();
  res.json({ success: true, logs });
});

const audit = (req, action, entity, record, before = null) => AuditLog.create({
  schoolId: req.currentUser.schoolId, actorId: req.user.id, action, entity,
  entityId: record._id, before, after: action === 'delete' ? null : record.toObject(), ipAddress: req.ip
});

router.post('/years/:id/activate', requireAccess('academics'), async (req, res) => {
  const year = await schoolRecord(AcademicYear, req.params.id, req.currentUser.schoolId);
  await School.updateOne({ _id: req.currentUser.schoolId }, { $set: { currentAcademicYearId: year._id } });
  await audit(req, 'activate', 'years', year);
  res.json({ success: true, currentAcademicYearId: year._id });
});

const validate = async (key, input, existing, schoolId) => {
  const config = resources[key];
  if (!input || Array.isArray(input) || Object.keys(input).some(field => !config.fields.includes(field))) {
    fail(400, 'Unsupported or protected fields');
  }
  const data = { ...(existing ? existing.toObject() : {}), ...input };
  if ('name' in data && (typeof data.name !== 'string' || !data.name.trim() || data.name.length > 120)) {
    fail(400, 'Provide a name of 1-120 characters');
  }
  if (['years', 'classes', 'sections', 'subjects'].includes(key) && !data.name) fail(400, 'Name is required');
  if (data.capacity !== undefined && (!Number.isInteger(data.capacity) || data.capacity < 1 || data.capacity > 1000)) fail(400, 'Capacity must be 1-1000');
  if (existing && ['classes', 'sections'].includes(key) && input.capacity !== undefined &&
      await StudentEnrollment.countDocuments({ schoolId, [key === 'classes' ? 'classId' : 'sectionId']: existing._id, status: 'active' }) > input.capacity) {
    fail(409, 'Capacity cannot be reduced below the active enrollment count');
  }
  if (data.code !== undefined && (typeof data.code !== 'string' || data.code.length > 40)) fail(400, 'Subject code must be at most 40 characters');
  if (data.rollNumber !== undefined && (typeof data.rollNumber !== 'string' || data.rollNumber.length > 40)) fail(400, 'Roll number must be at most 40 characters');
  if (key === 'years') {
    if (['startDate', 'endDate'].some(field => input[field] !== undefined &&
        (typeof input[field] !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input[field]) ||
          !Number.isFinite(Date.parse(input[field])) || new Date(input[field]).toISOString().slice(0, 10) !== input[field]))) {
      fail(400, 'Use valid YYYY-MM-DD academic year dates');
    }
    if (!Number.isFinite(Date.parse(data.startDate)) || !Number.isFinite(Date.parse(data.endDate)) ||
        new Date(data.startDate) >= new Date(data.endDate)) fail(400, 'Academic year end must be after its start');
    if (existing && ['startDate', 'endDate'].some(field => input[field] !== undefined &&
        new Date(input[field]).getTime() !== existing[field].getTime()) &&
        (await StudentEnrollment.exists({ schoolId, academicYearId: existing._id }) ||
          await Timetable.exists({ schoolId, classId: { $in: await SchoolClass.find({ schoolId, academicYearId: existing._id }).distinct('_id') } }))) {
      fail(409, 'Year dates cannot be changed after enrollment or scheduling; preserve the academic history');
    }
  }
  if (key === 'classes') await schoolRecord(AcademicYear, data.academicYearId, schoolId);
  let grade;
  if (['sections', 'enrollments', 'teacher-assignments'].includes(key)) grade = await schoolRecord(SchoolClass, data.classId, schoolId);
  if (key === 'subjects') {
    if (!Array.isArray(data.classIds) || !data.classIds.length || new Set(data.classIds.map(String)).size !== data.classIds.length) {
      fail(400, 'Select one or more distinct classes for the subject');
    }
    for (const id of data.classIds) await schoolRecord(SchoolClass, id, schoolId);
    if (existing && await TeacherAssignment.exists({ schoolId, subjectId: existing._id, classId: { $nin: data.classIds } })) {
      fail(409, 'Reassign teachers before removing their subject from a class');
    }
    if (existing && await Timetable.exists({ schoolId, 'entries.subjectId': existing._id, classId: { $nin: data.classIds } })) {
      fail(409, 'Update the timetable before removing its subject from a class');
    }
    if (existing && await ExamPaper.exists({ schoolId, subjectId: existing._id, classId: { $nin: data.classIds } })) {
      fail(409, 'An examination retains its subject and class history');
    }
  }
  if (existing && key === 'sections' && String(data.classId) !== String(existing.classId) &&
      (await StudentEnrollment.exists({ schoolId, sectionId: existing._id }) || await Timetable.exists({ schoolId, sectionId: existing._id }) ||
        await ExamPaper.exists({ schoolId, sectionId: existing._id }))) {
    fail(409, 'An enrolled or scheduled section cannot be moved to another class');
  }
  if (key === 'enrollments') {
    const student = await schoolRecord(User, data.studentId, schoolId);
    if (student.role !== 'student') fail(400, 'Enrollment requires a student account');
    const section = await schoolRecord(SchoolSection, data.sectionId, schoolId);
    if (String(section.classId) !== String(grade._id)) fail(400, 'Section does not belong to the selected class');
    if (!grade.academicYearId) fail(400, 'Assign an academic year to the class first');
    if (existing && String(existing.academicYearId) !== String(grade.academicYearId)) fail(400, 'Create a new enrollment for a new academic year instead of overwriting history');
    if (existing && String(existing.studentId) !== String(student._id)) fail(400, 'The enrolled student cannot be changed');
    if ((data.status || 'active') === 'active') {
      if (await StudentEnrollment.exists({
        schoolId, studentId: student._id, status: 'active', ...(existing ? { _id: { $ne: existing._id } } : {})
      })) fail(409, 'Promote or withdraw the existing active enrollment before enrolling this student again');
      const count = await StudentEnrollment.countDocuments({
        schoolId, sectionId: section._id, status: 'active', ...(existing ? { _id: { $ne: existing._id } } : {})
      });
      if (count >= section.capacity) fail(409, 'Section capacity has been reached');
      const classCount = await StudentEnrollment.countDocuments({
        schoolId, classId: grade._id, status: 'active', ...(existing ? { _id: { $ne: existing._id } } : {})
      });
      if (classCount >= grade.capacity) fail(409, 'Class capacity has been reached');
    }
    data.academicYearId = grade.academicYearId;
  }
  if (key === 'teacher-assignments') {
    const teacher = await schoolRecord(User, data.teacherId, schoolId);
    if (teacher.role !== 'teacher' || teacher.isActive === false) fail(400, 'Select an active teacher');
    if (data.subjectId) {
      const subject = await schoolRecord(SchoolSubject, data.subjectId, schoolId);
      if (!subject.classIds.some(id => String(id) === String(grade._id))) fail(400, 'Subject is not offered in this class');
    }
  }
  if (existing && key === 'classes' && input.academicYearId && String(input.academicYearId) !== String(existing.academicYearId)) {
    if (await StudentEnrollment.exists({ schoolId, classId: existing._id }) || await Timetable.exists({ schoolId, classId: existing._id }) ||
        await ExamPaper.exists({ schoolId, classId: existing._id })) fail(409, 'An enrolled or scheduled class cannot be moved to another academic year');
  }
  return Object.fromEntries([...config.fields, ...(key === 'enrollments' ? ['academicYearId'] : [])]
    .filter(field => data[field] !== undefined).map(field => [field, data[field]]));
};

for (const [key, { Model }] of Object.entries(resources)) {
  const manage = key === 'teacher-assignments' ? requireRoles('admin') : requireAccess('academics');
  router.post(`/${key}`, manage, async (req, res) => {
    const data = await validate(key, req.body, null, req.currentUser.schoolId);
    const record = await Model.create({ ...data, schoolId: req.currentUser.schoolId });
    await audit(req, 'create', key, record);
    res.status(201).json({ success: true, record });
  });
  router.patch(`/${key}/:id`, manage, async (req, res) => {
    const record = await schoolRecord(Model, req.params.id, req.currentUser.schoolId);
    const before = record.toObject();
    const data = await validate(key, req.body, record, req.currentUser.schoolId);
    Object.assign(record, data);
    await record.save();
    await audit(req, 'update', key, record, before);
    res.json({ success: true, record });
  });
  router.delete(`/${key}/:id`, manage, async (req, res) => {
    const record = await schoolRecord(Model, req.params.id, req.currentUser.schoolId);
    if (key === 'enrollments' || key === 'teacher-assignments') {
      fail(409, 'Retain history: withdraw the enrollment or deactivate the teaching assignment instead');
    }
    if (key === 'years' && String(req.currentSchool.currentAcademicYearId) === String(record._id)) fail(409, 'Activate another academic year before deleting this one');
    for (const [Related, field] of dependencies[key] || []) {
      if (await Related.exists({ schoolId: req.currentUser.schoolId, [field]: record._id })) {
        fail(409, 'This record is in use. Remove or reassign its dependent records first');
      }
    }
    await audit(req, 'delete', key, record, record.toObject());
    await record.deleteOne();
    res.json({ success: true });
  });
}

router.use(schoolError);
module.exports = router;
