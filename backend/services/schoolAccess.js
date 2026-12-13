const mongoose = require('mongoose');
const TeacherAssignment = require('../models/TeacherAssignment');
const { SchoolClass } = require('../models/Academic');
const { can } = require('./staffAccess');
const User = require('../models/User');
const { ParentStudent } = require('../models/Operations');

const fail = (status, message) => {
  const error = new Error(message);
  error.status = status;
  throw error;
};

const schoolRecord = async (Model, id, schoolId) => {
  if (!mongoose.isObjectIdOrHexString(id)) fail(400, 'A valid record ID is required');
  const record = await Model.findOne({ _id: id, schoolId });
  if (!record) fail(404, 'Record not found in your school');
  return record;
};

const teacherClassIds = user => TeacherAssignment.find({
  schoolId: user.schoolId, teacherId: user._id, status: 'active'
}).distinct('classId');

const schoolToday = (school, date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: school.timeZone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type).value).join('-');
};

const classAccess = async (user, classId, permission) => {
  const grade = await schoolRecord(SchoolClass, classId, user.schoolId);
  if (can(user, permission)) return grade;
  if (user.role !== 'teacher' || !await TeacherAssignment.exists({
    schoolId: user.schoolId, teacherId: user._id, classId: grade._id, status: 'active'
  })) fail(403, 'You are not assigned to teach this class');
  return grade;
};

const reportStudentId = async (user, requestedId) => {
  if (user.role === 'student') {
    if (requestedId && requestedId !== String(user._id)) fail(403, 'You may only view your own student records');
    return user._id;
  }
  if (user.role === 'parent') {
    const child = await schoolRecord(User, requestedId, user.schoolId);
    if (child.role !== 'student' || !await ParentStudent.exists({
      schoolId: user.schoolId, parentId: user._id, studentId: child._id, verified: true
    })) fail(404, 'Verified child not found');
    return child._id;
  }
  if (!requestedId) return null;
  const student = await schoolRecord(User, requestedId, user.schoolId);
  if (student.role !== 'student') fail(400, 'Select a student');
  return student._id;
};

const schoolError = (error, req, res, next) => {
  if (error.code === 11000) return res.status(409).json({ success: false, message: 'A matching record already exists' });
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ success: false, message: error.message });
  }
  if (Number.isInteger(error.status) && error.status >= 400 && error.status < 600) {
    return res.status(error.status).json({ success: false, message: error.message });
  }
  next(error);
};

module.exports = { fail, schoolRecord, teacherClassIds, classAccess, reportStudentId, schoolError, schoolToday };
