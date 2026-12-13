const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');

process.env.JWT_SECRET = 'school-integration-test-only';
process.env.EMAIL_USER = 'test@example.invalid';
process.env.EMAIL_PASS = 'test-only-password';
const User = require('../models/User');
const School = require('../models/School');
const Assignment = require('../models/Assignment');
const QuizAttempt = require('../models/QuizAttempt');
const RevokedToken = require('../models/RevokedToken');
const schoolRouter = require('../routes/school');
const modulesRouter = require('../routes/modules');
const authRouter = require('../routes/auth');
const profileRouter = require('../routes/profile');
const academicsRouter = require('../routes/academics');
const attendanceRouter = require('../routes/attendance');
const { Attendance, Timetable } = require('../models/Operations');
const learningRouter = require('../routes/learning');
const timetableRouter = require('../routes/timetable');
const libraryRouter = require('../routes/library');
const transportRouter = require('../routes/transport');
const certificatesRouter = require('../routes/certificates');
const financeRouter = require('../routes/finance');
const examsRouter = require('../routes/exams');
const communicationsRouter = require('../routes/communications');
const Announcement = require('../models/Announcement');
const AnnouncementRead = require('../models/AnnouncementRead');
const { Homework, LibraryBook, BookIssue, Vehicle, TransportRoute, Certificate, StudentFee } = require('../models/SchoolModules');
const { AuditLog } = require('../models/Operations');

test('real database school workflow and access boundaries', { skip: !process.env.MONGO_TEST_URI }, async t => {
  const uri = process.env.MONGO_TEST_URI;
  assert.match(new URL(uri).pathname, /\/[a-zA-Z0-9_-]+_test$/, 'Use a dedicated database ending in _test');
  await mongoose.connect(uri);
  await require('../migrations/migrateAcademicIndexes')();
  const schoolIds = [];
  const tokenHashes = [];
  const app = express();
  app.use(express.json());
  app.use('/api/school', schoolRouter);
  app.use('/api/modules', modulesRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/user', profileRouter);
  app.use('/api/academics', academicsRouter);
  app.use('/api/attendance', attendanceRouter);
  app.use('/api/learning', learningRouter);
  app.use('/api/timetable', timetableRouter);
  app.use('/api/library', libraryRouter);
  app.use('/api/transport', transportRouter);
  app.use('/api/certificates', certificatesRouter);
  app.use('/api/finance', financeRouter);
  app.use('/api/exams', examsRouter);
  app.use('/api/communications', communicationsRouter);
  app.use((error, req, res, next) => {
    res.status(500).json({ success: false, message: error.message });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    for (const model of Object.values(mongoose.models)) {
      if (model.schema.path('schoolId')) await model.deleteMany({ schoolId: { $in: schoolIds } });
    }
    await School.deleteMany({ _id: { $in: schoolIds } });
    await RevokedToken.deleteMany({ tokenHash: { $in: tokenHashes } });
    await mongoose.disconnect();
  });
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const prefix = crypto.randomUUID();
  const call = async (path, token, body, expected = 200, method = body === undefined ? 'GET' : 'POST') => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const data = await response.json();
    assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
    return data;
  };
  const createSchool = async suffix => {
    const data = await call('/school/create', null, {
      schoolName: `Test School ${suffix}`, adminName: 'Test Admin',
      email: `${prefix}-${suffix}@example.invalid`, password: 'TestPassword123!'
    }, 201);
    schoolIds.push(data.school._id);
    return data;
  };
  const first = await createSchool('first');
  const second = await createSchool('second');
  const join = async (name, joinCode, className = '') => {
    const data = await call('/school/join', null, {
      name, email: `${prefix}-${name}@example.invalid`, password: 'TestPassword123!', joinCode, className
    }, 201);
    assert.equal(data.approvalRequired, true);
    assert.equal(data.token, undefined);
    await call('/auth/signin', null, {
      email: `${prefix}-${name}@example.invalid`, password: 'TestPassword123!'
    }, 403);
    const adminToken = joinCode === second.school.studentJoinCode ? second.token : first.token;
    await call(`/school/people/${data.user.id}`, adminToken, { isActive: true }, 200, 'PATCH');
    return call('/auth/signin', null, { email: `${prefix}-${name}@example.invalid`, password: 'TestPassword123!' });
  };
  const teacher = await join('teacher', first.school.teacherJoinCode);
  const otherTeacher = await join('otherTeacher', first.school.teacherJoinCode);
  const student = await join('student', first.school.studentJoinCode, '10');
  const otherClass = await join('otherClass', first.school.studentJoinCode, '11');
  const outsider = await join('outsider', second.school.studentJoinCode, '10');
  const parent = await User.create({
    schoolId: first.school._id, name: 'Test Parent', role: 'parent',
    email: `${prefix}-parent@example.invalid`, password: 'not-used-for-login'
  });
  const parentToken = require('jsonwebtoken').sign({ id: parent._id }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const questions = [
    { text: '2 + 2?', points: 3, options: [{ text: '4', correct: true }, { text: '5', correct: false }] },
    { text: '3 + 3?', points: 1, options: [{ text: '6', correct: true }, { text: '7', correct: false }] }
  ];
  let quiz;
  let assignment;
  let year;
  let grade;
  let section;
  let otherGrade;
  let otherSection;
  let teaching;
  let enrollment;
  let homework;
  let material;
  let homeworkSubmission;
  const day = new Date().toISOString().slice(0, 10);
  const dateAgo = days => new Date(Date.parse(day) - days * 86400000).toISOString().slice(0, 10);
  const query = values => new URLSearchParams(values).toString();
  await t.test('only administrators can brand their school or manage calendar entries', async () => {
    const style = { palette: 'forest', monogram: 'SS' };
    await call('/school/profile', teacher.token, style, 403, 'PATCH');
    await call('/school/profile', first.token, { palette: 'invalid' }, 400, 'PATCH');
    await call('/school/profile', first.token, style, 200, 'PATCH');
    assert.equal((await call('/school/me', student.token)).school.palette, 'forest');
    assert.equal((await call('/school/me', outsider.token)).school.palette, 'plum');
    const event = { date: dateAgo(-1), title: 'Founders day', kind: 'Event' };
    const calendar = '/school/calendar?month=' + event.date.slice(0,7);
    await call('/school/calendar', teacher.token, event, 403);
    await call('/school/calendar', first.token, { ...event, date: '2026-02-29' }, 400);
    const { id } = await call('/school/calendar', first.token, event, 201);
    const url = '/school/calendar/' + id;
    assert.equal((await call(calendar, parentToken)).events[0].title, event.title);
    assert.equal((await call(calendar, outsider.token)).events.length, 0);
    assert.equal((await call('/school/overview', student.token)).upcoming[0]._id, id);
    await call(url, second.token, { ...event, revision: 0 }, 404, 'PUT');
    await call(url, first.token, { ...event, revision: 0, kind: 'Holiday' }, 200, 'PUT');
    await call(url, first.token, { revision: 0 }, 409, 'DELETE');
    await call(url, first.token, { revision: 1 }, 200, 'DELETE');
    assert.deepEqual((await call(calendar, student.token)).events, []);
  });
  const reportPath = '/school/report-card?' + query({ from: dateAgo(4), to: dateAgo(-1), studentId: student.user.id });
  await t.test('reports require a verified child, ownership or full reporting permissions', async () => {
    await call(reportPath, parentToken, undefined, 404);
    await call(reportPath, otherClass.token, undefined, 403);
    await call(reportPath, second.token, undefined, 404);
    await call(reportPath, teacher.token, undefined, 403);
    await call('/school/report-card/students', student.token, undefined, 403);
    await call('/school/report-card?from=2026-03-01&to=2026-02-01', student.token, undefined, 400);
    assert.equal((await call(reportPath, first.token)).student._id, student.user.id);
  });
  await t.test('private membership codes and restricted module records stay private', async () => {
    const me = await call('/school/me', student.token);
    assert.equal(me.school.teacherJoinCode, undefined);
    assert.equal(me.school.studentJoinCode, undefined);
    assert.ok((await call('/school/me', first.token)).school.teacherJoinCode);
    await call('/school/people', teacher.token, undefined, 403);
    await call('/school/quizzes', student.token, undefined, 403);
    await call('/modules/student-fees', student.token, undefined, 410);
    await call('/modules/student-fees', parentToken, undefined, 410);
    await call('/modules/examinations', student.token, undefined, 410);
    await call('/school/progress', parentToken, undefined, 403);
    await call('/modules/classes', teacher.token, { name: 'Forbidden' }, 410);
    await call('/academics/classes', teacher.token, { name: 'Forbidden' }, 403);
    await call(`/school/people/${student.user.id}`, student.token, { className: '11' }, 403, 'PATCH');
  });
  await t.test('administrators edit only their school profile and managed accounts', async () => {
    const updated = await call('/school/profile', first.token, { name: 'Updated Test School', phone: '12345' }, 200, 'PATCH');
    assert.equal(updated.school.name, 'Updated Test School');
    await call('/school/profile', teacher.token, { name: 'Forbidden' }, 403, 'PATCH');
    await call('/school/profile', first.token, { status: 'inactive' }, 400, 'PATCH');
    await call(`/school/people/${outsider.user.id}`, first.token, { name: 'Forbidden' }, 404, 'PATCH');
    await call(`/school/people/${student.user.id}`, first.token, { role: 'admin' }, 400, 'PATCH');
    await call(`/school/people/${otherTeacher.user.id}`, first.token, { isActive: false }, 200, 'PATCH');
    await call('/school/me', otherTeacher.token, undefined, 403);
    await call('/auth/signin', null, { email: `${prefix}-otherTeacher@example.invalid`, password: 'TestPassword123!' }, 403);
    await call(`/school/people/${otherTeacher.user.id}`, first.token, { name: 'Updated Teacher', isActive: true }, 200, 'PATCH');
    await call('/school/me', otherTeacher.token);
    await call('/school/profile', first.token, { timeZone: 'not-a-time-zone' }, 400, 'PATCH');
  });
  await t.test('academic setup validates dates, school references and dependent records', async () => {
    const newYear = { name: 'Academic test year', startDate: dateAgo(100), endDate: new Date(Date.parse(day) + 365 * 86400000).toISOString().slice(0, 10) };
    await call('/academics/years', first.token, { ...newYear, endDate: dateAgo(101) }, 400);
    await call('/academics/years', first.token, { ...newYear, startDate: '2026-02-31' }, 400);
    year = (await call('/academics/years', first.token, newYear, 201)).record;
    const outsideYear = (await call('/academics/years', second.token, newYear, 201)).record;
    await call('/academics/classes', first.token, { name: 'Invalid cross-school class', academicYearId: outsideYear._id }, 404);
    grade = (await call('/academics/classes', first.token, { name: 'Class 10', academicYearId: year._id }, 201)).record;
    await call('/academics/classes', first.token, { name: 'Class 10', academicYearId: year._id }, 409);
    const nextYear = (await call('/academics/years', first.token, {
      name: 'Next academic year', startDate: newYear.endDate, endDate: new Date(Date.parse(newYear.endDate) + 365 * 86400000).toISOString().slice(0, 10)
    }, 201)).record;
    const nextGrade = (await call('/academics/classes', first.token, { name: 'Class 10', academicYearId: nextYear._id }, 201)).record;
    otherGrade = (await call('/academics/classes', first.token, { name: 'Class 11', academicYearId: year._id }, 201)).record;
    await call(`/academics/classes/${grade._id}`, first.token, { schoolId: second.school._id }, 400, 'PATCH');
    await call(`/academics/classes/${grade._id}`, first.token, { $set: { name: 'Forbidden' } }, 400, 'PATCH');
    await call(`/academics/classes/${grade._id}`, second.token, { name: 'Forbidden' }, 404, 'PATCH');
    section = (await call('/academics/sections', first.token, { name: 'A', classId: grade._id, capacity: 2 }, 201)).record;
    otherSection = (await call('/academics/sections', first.token, { name: 'B', classId: otherGrade._id }, 201)).record;
    await call('/academics/enrollments', first.token, { studentId: student.user.id, classId: grade._id, sectionId: otherSection._id }, 400);
    await call('/academics/enrollments', first.token, { studentId: outsider.user.id, classId: grade._id, sectionId: section._id }, 404);
    enrollment = (await call('/academics/enrollments', first.token, {
      studentId: student.user.id, classId: grade._id, sectionId: section._id, rollNumber: '10A-01'
    }, 201)).record;
    const nextSection = (await call('/academics/sections', first.token, { name: 'A', classId: nextGrade._id }, 201)).record;
    await call('/academics/enrollments', first.token, { studentId: student.user.id, classId: nextGrade._id, sectionId: nextSection._id }, 409);
    await call('/academics/enrollments', first.token, { studentId: student.user.id, classId: grade._id, sectionId: section._id }, 409);
    await call('/academics/enrollments', first.token, { studentId: otherClass.user.id, classId: otherGrade._id, sectionId: otherSection._id }, 201);
    const extra = await User.create({
      schoolId: first.school._id, name: 'Capacity fixture', role: 'student',
      email: `${prefix}-capacity@example.invalid`, password: 'not-used-for-login'
    });
    const extraEnrollment = (await call('/academics/enrollments', first.token, { studentId: String(extra._id), classId: grade._id, sectionId: section._id }, 201)).record;
    await call(`/academics/sections/${section._id}`, first.token, { capacity: 1 }, 409, 'PATCH');
    await call(`/academics/classes/${grade._id}`, first.token, { capacity: 1 }, 409, 'PATCH');
    await call(`/academics/enrollments/${extraEnrollment._id}`, first.token, { status: 'withdrawn' }, 200, 'PATCH');
    await call(`/academics/sections/${section._id}`, first.token, { capacity: 1 }, 200, 'PATCH');
    const sectionFull = await call(`/academics/enrollments/${extraEnrollment._id}`, first.token, { status: 'active' }, 409, 'PATCH');
    assert.match(sectionFull.message, /Section capacity/);
    await call(`/academics/sections/${section._id}`, first.token, { capacity: 2 }, 200, 'PATCH');
    await call(`/academics/classes/${grade._id}`, first.token, { capacity: 1 }, 200, 'PATCH');
    const classFull = await call(`/academics/enrollments/${extraEnrollment._id}`, first.token, { status: 'active' }, 409, 'PATCH');
    assert.match(classFull.message, /Class capacity/);
    await call(`/academics/classes/${grade._id}`, first.token, { capacity: 40 }, 200, 'PATCH');
    assert.equal(enrollment.academicYearId, year._id);
    await call(`/academics/years/${year._id}`, first.token, { startDate: dateAgo(101) }, 409, 'PATCH');
    await call(`/academics/classes/${grade._id}`, first.token, undefined, 409, 'DELETE');
    await call(`/academics/enrollments/${enrollment._id}`, first.token, undefined, 409, 'DELETE');
    await call(`/academics/years/${year._id}/activate`, first.token, {});
    assert.equal((await call('/academics', first.token)).currentAcademicYearId, year._id);
    const unused = (await call('/academics/classes', first.token, { name: 'Unused class', academicYearId: year._id }, 201)).record;
    await call(`/academics/classes/${unused._id}`, first.token, undefined, 200, 'DELETE');
  });
  await t.test('administrators assign teachers only to valid classes and subjects', async () => {
    assert.equal((await call('/academics', teacher.token)).classes.length, 0);
    const subject = (await call('/academics/subjects', first.token, { name: 'Mathematics', code: 'MATH', classIds: [grade._id] }, 201)).record;
    await call('/academics/teacher-assignments', first.token, { teacherId: student.user.id, classId: grade._id }, 400);
    await call('/academics/teacher-assignments', first.token, { teacherId: teacher.user.id, classId: otherGrade._id, subjectId: subject._id }, 400);
    teaching = (await call('/academics/teacher-assignments', first.token, { teacherId: teacher.user.id, classId: grade._id, subjectId: subject._id }, 201)).record;
    const mine = await call('/academics', teacher.token);
    assert.deepEqual(mine.classes.map(item => item._id), [grade._id]);
    assert.equal(mine.people.length, 0);
    assert.equal((await call('/academics', otherTeacher.token)).classes.length, 0);
    await call(`/academics/subjects/${subject._id}`, first.token, { classIds: [otherGrade._id] }, 409, 'PATCH');
    await call('/academics/audit', teacher.token, undefined, 403);
    const audit = await call('/academics/audit', first.token);
    assert.ok(audit.logs.some(log => log.action === 'delete' && log.entity === 'classes'));
  });
  await t.test('attendance uses the real enrolled roster and rejects invalid batches before writing', async () => {
    const rosterPath = `/attendance/roster?${query({ classId: grade._id, sectionId: section._id, date: day })}`;
    const roster = await call(rosterPath, teacher.token);
    assert.deepEqual(roster.students.map(item => item.id), [student.user.id]);
    await call(rosterPath, otherTeacher.token, undefined, 403);
    await call(rosterPath, student.token, undefined, 403);
    await call(`/attendance/roster?${query({ classId: grade._id, sectionId: otherSection._id, date: day })}`, teacher.token, undefined, 400);
    await call(`/attendance/roster?${query({ classId: grade._id, sectionId: section._id, date: '2026-02-31' })}`, teacher.token, undefined, 400);
    await call(`/attendance/roster?${query({ classId: grade._id, sectionId: section._id, date: new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10) })}`, teacher.token, undefined, 400);
    const base = { classId: grade._id, sectionId: section._id, date: day };
    for (const records of [
      [],
      [{ studentId: student.user.id, status: 'invalid' }],
      [{ studentId: outsider.user.id, status: 'present' }],
      [{ studentId: student.user.id, status: 'present' }, { studentId: student.user.id, status: 'absent' }]
    ]) await call('/attendance', teacher.token, { ...base, records }, 400);
    assert.equal((await call(`/attendance?${query({ from: day, to: day })}`, student.token)).total, 0);
    await call('/attendance', teacher.token, { ...base, records: [{ studentId: student.user.id, status: 'absent' }] });
    await call('/attendance', teacher.token, { ...base, records: [{ studentId: student.user.id, status: 'present', remarks: '=2+2' }] });
    const saved = await call(`/attendance?${query({ from: day, to: day })}`, student.token);
    assert.equal(saved.total, 1);
    assert.equal(saved.counts.present, 1);
    assert.equal(saved.counts.absent, 0);
    await call(`/attendance?${query({ studentId: otherClass.user.id })}`, student.token, undefined, 403);
    await call(`/attendance?${query({ classId: grade._id })}`, otherTeacher.token, undefined, 403);
    await call(`/attendance?${query({ studentId: student.user.id })}`, parentToken, undefined, 404);
    for (const suffix of ['to=invalid', 'from=invalid', `from=${dateAgo(400)}&to=${day}`, 'page=0']) {
      await call(`/attendance?${suffix}`, student.token, undefined, 400);
    }
  });
  await t.test('attendance totals cover all pages and exports retain student scope', async () => {
    await Attendance.insertMany(Array.from({ length: 51 }, (_, index) => ({
      schoolId: first.school._id, studentId: student.user.id, classId: grade._id, sectionId: section._id,
      date: dateAgo(index + 1), status: 'present', markedBy: teacher.user.id
    })));
    await Attendance.create({
      schoolId: first.school._id, studentId: otherClass.user.id, classId: otherGrade._id, sectionId: otherSection._id,
      date: day, status: 'absent', markedBy: first.user.id
    });
    const filters = { from: dateAgo(60), to: day };
    const firstPage = await call(`/attendance?${query(filters)}`, student.token);
    const secondPage = await call(`/attendance?${query({ ...filters, page: '2' })}`, student.token);
    assert.equal(firstPage.total, 52);
    assert.equal(firstPage.counts.present, 52);
    assert.equal(firstPage.records.length, 50);
    assert.equal(firstPage.totalPages, 2);
    assert.equal(secondPage.records.length, 2);
    assert.equal((await call(`/attendance?${query({ ...filters, classId: grade._id })}`, teacher.token)).total, 52);
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/attendance/export?${query(filters)}`, {
      headers: { Authorization: `Bearer ${student.token}` }
    });
    assert.equal(response.status, 200);
    const csv = await response.text();
    assert.equal(csv.split('\r\n').length, 53);
    assert.match(csv, /"'=2\+2"/);
    assert.doesNotMatch(csv, /otherClass/);
  });
  await t.test('learning content requires valid class scope and hides drafts and archives', async () => {
    const body = {
      title: 'Explain fractions', instructions: 'Explain one half using an example.', classId: grade._id,
      sectionId: section._id, dueAt: new Date(Date.now() + 86400000).toISOString(), totalMarks: 100, status: 'draft'
    };
    await call('/modules/homework', teacher.token, body, 410);
    await call('/learning/homework', student.token, body, 403);
    await call('/learning/homework', teacher.token, { ...body, classId: otherGrade._id, sectionId: otherSection._id }, 403);
    await call('/learning/homework', teacher.token, { ...body, sectionId: otherSection._id }, 400);
    await call('/learning/homework', teacher.token, { ...body, teacherId: otherTeacher.user.id }, 400);
    await call('/learning/homework', teacher.token, { ...body, totalMarks: '100' }, 400);
    await call('/learning/homework', teacher.token, { ...body, dueAt: '2026-02-31T12:00:00.000Z' }, 400);
    await call('/learning/homework', teacher.token, { ...body, dueAt: new Date(Date.now() - 60000).toISOString() }, 400);
    homework = (await call('/learning/homework', teacher.token, body, 201)).record;
    assert.equal((await call('/learning/homework', student.token)).total, 0);
    const parallelSection = (await call('/academics/sections', first.token, { name: 'Parallel section', classId: grade._id }, 201)).record;
    const parallelHomework = (await call('/learning/homework', teacher.token, { ...body, sectionId: parallelSection._id, status: 'published' }, 201)).record;
    assert.equal((await call('/learning/homework', student.token)).total, 0);
    await call(`/learning/homework/${parallelHomework._id}/submit`, student.token, { textResponse: 'Not my section' }, 404);
    await call(`/learning/homework/${parallelHomework._id}`, teacher.token, undefined, 200, 'DELETE');
    await call(`/learning/homework/${homework._id}`, otherTeacher.token, { title: 'Forbidden', revision: 0 }, 404, 'PATCH');
    await call(`/learning/homework/${homework._id}`, second.token, { title: 'Forbidden', revision: 0 }, 404, 'PATCH');
    homework = (await call(`/learning/homework/${homework._id}`, teacher.token, { status: 'published', revision: homework.__v }, 200, 'PATCH')).record;
    await call(`/learning/homework/${homework._id}`, teacher.token, { title: 'Stale edit', revision: 0 }, 409, 'PATCH');
    assert.equal((await call('/learning/homework', student.token)).records[0].canSubmit, true);
    assert.equal((await call('/learning/homework', otherClass.token)).total, 0);
    assert.equal((await call('/learning/homework', outsider.token)).total, 0);
    await call(`/learning/homework?studentId=${student.user.id}`, parentToken, undefined, 404);
    await call(`/learning/homework?studentId=${otherClass.user.id}`, student.token, undefined, 403);
    await call('/learning/homework?page=0', student.token, undefined, 400);
    await call('/learning/materials', teacher.token, { title: 'Bad file', description: 'Read this', classId: grade._id, files: [{ url: 'unverified' }] }, 400);
    material = (await call('/learning/materials', teacher.token, {
      title: 'Fraction notes', description: 'A fraction describes part of a whole.', classId: grade._id, status: 'archived'
    }, 201)).record;
    assert.equal((await call('/learning/materials', student.token)).total, 0);
    material = (await call(`/learning/materials/${material._id}`, teacher.token, { status: 'active', revision: material.__v }, 200, 'PATCH')).record;
    assert.equal((await call('/learning/materials', student.token)).records[0].description, 'A fraction describes part of a whole.');
    assert.equal((await call('/learning/materials', otherClass.token)).total, 0);
    const unused = (await call('/learning/homework', teacher.token, { ...body, title: 'Unused draft' }, 201)).record;
    await call(`/learning/homework/${unused._id}`, teacher.token, undefined, 200, 'DELETE');
  });
  await t.test('homework submissions enforce enrollment and cannot be replaced without review', async () => {
    const path = `/learning/homework/${homework._id}/submit`;
    await call(path, otherClass.token, { textResponse: 'Not my class' }, 404);
    await call(path, outsider.token, { textResponse: 'Not my school' }, 404);
    await call(path, parentToken, { textResponse: 'Not a student' }, 403);
    await call(path, student.token, { textResponse: '   ' }, 400);
    await call(path, student.token, { textResponse: 'A half is one of two equal parts.', marks: 100 }, 400);
    homeworkSubmission = (await call(path, student.token, { textResponse: 'A half is one of two equal parts.' }, 201)).submission;
    assert.equal(homeworkSubmission.status, 'submitted');
    await call(path, student.token, { textResponse: 'Replacement' }, 409);
    const mine = await call('/learning/homework', student.token);
    assert.equal(mine.submissions.length, 1);
    assert.equal(mine.records[0].canSubmit, false);
    await call(`/learning/homework/${homework._id}/submissions`, student.token, undefined, 403);
    await call(`/learning/homework/${homework._id}/submissions`, otherTeacher.token, undefined, 404);
    assert.equal((await call(`/learning/homework/${homework._id}/submissions`, teacher.token)).records[0].textResponse, 'A half is one of two equal parts.');
    await call(`/learning/homework/${homework._id}`, teacher.token, { totalMarks: 50, revision: homework.__v }, 409, 'PATCH');
    await call(`/learning/homework/${homework._id}`, teacher.token, { status: 'draft', revision: homework.__v }, 409, 'PATCH');
    await call(`/learning/homework/${homework._id}`, teacher.token, undefined, 409, 'DELETE');
  });
  await t.test('grading is revision-checked and requested late resubmissions retain history', async () => {
    const path = `/learning/homework/${homework._id}/submissions/${homeworkSubmission._id}`;
    const body = { status: 'evaluated', marks: 80, feedback: 'Add an example.', revision: homeworkSubmission.__v };
    await call(path, teacher.token, { ...body, marks: 101 }, 400, 'PATCH');
    await call(path, teacher.token, { ...body, marks: -1 }, 400, 'PATCH');
    await call(path, teacher.token, { ...body, status: 'resubmission', feedback: '' }, 400, 'PATCH');
    await call(path, student.token, body, 403, 'PATCH');
    const responses = await Promise.all([80, 90].map(marks =>
      fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teacher.token}` },
        body: JSON.stringify({ ...body, marks })
      })));
    assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
    homeworkSubmission = (await responses.find(response => response.status === 200).json()).submission;
    homeworkSubmission = (await call(path, teacher.token, {
      status: 'resubmission', feedback: 'Include a pizza example.', revision: homeworkSubmission.__v
    }, 200, 'PATCH')).submission;
    assert.equal((await call('/learning/homework', student.token)).records[0].canSubmit, true);
    await Homework.updateOne({ _id: homework._id }, { $set: { dueAt: new Date(Date.now() - 60000) } });
    const staleRevision = homeworkSubmission.__v;
    homeworkSubmission = (await call(`/learning/homework/${homework._id}/submit`, student.token, {
      textResponse: 'Half a pizza is one of two equal slices.'
    }, 201)).submission;
    assert.equal(homeworkSubmission.status, 'late');
    assert.equal(homeworkSubmission.marks, null);
    await call(path, teacher.token, { ...body, revision: staleRevision }, 409, 'PATCH');
    homeworkSubmission = (await call(path, teacher.token, {
      status: 'evaluated', marks: 85, feedback: 'Good example.', revision: homeworkSubmission.__v
    }, 200, 'PATCH')).submission;
    assert.equal(homeworkSubmission.marks, 85);
    homework = (await call(`/learning/homework/${homework._id}`, teacher.token, { status: 'closed', revision: homework.__v }, 200, 'PATCH')).record;
    await call(`/learning/homework/${homework._id}/submit`, student.token, { textResponse: 'Homework is closed' }, 404);
    const saved = await call('/learning/homework', student.token);
    assert.equal(saved.submissions[0].marks, 85);
    assert.equal(saved.records[0].canSubmit, false);
  });
  await t.test('import validation, publish and assignment enforce ownership', async () => {
    await call('/school/quizzes', teacher.token, {
      title: 'Bad import', questions: [{ ...questions[0], options: [{ text: '4', correct: 'false' }, { text: '5' }] }]
    }, 400);
    quiz = (await call('/school/quizzes', teacher.token, { title: 'Arithmetic', questions, timeLimit: 60 }, 201)).quiz;
    await call(`/school/quizzes/${quiz._id}/publish`, otherTeacher.token, {}, 404, 'PUT');
    await call('/school/assignments', teacher.token, {
      title: 'Draft assignment', quizId: quiz._id, dueAt: new Date(Date.now() + 3600000).toISOString()
    }, 404);
    await call(`/school/quizzes/${quiz._id}/publish`, teacher.token, {}, 200, 'PUT');
    await call('/school/assignments', teacher.token, {
      title: 'Forbidden whole school', quizId: quiz._id, targetType: 'all', dueAt: new Date(Date.now() + 3600000).toISOString()
    }, 403);
    await call('/school/assignments', teacher.token, {
      title: 'Unassigned class', quizId: quiz._id, targetType: 'class', targetClassId: otherGrade._id,
      dueAt: new Date(Date.now() + 3600000).toISOString()
    }, 403);
    assignment = (await call('/school/assignments', teacher.token, {
      title: 'Class 10 test', quizId: quiz._id, targetType: 'class', targetClassId: grade._id,
      dueAt: new Date(Date.now() + 3600000).toISOString()
    }, 201)).assignment;
    assert.equal((await call('/school/quizzes', otherTeacher.token)).quizzes.length, 0);
    assert.equal((await call('/school/assignments', outsider.token)).assignments.length, 0);
    assert.equal((await call('/school/assignments', otherClass.token)).assignments.length, 0);
    const listed = (await call('/school/assignments', student.token)).assignments[0];
    assert.equal(listed.quizId.questions, undefined);
  });
  const startPath = () => `/school/assignments/${assignment._id}/start`;
  const submitPath = () => `/school/assignments/${assignment._id}/submit`;
  await t.test('class and tenant checks apply to direct attempt URLs', async () => {
    for (const account of [otherClass, outsider]) {
      await call(startPath(), account.token, {}, 404);
      await call(submitPath(), account.token, { answers: [] }, 404);
    }
    await call(submitPath(), student.token, { answers: [] }, 403);
  });
  await t.test('server start does not expose keys or reset the persisted timer', async () => {
    const started = await call(startPath(), student.token, {});
    assert.equal(started.quiz.questions.length, 2);
    assert.equal(started.quiz.questions[0].options[0].correct, undefined);
    assert.equal(started.quiz.questions[0].explanation, undefined);
    const resumed = await call(startPath(), student.token, {});
    assert.equal(resumed.startedAt, started.startedAt);
    assert.equal(resumed.expiresAt, started.expiresAt);
    assert.equal(Date.parse(started.expiresAt) - Date.parse(started.startedAt), 60000);
  });
  await t.test('saved assessment answers resume privately and reject concurrent stale changes', async () => {
    const path = `/school/assignments/${assignment._id}`;
    const initial = await call(`${path}/attempt`, student.token);
    assert.deepEqual(initial.draftAnswers, []);
    assert.equal(initial.draftRevision, 0);
    for (const account of [otherClass, outsider]) {
      await call(`${path}/attempt`, account.token, undefined, 404);
      await call(`${path}/answers`, account.token, { answers: [], revision: 0 }, 404, 'PATCH');
    }
    await call(`${path}/attempt`, teacher.token, undefined, 403);
    const answer = { questionId: 'q1', optionId: 'o1' };
    await call(`${path}/answers`, student.token, { answers: [answer] }, 400, 'PATCH');
    await call(`${path}/answers`, student.token, { answers: [answer, answer], revision: 0 }, 400, 'PATCH');
    await call(`${path}/answers`, student.token, { answers: [{ ...answer, optionId: 'unknown' }], revision: 0 }, 400, 'PATCH');
    const saved = await call(`${path}/answers`, student.token, { answers: [answer], revision: 0 }, 200, 'PATCH');
    assert.deepEqual(saved.draftAnswers, [answer]);
    assert.equal(saved.draftRevision, 1);
    assert.equal(saved.earnedPoints, undefined);
    assert.equal(saved.percentage, undefined);
    const candidates = [[{ questionId: 'q1', optionId: 'o2' }], [{ questionId: 'q2', optionId: 'o1' }]];
    const responses = await Promise.all(candidates.map(answers => fetch(`http://127.0.0.1:${server.address().port}/api${path}/answers`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student.token}` },
      body: JSON.stringify({ answers, revision: 1 })
    })));
    assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
    const resumed = await call(`${path}/attempt`, student.token);
    assert.equal(resumed.draftRevision, 2);
    assert.equal(resumed.expiresAt, initial.expiresAt);
    assert.equal(resumed.startedAt, initial.startedAt);
    assert.equal(resumed.quiz.questions[0].options[0].correct, undefined);
    const retry = await call(`${path}/answers`, student.token, { answers: resumed.draftAnswers, revision: 1 }, 200, 'PATCH');
    assert.equal(retry.draftRevision, 2);
    await call(`${path}/answers`, student.token, { answers: resumed.draftAnswers, revision: 999 }, 409, 'PATCH');
    assert.deepEqual((await call(startPath(), student.token, {})).draftAnswers, resumed.draftAnswers);
    assert.equal((await call('/school/assignments', student.token)).assignments.find(item => item._id === assignment._id).started, true);
  });
  await t.test('older attempts without draft fields can save their first revision', async () => {
    const legacy = await Assignment.create({ schoolId: first.school._id, quizId: quiz._id, createdBy: teacher.user.id,
      targetType: 'class', targetClassId: grade._id, targetClass: grade.name,
      title: 'Legacy draft fields', dueAt: new Date(Date.now() + 3600000) });
    await call(`/school/assignments/${legacy._id}/start`, student.token, {});
    await QuizAttempt.updateOne({ assignmentId: legacy._id }, { $unset: { draftRevision: '', draftAnswers: '', draftSavedAt: '' } });
    const saved = await call(`/school/assignments/${legacy._id}/answers`, student.token, {
      answers: [{ questionId: 'q1', optionId: 'o1' }], revision: 0
    }, 200, 'PATCH');
    assert.equal(saved.draftRevision, 1);
    assert.equal(saved.draftAnswers.length, 1);
  });
  await t.test('duplicate or unknown answers cannot inflate scores', async () => {
    const answer = { questionId: 'q1', optionId: 'o1' };
    await call(submitPath(), student.token, { answers: [answer, answer] }, 400);
    await call(submitPath(), student.token, { answers: [{ ...answer, optionId: 'unknown' }] }, 400);
    await call(submitPath(), student.token, { answers: [{ ...answer, questionId: 'unknown' }] }, 400);
  });
  await t.test('weighted score is saved once, with server-measured duration and scoped progress', async () => {
    const body = { answers: [{ questionId: 'q1', optionId: 'o1' }], percentage: 100, timeSpent: 999999 };
    const [a, b] = await Promise.all([
      fetch(`http://127.0.0.1:${server.address().port}/api${submitPath()}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student.token}` }, body: JSON.stringify(body)
      }),
      fetch(`http://127.0.0.1:${server.address().port}/api${submitPath()}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student.token}` }, body: JSON.stringify(body)
      })
    ]);
    assert.deepEqual([a.status, b.status].sort(), [201, 409]);
    const result = await (a.status === 201 ? a : b).json();
    assert.equal(result.submission.percentage, 75);
    assert.equal(result.submission.earnedPoints, 3);
    assert.equal(result.submission.totalPoints, 4);
    assert.ok(result.submission.timeSpent < 60);
    assert.equal((await call('/school/progress', student.token)).submissions.length, 1);
    assert.equal((await call('/school/submissions', teacher.token)).submissions.length, 1);
    assert.equal((await call('/school/submissions', otherTeacher.token)).submissions.length, 0);
    assert.equal((await call('/school/progress', outsider.token)).submissions.length, 0);
    await call(startPath(), student.token, {}, 409);
    assert.equal((await call(`/school/assignments/${assignment._id}/attempt`, student.token)).phase, 'submitted');
    await call(`/school/assignments/${assignment._id}/answers`, student.token, { answers: [], revision: 2 }, 409, 'PATCH');
  });
  await t.test('expired attempts, due dates and closed assignments reject submissions', async () => {
    const expired = await Assignment.create({
      schoolId: first.school._id, quizId: quiz._id, createdBy: teacher.user.id,
      title: 'Expired attempt', dueAt: new Date(Date.now() + 3600000)
    });
    await call(`/school/assignments/${expired._id}/start`, student.token, {});
    const saved = [{ questionId: 'q1', optionId: 'o1' }];
    await call(`/school/assignments/${expired._id}/answers`, student.token, { answers: saved, revision: 0 }, 200, 'PATCH');
    await QuizAttempt.updateOne({ assignmentId: expired._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const review = await call(`/school/assignments/${expired._id}/attempt`, student.token);
    assert.equal(review.phase, 'expired');
    assert.deepEqual(review.draftAnswers, saved);
    await call(`/school/assignments/${expired._id}/answers`, student.token, { answers: [], revision: 1 }, 403, 'PATCH');
    await call(`/school/assignments/${expired._id}/start`, student.token, {}, 403);
    await call(`/school/assignments/${expired._id}/submit`, student.token, { answers: [] }, 403);
    await Assignment.updateOne({ _id: expired._id }, { $set: { dueAt: new Date(Date.now() - 1000) } });
    await call(`/school/assignments/${expired._id}/start`, student.token, {}, 403);
    await Assignment.updateOne({ _id: expired._id }, { $set: { status: 'closed' } });
    await call(`/school/assignments/${expired._id}/submit`, student.token, { answers: [] }, 404);
  });
  await t.test('announcement audiences and school suspension apply to existing sessions', async () => {
    await call('/school/announcements', teacher.token, { title: 'Staff only', message: 'Private', audience: 'teachers' }, 201);
    await call('/school/announcements', teacher.token, { title: 'Everyone', message: 'Welcome', audience: 'all' }, 201);
    assert.deepEqual((await call('/school/overview', student.token)).announcements.map(item => item.title), ['Everyone']);
    assert.equal((await call('/school/overview', teacher.token)).announcements.length, 2);
    await School.updateOne({ _id: first.school._id }, { $set: { status: 'inactive' } });
    await call('/school/me', student.token, undefined, 403);
    await call('/school/quizzes', teacher.token, undefined, 403);
    await call('/academics', first.token, undefined, 403);
    await School.updateOne({ _id: first.school._id }, { $set: { status: 'active' } });
  });
  await t.test('school notice inboxes enforce role audiences and persist idempotent personal read confirmations', async () => {
    const created = await call('/school/announcements', first.token, { title: 'Parents only', message: '<b>Saved as text</b>', audience: 'parents' }, 201);
    const noticeId = created.announcement._id;
    await call('/school/announcements', teacher.token, { title: 'No parent broadcast', message: 'Denied', audience: 'parents' }, 403);
    await call('/school/announcements', first.token, { title: 'Protected', message: 'Denied', schoolId: second.school._id }, 400);
    await call('/school/announcements', first.token, { title: 'Long', message: 'x'.repeat(3001) }, 400);
    await call('/school/announcements', student.token, { title: 'Denied', message: 'Denied' }, 403);
    const parents = await call('/communications', parentToken);
    assert.equal(parents.total, 2);
    assert.equal(parents.unread, 2);
    assert.ok(parents.records.some(record => record._id === noticeId && record.message === '<b>Saved as text</b>'));
    for (const token of [student.token, teacher.token]) {
      assert.equal((await call('/communications', token)).records.some(record => record._id === noticeId), false);
      await call(`/communications/${noticeId}/read`, token, {}, 404);
    }
    assert.equal((await call('/communications', outsider.token)).total, 0);
    await call(`/communications/${noticeId}/read`, outsider.token, {}, 404);
    await call('/communications?view=manage', parentToken, undefined, 403);
    await call('/communications?page=0', parentToken, undefined, 400);
    await call(`/communications?schoolId=${second.school._id}`, parentToken, undefined, 400);
    const reads = await Promise.all([
      call(`/communications/${noticeId}/read`, parentToken, {}),
      call(`/communications/${noticeId}/read`, parentToken, {})
    ]);
    assert.equal(reads[0].readAt, reads[1].readAt);
    assert.equal(await AnnouncementRead.countDocuments({ announcementId: noticeId, userId: parent._id }), 1);
    const refreshed = await call('/communications', parentToken);
    assert.equal(refreshed.unread, 1);
    assert.equal(refreshed.records.find(record => record._id === noticeId).readAt, reads[0].readAt);
    assert.equal((await call('/communications', first.token)).unread, 3);
    await call(`/communications/${noticeId}/read`, parentToken, { userId: student.user.id }, 400);
  });
  await t.test('notice pagination totals, author archival and received history preserve role boundaries and read state', async () => {
    await Announcement.insertMany(Array.from({ length: 26 }, (_, index) => ({
      schoolId: first.school._id, authorId: first.user.id, title: `Parent page ${index}`, message: 'Saved parent notice', audience: 'parents'
    })));
    const firstPage = await call('/communications', parentToken);
    assert.equal(firstPage.records.length, 25);
    assert.equal(firstPage.total, 28);
    assert.equal(firstPage.unread, 27);
    assert.equal((await call('/communications?page=2', parentToken)).records.length, 3);
    const parentNotice = await Announcement.findOne({ schoolId: first.school._id, title: 'Parents only' }).lean();
    await call(`/communications/${parentNotice._id}/archive`, teacher.token, { revision: parentNotice.__v }, 403);
    await call(`/communications/${parentNotice._id}/archive`, second.token, { revision: parentNotice.__v }, 404);
    await call(`/communications/${parentNotice._id}/archive`, parentToken, { revision: parentNotice.__v }, 403);
    await call(`/communications/${parentNotice._id}/archive`, first.token, { revision: parentNotice.__v + 1 }, 409);
    await call(`/communications/${parentNotice._id}/archive`, first.token, { revision: -1 }, 400);
    await call(`/communications/${parentNotice._id}/archive`, first.token, { revision: parentNotice.__v });
    const inbox = await call('/communications', parentToken);
    assert.equal(inbox.total, 27);
    assert.equal(inbox.unread, 27);
    const history = await call('/communications?view=history&page=2', parentToken);
    assert.equal(history.total, 28);
    const archived = history.records.find(record => record._id === String(parentNotice._id));
    assert.ok(archived.archivedAt);
    assert.ok(archived.readAt);
    assert.equal((await call('/school/overview', parentToken)).announcements.some(record => record._id === String(parentNotice._id)), false);
    const teacherHistory = await call('/communications?view=manage', teacher.token);
    assert.equal(teacherHistory.total, 2);
    const own = teacherHistory.records.find(record => record.title === 'Staff only');
    await call(`/communications/${own._id}/archive`, teacher.token, { revision: own.revision });
    assert.ok(await AnnouncementRead.exists({ announcementId: parentNotice._id, userId: parent._id }));
  });
  await t.test('durable reset links survive a fresh router and consume atomically without exposing hashes or retaining old sessions', async () => {
    const mail = require('../services/mail');
    const send = mail.sendMail;
    const messages = [];
    mail.sendMail = async message => { messages.push(message); };
    const email = `${prefix}-recovery@example.invalid`;
    const password = 'TestPassword123!';
    await call('/school/people', first.token, { name: 'Recovery Teacher', email, password, role: 'teacher' }, 201);
    const session = await call('/auth/signin', null, { email, password });
    const otherSession = await call('/auth/signin', null, { email, password });
    let restarted;
    try {
      const requested = await call('/auth/forgot-password', null, { email });
      assert.equal(messages.length, 1);
      assert.match(messages[0].subject, /SchoolSphere/);
      const token = messages[0].text.match(/reset-password\/([a-f0-9]{64})/)[1];
      const privateUser = await User.findById(session.user.id).select('+passwordResetHash +passwordResetExpiresAt').lean();
      assert.equal(privateUser.passwordResetHash, crypto.createHash('sha256').update(token).digest('hex'));
      assert.notEqual(privateUser.passwordResetHash, token);
      const verification = await call('/auth/verify-token', session.token);
      assert.equal(verification.user.passwordResetHash, undefined);
      assert.equal(verification.user.passwordResetExpiresAt, undefined);
      assert.equal((await call('/school/people', first.token)).users.find(user => String(user._id) === session.user.id).passwordResetHash, undefined);
      assert.equal((await call('/auth/forgot-password', null, { email: `${prefix}-absent@example.invalid` })).message, requested.message);
      await call('/auth/forgot-password', null, { email });
      assert.equal(messages.length, 1, 'The durable cooldown must not send another email');
      const modulePath = require.resolve('../routes/recovery');
      delete require.cache[modulePath];
      const fresh = express();
      fresh.use(express.json());
      fresh.use('/api/auth', require(modulePath));
      restarted = fresh.listen(0, '127.0.0.1');
      await new Promise(resolve => restarted.once('listening', resolve));
      const request = fetch(`http://127.0.0.1:${restarted.address().port}/api/auth/reset-password`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, newPassword: 'ChangedPassword123!' })
      });
      const concurrent = fetch(`http://127.0.0.1:${server.address().port}/api/auth/reset-password/${token}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ newPassword: 'ChangedPassword123!' })
      });
      assert.deepEqual((await Promise.all([request, concurrent])).map(response => response.status).sort(), [200, 400]);
      await call(`/auth/reset-password/${token}`, null, { newPassword: 'ReplayPassword123!' }, 400);
      await call('/school/me', session.token, undefined, 401);
      await call('/auth/verify-token', otherSession.token, undefined, 401);
      const rejected = await call('/auth/signin', null, { email, password }, 401);
      const missing = await call('/auth/signin', null, { email: prefix + '-absent@example.invalid', password }, 401);
      assert.deepEqual(rejected, missing);
      const changed = await call('/auth/signin', null, { email, password: 'ChangedPassword123!' });
      assert.ok((await call('/school/me', changed.token)).user);
      assert.equal((await User.findById(session.user.id).select('+passwordResetHash').lean()).passwordResetHash, undefined);
      await call('/auth/forgot-password', null, { email: { invalid: true } }, 400);
    } finally {
      mail.sendMail = send;
      if (restarted) await new Promise(resolve => restarted.close(resolve));
    }
  });
  await t.test('expired links and failed mail do not reset passwords or leave usable undelivered secrets', async () => {
    const mail = require('../services/mail');
    const send = mail.sendMail;
    const user = await User.findOne({ schoolId: first.school._id, email: `${prefix}-recovery@example.invalid` });
    const expiredToken = crypto.randomBytes(32).toString('hex');
    await User.updateOne({ _id: user._id }, { $set: {
      passwordResetHash: crypto.createHash('sha256').update(expiredToken).digest('hex'),
      passwordResetExpiresAt: new Date(Date.now() - 1000), passwordResetRequestedAt: new Date(0)
    } });
    await call(`/auth/reset-password/${expiredToken}`, null, { newPassword: 'DeniedPassword123!' }, 400);
    await call(`/auth/reset-password/${'a'.repeat(64)}`, null, { newPassword: 'x'.repeat(73) }, 400);
    mail.sendMail = async () => { const error = new Error('Injected SMTP failure'); error.code = 'ETEST'; throw error; };
    try {
      await call('/auth/forgot-password', null, { email: user.email }, 503);
      const saved = await User.findById(user._id).select('+passwordResetHash +passwordResetExpiresAt +passwordResetRequestedAt').lean();
      assert.equal(saved.passwordResetHash, undefined);
      assert.equal(saved.passwordResetExpiresAt, undefined);
      assert.ok(saved.passwordResetRequestedAt);
      assert.ok((await call('/auth/signin', null, { email: user.email, password: 'ChangedPassword123!' })).token);
    } finally { mail.sendMail = send; }
  });
  await t.test('authenticated and administrator password changes revoke other sessions and outstanding recovery links', async () => {
    const email = `${prefix}-recovery@example.invalid`;
    const current = await call('/auth/signin', null, { email, password: 'ChangedPassword123!' });
    const old = await call('/auth/signin', null, { email, password: 'ChangedPassword123!' });
    const changed = await call('/user/password', current.token, {
      currentPassword: 'ChangedPassword123!', newPassword: 'ProfilePassword123!'
    }, 200, 'PUT');
    assert.ok(changed.token);
    await call('/school/me', current.token, undefined, 401);
    await call('/school/me', old.token, undefined, 401);
    await call('/school/me', changed.token);
    const resetHash = crypto.randomBytes(32).toString('hex');
    await User.updateOne({ _id: current.user.id }, { $set: { passwordResetHash: resetHash, passwordResetExpiresAt: new Date(Date.now() + 60000) } });
    await call(`/school/people/${current.user.id}`, first.token, { password: 'AdministratorPassword123!' }, 200, 'PATCH');
    await call('/school/me', changed.token, undefined, 401);
    const stored = await User.findById(current.user.id).select('+passwordResetHash').lean();
    assert.equal(stored.passwordResetHash, undefined);
    assert.ok((await call('/auth/signin', null, { email, password: 'AdministratorPassword123!' })).token);
  });
  await t.test('parents see progress only after a same-school verified link', async () => {
    await call(`/modules/parent-children/${student.user.id}/progress`, parentToken, undefined, 404);
    await call('/modules/parent-links', first.token, { parentId: String(parent._id), studentId: outsider.user.id }, 404);
    await call('/modules/parent-links', first.token, { parentId: String(parent._id), studentId: student.user.id }, 201);
    const children = await call('/modules/parent-children', parentToken);
    assert.equal(children.children.length, 1);
    const progress = await call(`/modules/parent-children/${student.user.id}/progress`, parentToken);
    assert.equal(progress.submissions.length, 1);
    assert.equal(progress.submissions[0].percentage, 75);
    assert.equal(progress.submissions[0].answers, undefined);
    await call(`/modules/parent-children/${outsider.user.id}/progress`, parentToken, undefined, 404);
    const attendance = await call(`/attendance?${query({ studentId: student.user.id, from: dateAgo(60), to: day })}`, parentToken);
    assert.equal(attendance.total, 52);
    await call(`/attendance?${query({ studentId: otherClass.user.id })}`, parentToken, undefined, 404);
    const learning = await call(`/learning/homework?studentId=${student.user.id}`, parentToken);
    assert.equal(learning.submissions[0].marks, 85);
    assert.equal(learning.records[0].canSubmit, false);
    assert.equal((await call(`/learning/materials?studentId=${student.user.id}`, parentToken)).records[0]._id, material._id);
    await call(`/learning/homework?studentId=${otherClass.user.id}`, parentToken, undefined, 404);
  });
  await t.test('weekly timetables validate periods, prevent clashes and scope family access', async () => {
    await call(`/academics/subjects/${teaching.subjectId}`, first.token, { classIds: [grade._id, otherGrade._id] }, 200, 'PATCH');
    for (const teacherId of [teacher.user.id, otherTeacher.user.id]) {
      await call('/academics/teacher-assignments', first.token, { teacherId, classId: otherGrade._id }, 201);
    }
    const period = { name: 'Mathematics', startTime: '09:00', endTime: '10:00', teacherId: teacher.user.id, subjectId: teaching.subjectId, room: 'room-a' };
    const schedule = { classId: grade._id, sectionId: section._id, day: 'Monday', entries: [period] };
    await call('/modules/timetable', first.token, schedule, 410);
    await call('/timetable', teacher.token, schedule, 403);
    await call('/timetable', student.token, schedule, 403);
    await call('/timetable', first.token, { ...schedule, sectionId: otherSection._id }, 400);
    await call('/timetable', first.token, { ...schedule, entries: [{ ...period, teacherId: outsider.user.id }] }, 404);
    await call('/timetable', first.token, { ...schedule, entries: [{ ...period, teacherId: otherTeacher.user.id }] }, 400);
    await call('/timetable', first.token, { ...schedule, entries: [{ ...period, startTime: '25:00' }] }, 400);
    await call('/timetable', first.token, { ...schedule, entries: [{ ...period, endTime: period.startTime }] }, 400);
    await call('/timetable', first.token, { ...schedule, entries: Array(21).fill(period) }, 400);
    await call('/timetable', first.token, { ...schedule, entries: [period, { ...period, startTime: '09:30', endTime: '10:30' }] }, 409);
    const saved = (await call('/timetable', first.token, schedule, 201)).record;
    assert.equal(saved.entries[0].room, 'ROOM-A');
    await call('/timetable', first.token, schedule, 409);
    const alternate = { ...schedule, classId: otherGrade._id, sectionId: otherSection._id };
    await call('/timetable', first.token, { ...alternate, entries: [{ ...period, room: 'DIFFERENT' }] }, 409);
    await call('/timetable', first.token, { ...alternate, entries: [{ ...period, teacherId: otherTeacher.user.id, room: ' ROOM-a ' }] }, 409);
    const adjacent = (await call('/timetable', first.token, {
      ...alternate, entries: [{ ...period, startTime: '10:00', endTime: '11:00' }]
    }, 201)).record;
    await call(`/academics/subjects/${teaching.subjectId}`, first.token, { classIds: [grade._id] }, 409, 'PATCH');
    assert.equal((await call(`/timetable?classId=${grade._id}`, teacher.token)).records[0]._id, saved._id);
    await call(`/timetable?classId=${grade._id}`, otherTeacher.token, undefined, 403);
    assert.equal((await call('/timetable', student.token)).records[0]._id, saved._id);
    assert.equal((await call('/timetable', otherClass.token)).records[0]._id, adjacent._id);
    assert.equal((await call('/timetable', outsider.token)).records.length, 0);
    assert.equal((await call(`/timetable?classId=${otherGrade._id}`, student.token)).records.length, 0);
    await call(`/timetable?studentId=${otherClass.user.id}`, student.token, undefined, 403);
    await call(`/timetable?studentId=${otherClass.user.id}`, parentToken, undefined, 404);
    const family = await call(`/timetable?studentId=${student.user.id}`, parentToken);
    assert.equal(family.records[0].entries[0].subjectId.name, 'Mathematics');
    assert.equal(family.records[0].entries[0].teacherId.name, teacher.user.name);
    const responses = await Promise.all(['09:10', '09:15'].map(startTime =>
      fetch(`http://127.0.0.1:${server.address().port}/api/timetable/${saved._id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${first.token}` },
        body: JSON.stringify({ ...schedule, revision: saved.__v, entries: [{ ...period, startTime, endTime: '09:50' }] })
      })));
    assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
    const revised = (await responses.find(response => response.status === 200).json()).record;
    await call(`/timetable/${saved._id}`, first.token, { ...schedule, revision: saved.__v }, 409, 'PATCH');
    await call(`/timetable/${saved._id}`, first.token, { revision: saved.__v }, 409, 'DELETE');
    await call(`/timetable/${saved._id}`, second.token, { revision: revised.__v }, 404, 'DELETE');
    await call(`/timetable/${saved._id}`, first.token, { revision: revised.__v }, 200, 'DELETE');
    await call(`/timetable/${adjacent._id}`, first.token, { revision: adjacent.__v }, 200, 'DELETE');
  });
  await t.test('disjoint academic years can reuse periods without permitting reference corruption', async () => {
    const historicalYear = (await call('/academics/years', first.token, {
      name: 'Historical year', startDate: dateAgo(500), endDate: dateAgo(400)
    }, 201)).record;
    const historicalClass = (await call('/academics/classes', first.token, {
      name: 'Historical class', academicYearId: historicalYear._id
    }, 201)).record;
    const historicalSection = (await call('/academics/sections', first.token, {
      name: 'Historical section', classId: historicalClass._id
    }, 201)).record;
    const subject = (await call('/academics/subjects', first.token, {
      name: 'Historical subject', classIds: [historicalClass._id]
    }, 201)).record;
    await call('/academics/teacher-assignments', first.token, { teacherId: teacher.user.id, classId: historicalClass._id }, 201);
    const entry = { name: 'History', startTime: '09:00', endTime: '10:00', teacherId: teacher.user.id, subjectId: subject._id, room: 'ROOM-A' };
    const historical = (await call('/timetable', first.token, {
      classId: historicalClass._id, sectionId: historicalSection._id, day: 'Friday',
      entries: [entry, { ...entry, name: 'Second adjacent period', startTime: '10:00', endTime: '11:00' }]
    }, 201)).record;
    const current = (await call('/timetable', first.token, {
      classId: grade._id, sectionId: section._id, day: 'Friday',
      entries: [{ ...entry, subjectId: teaching.subjectId }]
    }, 201)).record;
    await call(`/academics/subjects/${subject._id}`, first.token, undefined, 409, 'DELETE');
    await call(`/academics/subjects/${subject._id}`, first.token, { classIds: [grade._id] }, 409, 'PATCH');
    await call(`/academics/years/${historicalYear._id}`, first.token, { endDate: day }, 409, 'PATCH');
    await call(`/academics/classes/${historicalClass._id}`, first.token, { academicYearId: year._id }, 409, 'PATCH');
    await call(`/academics/sections/${historicalSection._id}`, first.token, { classId: grade._id }, 409, 'PATCH');
    await call(`/timetable/${historical._id}`, first.token, { revision: 0 }, 200, 'DELETE');
    await call(`/timetable/${current._id}`, first.token, { revision: 0 }, 200, 'DELETE');
    await call(`/academics/subjects/${subject._id}`, first.token, undefined, 200, 'DELETE');
  });
  await t.test('older timetable records require explicit review before publication', async () => {
    const legacy = await Timetable.collection.insertOne({
      schoolId: new mongoose.Types.ObjectId(first.school._id), classId: new mongoose.Types.ObjectId(grade._id),
      sectionId: new mongoose.Types.ObjectId(section._id), day: 'Wednesday',
      periods: [{ name: 'Old lesson', startTime: '09:00', endTime: '10:00' }], entries: [{ legacySecret: 'not-published' }]
    });
    const studentView = await call('/timetable', student.token);
    assert.equal(studentView.legacyCount, 1);
    assert.equal(studentView.records.length, 0);
    const adminView = await call(`/timetable?classId=${grade._id}`, first.token);
    assert.equal(adminView.records[0].requiresReview, true);
    assert.equal(JSON.stringify(adminView).includes('legacySecret'), false);
    await call(`/timetable/${legacy.insertedId}`, first.token, {
      classId: grade._id, sectionId: section._id, day: 'Wednesday', revision: 0,
      entries: [{ name: 'Reviewed lesson', startTime: '09:00', endTime: '10:00', teacherId: teacher.user.id, subjectId: teaching.subjectId }]
    }, 200, 'PATCH');
    assert.equal((await call('/timetable', student.token)).records[0].entries[0].name, 'Reviewed lesson');
    await call(`/timetable/${legacy.insertedId}`, first.token, { revision: 1 }, 200, 'DELETE');
  });
  await t.test('library stock, circulation and borrowing histories enforce tenant and role boundaries', async () => {
    const catalogue = { title: 'School mathematics', author: 'School author', isbn: '9781234567890', publisher: 'School press', category: 'Mathematics', quantity: 2 };
    await call('/modules/library', first.token, catalogue, 410);
    await call('/library/books', teacher.token, catalogue, 403);
    await call('/library/books', student.token, catalogue, 403);
    await call('/library/books', first.token, { ...catalogue, quantity: 0 }, 400);
    await call('/library/books', first.token, { ...catalogue, quantity: 1001 }, 400);
    await call('/library/books', first.token, { ...catalogue, availableCopies: 99 }, 400);
    const unused = (await call('/library/books', first.token, { title: 'Unused title', quantity: 1 }, 201)).record;
    await call(`/library/books/${unused._id}`, first.token, { author: 'Changed' }, 400, 'PATCH');
    const edited = (await call(`/library/books/${unused._id}`, first.token, { revision: unused.__v, author: 'Changed' }, 200, 'PATCH')).record;
    await call(`/library/books/${unused._id}`, first.token, { revision: unused.__v }, 409, 'DELETE');
    await call(`/library/books/${unused._id}`, first.token, { revision: edited.__v }, 200, 'DELETE');
    const book = (await call('/library/books', first.token, catalogue, 201)).record;
    const issueBody = { borrowerEmail: student.user.email, dueDate: day, fineRateMinor: 150, currency: 'INR' };
    const issuePath = `/library/books/${book._id}/issue`;
    await call(issuePath, student.token, issueBody, 403);
    await call(issuePath, first.token, { ...issueBody, borrowerEmail: outsider.user.email }, 404);
    await call(issuePath, first.token, { ...issueBody, dueDate: dateAgo(1) }, 400);
    await call(issuePath, first.token, { ...issueBody, fineRateMinor: -1 }, 400);
    await call(issuePath, first.token, { ...issueBody, fineRateMinor: 1.5 }, 400);
    await call(issuePath, first.token, { ...issueBody, fineRateMinor: 100001 }, 400);
    await call(issuePath, second.token, issueBody, 404);
    const studentLoan = (await call(issuePath, first.token, issueBody, 201)).loanId;
    const teacherLoan = (await call(issuePath, first.token, { ...issueBody, borrowerEmail: teacher.user.email }, 201)).loanId;
    await call(issuePath, first.token, issueBody, 409);
    await call(issuePath, first.token, { ...issueBody, borrowerEmail: otherClass.user.email }, 409);
    const stock = (await call('/library/books', student.token)).records[0];
    assert.equal(stock.availableCopies, 0);
    assert.equal(stock.activeLoans, undefined);
    assert.equal(stock.pendingEvents, undefined);
    await call(`/library/books/${book._id}`, first.token, { revision: book.__v, quantity: 3 }, 409, 'PATCH');
    let updated = (await call('/library/books', first.token)).records[0];
    await call(`/library/books/${book._id}`, first.token, { revision: updated.__v, quantity: 1 }, 409, 'PATCH');
    await call(`/library/books/${book._id}`, first.token, { revision: updated.__v, status: 'archived' }, 409, 'PATCH');
    const own = await call('/library/loans', student.token);
    assert.deepEqual(own.records.map(record => record._id), [studentLoan]);
    assert.equal((await call('/library/loans', teacher.token)).records[0]._id, teacherLoan);
    assert.equal((await call('/library/loans', outsider.token)).total, 0);
    await call(`/library/loans?userId=${teacher.user.id}`, student.token, undefined, 403);
    await call(`/library/loans?userId=${outsider.user.id}`, first.token, undefined, 404);
    await call(`/library/loans?studentId=${otherClass.user.id}`, parentToken, undefined, 404);
    assert.equal((await call(`/library/loans?studentId=${student.user.id}`, parentToken)).records[0]._id, studentLoan);
    const returnPath = `/library/books/${book._id}/loans/${studentLoan}/return`;
    await call(returnPath, teacher.token, {}, 403);
    const returns = await Promise.all([1, 2].map(() => fetch(`http://127.0.0.1:${server.address().port}/api${returnPath}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${first.token}` }, body: '{}'
    })));
    assert.deepEqual(returns.map(response => response.status).sort(), [200, 409]);
    assert.equal((await call('/library/books', student.token)).records[0].availableCopies, 1);
    assert.equal(await BookIssue.countDocuments({ _id: studentLoan, status: 'returned' }), 1);
    const overdue = new Date(dateAgo(3));
    await LibraryBook.updateOne({ _id: book._id, 'activeLoans._id': teacherLoan }, { $set: { 'activeLoans.$.dueAt': overdue } });
    await BookIssue.updateOne({ _id: teacherLoan }, { $set: { dueAt: overdue } });
    const late = await call('/library/loans?status=overdue', teacher.token);
    assert.equal(late.records[0].overdueDays, 3);
    assert.equal(late.records[0].estimatedFineMinor, 450);
    const returned = await call(`/library/books/${book._id}/loans/${teacherLoan}/return`, first.token, {});
    assert.equal(returned.fineMinor, 450);
    assert.equal((await call('/library/loans?status=returned', teacher.token)).records[0].estimatedFineMinor, 450);
    updated = (await call('/library/books', first.token)).records[0];
    await call(`/library/books/${book._id}`, first.token, { revision: updated.__v, status: 'archived' }, 200, 'PATCH');
    assert.equal((await call('/library/books', student.token)).total, 0);
    assert.equal((await call('/library/loans', student.token)).total, 1);
    await call(`/library/books/${book._id}`, first.token, { revision: updated.__v + 1 }, 409, 'DELETE');
  });
  await t.test('concurrent library issues cannot oversubscribe the final copy', async () => {
    const book = (await call('/library/books', first.token, { title: 'One copy', quantity: 1 }, 201)).record;
    const responses = await Promise.all([student, otherClass].map(borrower => fetch(
      `http://127.0.0.1:${server.address().port}/api/library/books/${book._id}/issue`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${first.token}` },
        body: JSON.stringify({ borrowerEmail: borrower.user.email, dueDate: day, fineRateMinor: 0, currency: 'INR' })
      })));
    assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
    const saved = await LibraryBook.findById(book._id).lean();
    assert.equal(saved.activeLoans.length, 1);
    assert.equal(await BookIssue.countDocuments({ schoolId: first.school._id, bookId: book._id }), 1);
    await call(`/library/books/${book._id}/loans/${saved.activeLoans[0]._id}/return`, first.token, {});
    assert.equal((await LibraryBook.findById(book._id)).activeLoans.length, 0);
    const shared = (await call('/library/books', first.token, { title: 'Two copies', quantity: 2 }, 201)).record;
    const sharedResponses = await Promise.all([student, otherClass].map(borrower => fetch(
      `http://127.0.0.1:${server.address().port}/api/library/books/${shared._id}/issue`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${first.token}` },
        body: JSON.stringify({ borrowerEmail: borrower.user.email, dueDate: day, fineRateMinor: 0, currency: 'INR' })
      })));
    assert.deepEqual(sharedResponses.map(response => response.status), [201, 201]);
    const sharedStock = await LibraryBook.findById(shared._id).lean();
    assert.equal(sharedStock.activeLoans.length, 2);
    assert.equal(sharedStock.pendingEvents.length, 0);
    assert.equal(await BookIssue.countDocuments({ bookId: shared._id }), 2);
  });
  await t.test('interrupted circulation preserves stock and can recover history and audits idempotently', async () => {
    const book = (await call('/library/books', first.token, { title: 'Recovery copy', quantity: 1 }, 201)).record;
    const original = BookIssue.updateOne;
    BookIssue.updateOne = async () => { throw new Error('Injected history projection failure'); };
    try {
      await call(`/library/books/${book._id}/issue`, first.token, {
        borrowerEmail: student.user.email, dueDate: day, fineRateMinor: 0, currency: 'INR'
      }, 503);
    } finally { BookIssue.updateOne = original; }
    let saved = await LibraryBook.findById(book._id).lean();
    assert.equal(saved.activeLoans.length, 1);
    assert.equal(saved.pendingEvents.length, 1);
    const loanId = saved.activeLoans[0]._id;
    await call('/library/loans', student.token, undefined, 503);
    await call('/library/sync', teacher.token, {}, 403);
    assert.equal((await call('/library/sync', first.token, {})).remaining, 0);
    assert.equal((await call('/library/sync', first.token, {})).remaining, 0);
    saved = await LibraryBook.findById(book._id).lean();
    assert.equal(saved.pendingEvents.length, 0);
    assert.equal(saved.activeLoans.length, 1);
    assert.equal(await BookIssue.countDocuments({ _id: loanId }), 1);
    assert.equal(await AuditLog.countDocuments({ schoolId: first.school._id, entityId: loanId, action: 'library.issue' }), 1);
    await call(`/library/books/${book._id}/loans/${loanId}/return`, first.token, {});
  });
  await t.test('legacy stock requires review and validated histories paginate within borrower scope', async () => {
    const legacy = await LibraryBook.collection.insertOne({
      schoolId: new mongoose.Types.ObjectId(first.school._id), title: 'Legacy inventory', quantity: 2, availableCopies: 99
    });
    assert.equal((await call('/library/books', student.token)).records.some(record => record._id === String(legacy.insertedId)), false);
    const record = (await call('/library/books', first.token)).records.find(record => record._id === String(legacy.insertedId));
    assert.equal(record.requiresReview, true);
    const reviewed = (await call(`/library/books/${record._id}`, first.token, { revision: record.__v, quantity: 2 }, 200, 'PATCH')).record;
    assert.equal(reviewed.availableCopies, 2);
    const loan = (await call(`/library/books/${record._id}/issue`, first.token, {
      borrowerEmail: student.user.email, dueDate: day, fineRateMinor: 0, currency: 'JPY'
    }, 201)).loanId;
    await call(`/library/books/${record._id}/loans/${loan}/return`, first.token, {});
    await BookIssue.insertMany(Array.from({ length: 26 }, () => ({
      schoolId: first.school._id, bookId: record._id, userId: otherClass.user.id,
      issuedAt: new Date(dateAgo(10)), dueAt: new Date(dateAgo(5)), returnedAt: new Date(dateAgo(1)),
      returnedOn: dateAgo(1), status: 'returned', fineRateMinor: 0, fineMinor: 0, currency: 'INR'
    })));
    const pageOne = await call('/library/loans', otherClass.token);
    const pageTwo = await call('/library/loans?page=2', otherClass.token);
    assert.equal(pageOne.records.length, 25);
    assert.ok(pageTwo.records.length >= 1);
    assert.equal(pageOne.records.length + pageTwo.records.length, pageOne.total);
    assert.ok(pageOne.records.every(item => item.userId._id === otherClass.user.id));
    assert.equal((await call('/library/loans', student.token)).records.some(item => item.userId._id !== student.user.id), false);
    await call('/library/loans?page=0', otherClass.token, undefined, 400);
  });
  const transportSetup = {
    registration: 'TS-01-1001', capacity: 2, driverName: 'Test Driver', driverPhone: '+91 9876543210', routeName: 'North route',
    currency: 'INR', stops: [{ name: 'North Gate', pickupTime: '07:30', dropTime: '16:15' }, { name: 'Market', pickupTime: '07:45', dropTime: '16:00' }]
  };
  await t.test('transport validates real setup, allocations and scoped family rosters', async () => {
    await call('/modules/vehicles', first.token, undefined, 410);
    await call('/modules/transport-routes', first.token, {}, 410);
    for (const token of [student.token, parentToken, teacher.token]) await call('/transport/vehicles', token, undefined, 403);
    await call('/transport/allocations', teacher.token, undefined, 403);
    await call('/transport/vehicles', first.token, { ...transportSetup, capacity: 0 }, 400);
    await call('/transport/vehicles', first.token, { ...transportSetup, capacity: 201 }, 400);
    await call('/transport/vehicles', first.token, { ...transportSetup, driverPhone: '+-----' }, 400);
    await call('/transport/vehicles', first.token, { ...transportSetup, allocations: [] }, 400);
    await call('/transport/vehicles', first.token, { ...transportSetup, stops: [{ name: 'Bad', pickupTime: '24:00', dropTime: '01:00' }] }, 400);
    await call('/transport/vehicles', first.token, { ...transportSetup, stops: Array.from({ length: 51 }, (_, index) => ({ name: `Stop ${index}`, pickupTime: '07:00', dropTime: '16:00' })) }, 400);
    let vehicle = (await call('/transport/vehicles', first.token, transportSetup, 201)).record;
    await call('/transport/vehicles', first.token, { ...transportSetup, registration: 'ts 01 1001' }, 409);
    assert.equal(vehicle.registration, 'TS011001');
    assert.equal(vehicle.availableSeats, 2);
    assert.equal(vehicle.allocations, undefined);
    const path = `/transport/vehicles/${vehicle._id}`;
    await call(path, second.token, { revision: vehicle.__v, capacity: 3 }, 404, 'PATCH');
    await call(path, first.token, { capacity: 3 }, 400, 'PATCH');
    const allocation = email => ({ revision: vehicle.__v, studentEmail: email, pickupStopId: vehicle.stops[0]._id,
      dropStopId: vehicle.stops[1]._id, monthlyFeeMinor: 125050 });
    await call(`${path}/allocations`, student.token, allocation(student.user.email), 403);
    await call(`${path}/allocations`, first.token, allocation(outsider.user.email), 404);
    await call(`${path}/allocations`, first.token, { ...allocation(student.user.email), pickupStopId: new mongoose.Types.ObjectId() }, 400);
    await call(`${path}/allocations`, first.token, { ...allocation(student.user.email), monthlyFeeMinor: 100000001 }, 400);
    await call(`${path}/allocations`, first.token, { ...allocation(student.user.email), monthlyFeeMinor: 12.5 }, 400);
    vehicle = (await call(`${path}/allocations`, first.token, allocation(student.user.email), 201)).record;
    vehicle = (await call(`${path}/allocations`, first.token, allocation(otherClass.user.email), 201)).record;
    assert.equal(vehicle.availableSeats, 0);
    const own = await call('/transport/allocations', student.token);
    assert.equal(own.total, 1);
    assert.equal(own.records[0].student._id, student.user.id);
    assert.equal(own.records[0].pickup.name, 'North Gate');
    assert.equal(own.records[0].drop.name, 'Market');
    assert.equal(own.records[0].allocation.monthlyFeeMinor, 125050);
    assert.equal(own.records[0].allocations, undefined);
    assert.equal((await call(`/transport/allocations?studentId=${student.user.id}`, parentToken)).total, 1);
    await call(`/transport/allocations?studentId=${otherClass.user.id}`, student.token, undefined, 403);
    await call(`/transport/allocations?studentId=${otherClass.user.id}`, parentToken, undefined, 404);
    await call(`/transport/allocations?vehicleId=${vehicle._id}`, student.token, undefined, 403);
    assert.equal((await call('/transport/allocations', outsider.token)).total, 0);
    assert.equal((await call(`/transport/allocations?vehicleId=${vehicle._id}`, first.token)).total, 2);
    await call(`/transport/allocations?vehicleId=${vehicle._id}`, second.token, undefined, 404);
    await call(path, student.token, undefined, 403);
    await call(path, second.token, undefined, 404);
    const changes = { revision: vehicle.__v, pickupStopId: vehicle.stops[1]._id, dropStopId: vehicle.stops[0]._id, monthlyFeeMinor: 99000 };
    await call(`${path}/allocations/${student.user.id}`, student.token, changes, 403, 'PATCH');
    await call(`${path}/allocations/${student.user.id}`, first.token, { ...changes, monthlyFeeMinor: -1 }, 400, 'PATCH');
    vehicle = (await call(`${path}/allocations/${student.user.id}`, first.token, changes, 200, 'PATCH')).record;
    await call(`${path}/allocations/${student.user.id}`, first.token, changes, 409, 'PATCH');
    const changed = (await call('/transport/allocations', student.token)).records[0];
    assert.equal(changed.pickup.name, 'Market');
    assert.equal(changed.drop.name, 'North Gate');
    assert.equal(changed.allocation.monthlyFeeMinor, 99000);
    assert.equal(vehicle.availableSeats, 0);
    for (const change of [{ capacity: 1 }, { status: 'archived' }, { currency: 'JPY' }, { stops: vehicle.stops.slice(1) }, { driverPhone: '' },
      { stops: vehicle.stops.map((stop, index) => index ? stop : { ...stop, pickupTime: '17:00', dropTime: '18:00' }) }]) {
      await call(path, first.token, { revision: vehicle.__v, ...change }, 409, 'PATCH');
    }
    await call(path, first.token, { revision: vehicle.__v }, 409, 'DELETE');
    const responses = await Promise.all([0, 1].map(() => fetch(`http://127.0.0.1:${server.address().port}/api${path}/allocations/${student.user.id}`, {
      method: 'DELETE', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${first.token}` }, body: JSON.stringify({ revision: vehicle.__v })
    })));
    assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
    vehicle = (await call('/transport/vehicles', first.token)).records.find(item => item._id === vehicle._id);
    assert.equal((await call('/transport/allocations', student.token)).total, 0);
    vehicle = (await call(`${path}/allocations/${otherClass.user.id}`, first.token, { revision: vehicle.__v }, 200, 'DELETE')).record;
    assert.equal(vehicle.availableSeats, 2);
    await call(path, first.token, { revision: vehicle.__v }, 409, 'DELETE');
    vehicle = (await call(path, first.token, { revision: vehicle.__v, status: 'archived' }, 200, 'PATCH')).record;
    await call(`${path}/allocations`, first.token, allocation(student.user.email), 409);
    assert.ok(await AuditLog.exists({ schoolId: first.school._id, entityId: vehicle._id, action: 'transport.remove-allocation' }));
  });
  await t.test('transport capacity and one active vehicle per student survive concurrent requests', async () => {
    const lastSeat = (await call('/transport/vehicles', first.token, { ...transportSetup, registration: 'LAST-SEAT', capacity: 1 }, 201)).record;
    const allocate = (vehicle, email) => fetch(`http://127.0.0.1:${server.address().port}/api/transport/vehicles/${vehicle._id}/allocations`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${first.token}` },
      body: JSON.stringify({ revision: vehicle.__v, studentEmail: email, pickupStopId: vehicle.stops[0]._id, dropStopId: vehicle.stops[1]._id, monthlyFeeMinor: 0 })
    });
    const seatResponses = await Promise.all([allocate(lastSeat, student.user.email), allocate(lastSeat, otherClass.user.email)]);
    assert.deepEqual(seatResponses.map(response => response.status).sort(), [201, 409]);
    const occupied = await Vehicle.findById(lastSeat._id);
    assert.equal(occupied.allocations.length, 1);
    const losingEmail = String(occupied.allocations[0].studentId) === student.user.id ? otherClass.user.email : student.user.email;
    assert.equal((await allocate({ ...lastSeat, __v: occupied.__v }, losingEmail)).status, 409);
    const racer = await User.create({ schoolId: first.school._id, name: 'Transport race', email: `${prefix}-transport-race@example.invalid`, password: 'not-used', role: 'student', isActive: true });
    const vehicles = await Promise.all(['RACE-A', 'RACE-B'].map(registration => call('/transport/vehicles', first.token, { ...transportSetup, registration, capacity: 200 }, 201)));
    const duplicateResponses = await Promise.all(vehicles.map(({ record }) => allocate(record, racer.email)));
    assert.deepEqual(duplicateResponses.map(response => response.status).sort(), [201, 409]);
    assert.equal(await Vehicle.countDocuments({ schoolId: first.school._id, 'allocations.studentId': racer._id }), 1);
    await call('/transport/allocations?page=0', first.token, undefined, 400);
  });
  await t.test('older transport needs explicit review and linked legacy routes block unsafe conversion', async () => {
    const _id = new mongoose.Types.ObjectId();
    await Vehicle.collection.insertOne({ _id, schoolId: new mongoose.Types.ObjectId(first.school._id), registration: 'LEGACY', capacity: 0 });
    const route = await TransportRoute.create({ schoolId: first.school._id, name: 'Legacy route', vehicleId: _id, studentIds: [student.user.id] });
    const data = await call('/transport/vehicles', first.token);
    const legacy = data.records.find(record => record._id === String(_id));
    assert.equal(legacy.requiresReview, true);
    assert.equal(legacy.__v, 0);
    assert.equal(legacy.availableSeats, null);
    assert.equal(data.legacyRoutes, 1);
    await call(`/transport/vehicles/${_id}`, first.token, { ...transportSetup, registration: 'REVIEWED', revision: 0 }, 409, 'PATCH');
    await call(`/transport/vehicles/${_id}`, first.token, { revision: 0 }, 409, 'DELETE');
    await TransportRoute.deleteOne({ _id: route._id });
    const reviewed = (await call(`/transport/vehicles/${_id}`, first.token, { ...transportSetup, registration: 'REVIEWED', revision: 0 }, 200, 'PATCH')).record;
    assert.equal(reviewed.requiresReview, false);
    assert.equal(reviewed.availableSeats, 2);
    await call(`/transport/vehicles/${_id}`, first.token, { revision: 0 }, 409, 'DELETE');
    await call(`/transport/vehicles/${_id}`, first.token, { revision: reviewed.__v }, 200, 'DELETE');
  });
  await t.test('route rosters paginate without exposing other vehicles or student details', async () => {
    const students = await User.insertMany(Array.from({ length: 26 }, (_, index) => ({
      schoolId: first.school._id, name: `Transport student ${index}`, role: 'student', isActive: true,
      email: `${prefix}-transport-page-${index}@example.invalid`, password: 'not-used'
    })));
    let vehicle = (await call('/transport/vehicles', first.token, { ...transportSetup, registration: 'PAGED', capacity: 26 }, 201)).record;
    for (const student of students) {
      vehicle = (await call(`/transport/vehicles/${vehicle._id}/allocations`, first.token, {
        revision: vehicle.__v, studentEmail: student.email, pickupStopId: vehicle.stops[0]._id,
        dropStopId: vehicle.stops[1]._id, monthlyFeeMinor: 0
      }, 201)).record;
    }
    const firstPage = await call(`/transport/allocations?vehicleId=${vehicle._id}`, first.token);
    const secondPage = await call(`/transport/allocations?vehicleId=${vehicle._id}&page=2`, first.token);
    assert.equal(firstPage.total, 26);
    assert.equal(firstPage.records.length, 25);
    assert.equal(secondPage.records.length, 1);
    assert.equal(new Set([...firstPage.records, ...secondPage.records].map(record => record.allocation.studentId)).size, 26);
    assert.ok(firstPage.records.every(record => record.vehicleId === vehicle._id));
    assert.equal(firstPage.records[0].student.password, undefined);
  });
  const certificateTemplate = {
    name: 'School bonafide', type: 'bonafide', title: 'Bonafide Certificate',
    body: 'This certifies that {studentName} belongs to {schoolName}, {className}. Issued {issueDate}, number {certificateNumber}.',
    signatoryName: 'School Principal', signatoryTitle: 'Principal'
  };
  await t.test('certificate templates and immutable issuance enforce school and family scopes', async () => {
    await call('/modules/certificates', first.token, {}, 410);
    await call('/certificates/templates', teacher.token, undefined, 403);
    await call('/certificates/templates', student.token, undefined, 403);
    await call('/certificates/templates', first.token, { ...certificateTemplate, body: '{studentEmail}' }, 400);
    await call('/certificates/templates', first.token, { ...certificateTemplate, body: '{studentName' }, 400);
    await call('/certificates/templates', first.token, { ...certificateTemplate, body: 'x'.repeat(6001) }, 400);
    let template = (await call('/certificates/templates', first.token, certificateTemplate, 201)).record;
    await call(`/certificates/templates/${template._id}`, second.token, { revision: 0, name: 'Wrong school' }, 404, 'PATCH');
    const request = { studentEmail: student.user.email, templateId: template._id, templateRevision: template.__v, certificateNumber: '001', issueDate: day };
    await call('/certificates/records', first.token, { ...request, studentEmail: outsider.user.email }, 404);
    await call('/certificates/records', student.token, request, 403);
    await call('/certificates/records', first.token, { ...request, issueDate: '2026-02-31' }, 400);
    await call('/certificates/records', first.token, { ...request, issueDate: new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10) }, 400);
    const issued = (await call('/certificates/records', first.token, request, 201)).record;
    assert.equal(issued.certificateNumber, `${first.school.code}-001`);
    assert.match(issued.verificationCode, /^[A-F0-9]{32}$/);
    assert.equal(issued.snapshot.className, `${grade.name} / ${section.name}`);
    assert.ok(issued.snapshot.body.includes(issued.certificateNumber));
    assert.equal(issued.template, undefined);
    await call('/certificates/records', first.token, request, 409);
    await call('/certificates/records', first.token, { ...request, certificateNumber: '002' }, 409);
    const verification = await call(`/certificates/verify/${issued.verificationCode.toLowerCase()}`, null);
    assert.equal(verification.valid, true);
    assert.equal(verification.certificate.studentName, issued.snapshot.studentName);
    assert.equal(verification.certificate.studentId, undefined);
    assert.equal(verification.certificate.body, undefined);
    await call(`/certificates/records/${issued._id}`, outsider.token, undefined, 404);
    await call(`/certificates/records/${issued._id}`, otherClass.token, undefined, 404);
    assert.equal((await call(`/certificates/records/${issued._id}`, student.token)).record._id, issued._id);
    assert.equal((await call(`/certificates/records/${issued._id}?studentId=${student.user.id}`, parentToken)).record._id, issued._id);
    await call(`/certificates/records?studentId=${otherClass.user.id}`, parentToken, undefined, 404);
    await call('/certificates/records', teacher.token, undefined, 403);
    template = (await call('/certificates/templates', first.token)).records.find(record => record._id === template._id);
    await call(`/certificates/templates/${template._id}`, first.token, { revision: 0, body: 'Changed' }, 409, 'PATCH');
    template = (await call(`/certificates/templates/${template._id}`, first.token, { revision: template.__v, body: 'New text for {studentName}.' }, 200, 'PATCH')).record;
    assert.equal((await call(`/certificates/records/${issued._id}`, student.token)).record.snapshot.body, issued.snapshot.body);
    template = (await call(`/certificates/templates/${template._id}`, first.token, { revision: template.__v, status: 'archived' }, 200, 'PATCH')).record;
    await call('/certificates/records', first.token, { ...request, certificateNumber: '003', templateRevision: template.__v }, 409);
    await call(`/certificates/records/${issued._id}/revoke`, student.token, { revision: 0, reason: 'Wrong role' }, 403, 'PATCH');
    await call(`/certificates/records/${issued._id}/revoke`, first.token, { revision: 0, reason: '' }, 400, 'PATCH');
    const responses = await Promise.all([0, 1].map(() => fetch(`http://127.0.0.1:${server.address().port}/api/certificates/records/${issued._id}/revoke`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${first.token}` },
      body: JSON.stringify({ revision: 0, reason: 'Reissued after correction' })
    })));
    assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
    const revoked = await call(`/certificates/verify/${issued.verificationCode}`, null);
    assert.equal(revoked.valid, false);
    assert.equal(revoked.certificate.status, 'revoked');
    assert.equal(revoked.certificate.revocationReason, undefined);
    assert.equal((await call('/certificates/records?status=revoked', student.token)).total, 1);
    await School.updateOne({ _id: first.school._id }, { $set: { status: 'inactive' } });
    assert.equal((await call(`/certificates/verify/${issued.verificationCode}`, null)).certificate.status, 'school-unavailable');
    await School.updateOne({ _id: first.school._id }, { $set: { status: 'active' } });
  });
  await t.test('certificate placeholder expansion is bounded before reserving a template revision', async () => {
    const template = (await call('/certificates/templates', first.token, {
      ...certificateTemplate, name: 'Expansion limits', body: '{studentName}'.repeat(200)
    }, 201)).record;
    const previous = await User.findById(student.user.id).select('name').lean();
    const request = { studentEmail: student.user.email, templateId: template._id, templateRevision: 0, certificateNumber: 'LIMIT', issueDate: day };
    try {
      await User.updateOne({ _id: student.user.id }, { $set: { name: 'X'.repeat(160) } });
      await call('/certificates/records', first.token, request, 400);
      await User.updateOne({ _id: student.user.id }, { $set: { name: 'X'.repeat(161) } });
      await call('/certificates/records', first.token, request, 409);
      assert.equal((await call('/certificates/templates', first.token)).records.find(record => record._id === template._id).__v, 0);
      assert.equal(await Certificate.countDocuments({ certificateNumber: `${first.school.code}-LIMIT` }), 0);
    } finally { await User.updateOne({ _id: student.user.id }, { $set: { name: previous.name } }); }
  });
  await t.test('certificate pagination and legacy handling preserve student scope', async () => {
    let template = (await call('/certificates/templates', first.token, { ...certificateTemplate, name: 'Pagination template' }, 201)).record;
    for (let index = 0; index < 26; index++) {
      await call('/certificates/records', first.token, { templateId: template._id, templateRevision: template.__v, studentEmail: otherClass.user.email, certificateNumber: `PAGE-${index}`, issueDate: day }, 201);
      template = (await call('/certificates/templates', first.token)).records.find(record => record._id === template._id);
    }
    const one = await call('/certificates/records', otherClass.token);
    const two = await call('/certificates/records?page=2', otherClass.token);
    assert.equal(one.total, 26);
    assert.equal(one.records.length, 25);
    assert.equal(two.records.length, 1);
    assert.ok(one.records.every(record => record.studentId === otherClass.user.id));
    assert.equal((await call(`/certificates/records?studentId=${student.user.id}`, parentToken)).total, 1);
    const legacy = { _id: new mongoose.Types.ObjectId(), schoolId: new mongoose.Types.ObjectId(first.school._id),
      studentId: new mongoose.Types.ObjectId(student.user.id), certificateNumber: `LEGACY-${prefix}`, verificationCode: crypto.randomBytes(16).toString('hex').toUpperCase(), template: { private: 'unvalidated' } };
    await Certificate.collection.insertOne(legacy);
    assert.equal((await call('/certificates/records', student.token)).legacyCount, 1);
    await call(`/certificates/records/${legacy._id}`, student.token, undefined, 404);
    await call(`/certificates/verify/${legacy.verificationCode}`, null, undefined, 404);
    await call('/certificates/records?page=0', student.token, undefined, 400);
    await call('/certificates/verify/not-a-code', null, undefined, 400);
  });
  let feePlan, invoice, secondInvoice, feeCategory, examCategory;
  const retryKey = () => crypto.randomBytes(16).toString('hex');
  await t.test('fee plans and frozen student invoices validate academic and family boundaries', async () => {
    await call('/modules/fee-categories', first.token, {}, 410);
    await call('/finance/categories', teacher.token, undefined, 403);
    await call('/finance/categories', student.token, undefined, 403);
    feeCategory = (await call('/finance/categories', first.token, { name: 'Tuition' }, 201)).record;
    examCategory = (await call('/finance/categories', first.token, { name: 'Examination' }, 201)).record;
    await call('/finance/categories', first.token, { name: 'tuition' }, 409);
    const body = { name: 'Term one', classId: grade._id, currency: 'INR', dueOn: day,
      items: [{ categoryId: feeCategory._id, name: 'Tuition', amountMinor: 100000 }, { categoryId: examCategory._id, name: 'Exam', amountMinor: 25000 }] };
    await call('/finance/plans', second.token, body, 404);
    await call('/finance/plans', first.token, { ...body, currency: 'NOT-A-CURRENCY' }, 400);
    await call('/finance/plans', first.token, { ...body, items: [body.items[0], body.items[0]] }, 400);
    await call('/finance/plans', first.token, { ...body, items: [{ ...body.items[0], amountMinor: 1.5 }] }, 400);
    feePlan = (await call('/finance/plans', first.token, body, 201)).record;
    const issued = { studentEmail: student.user.email, planId: feePlan._id, planRevision: 0, invoiceNumber: 'TERM-ONE',
      discountMinor: 5000, discountType: 'scholarship', discountReason: 'School scholarship award' };
    await call('/finance/invoices', first.token, { ...issued, discountMinor: 125001 }, 400);
    await call('/finance/invoices', first.token, { ...issued, studentEmail: otherClass.user.email }, 409);
    await call('/finance/invoices', second.token, issued, 404);
    invoice = (await call('/finance/invoices', first.token, issued, 201)).record;
    assert.equal(invoice.amountMinor, 125000);
    assert.equal(invoice.totalMinor, 120000);
    assert.equal(invoice.balanceMinor, 120000);
    assert.equal(invoice.paymentStatus, 'unpaid');
    assert.equal(invoice.snapshot.className, grade.name);
    assert.equal(invoice.snapshot.yearName, year.name);
    await call('/finance/invoices', first.token, issued, 409);
    assert.equal((await call(`/finance/invoices/${invoice._id}`, student.token)).record._id, invoice._id);
    assert.equal((await call(`/finance/invoices/${invoice._id}?studentId=${student.user.id}`, parentToken)).record._id, invoice._id);
    await call(`/finance/invoices/${invoice._id}`, otherClass.token, undefined, 404);
    await call(`/finance/invoices/${invoice._id}`, outsider.token, undefined, 404);
    await call(`/finance/invoices?studentId=${otherClass.user.id}`, parentToken, undefined, 404);
    await call(`/finance/categories/${examCategory._id}`, first.token, { revision: 0, status: 'archived' }, 200, 'PATCH');
    feePlan = (await call(`/finance/plans/${feePlan._id}`, first.token, { revision: 1, currency: 'USD',
      items: [{ ...body.items[0], amountMinor: 150000 }, body.items[1]] }, 200, 'PATCH')).record;
    const frozen = (await call(`/finance/invoices/${invoice._id}`, student.token)).record;
    assert.equal(frozen.currency, 'INR');
    assert.equal(frozen.items[0].amountMinor, 100000);
    assert.equal(frozen.totalMinor, 120000);
    await call(`/finance/plans/${feePlan._id}`, first.token, { revision: feePlan.__v, classId: otherGrade._id }, 409, 'PATCH');
    const another = (await call('/finance/plans', first.token, { ...body, name: 'Term two', items: [body.items[0], { ...body.items[1], categoryId: feeCategory._id }] }, 201)).record;
    secondInvoice = (await call('/finance/invoices', first.token, { ...issued, planId: another._id, planRevision: 0, invoiceNumber: 'TERM-TWO' }, 201)).record;
    const emptyClass = (await call('/academics/classes', first.token, { name: 'Finance only', academicYearId: year._id }, 201)).record;
    await call('/finance/plans', first.token, { ...body, classId: emptyClass._id, name: 'Protected plan', items: [body.items[0]] }, 201);
    await call(`/academics/classes/${emptyClass._id}`, first.token, undefined, 409, 'DELETE');
  });
  await t.test('cash and bank records are idempotent, capacity checked and never gateway claims', async () => {
    const path = `/finance/invoices/${invoice._id}/payments`;
    const cash = { revision: 0, idempotencyKey: retryKey(), amountMinor: 40000, method: 'cash', receivedOn: day, confirmed: true, note: 'Verified at school office' };
    await call(path, student.token, cash, 403);
    await call(path, first.token, { ...cash, method: 'gateway' }, 400);
    await call(path, first.token, { ...cash, confirmed: false }, 400);
    await call(path, first.token, { ...cash, amountMinor: 120001 }, 400);
    const payment = await call(path, first.token, cash, 201);
    invoice = payment.record;
    assert.equal(invoice.netPaidMinor, 40000);
    assert.equal(invoice.balanceMinor, 80000);
    assert.equal(invoice.paymentStatus, 'partial');
    assert.match(invoice.payments[0].receiptNumber, /-RCPT-[A-F0-9]{20}$/);
    assert.equal((await call(path, first.token, cash)).record.payments.length, 1);
    await call(path, first.token, { ...cash, amountMinor: 39999 }, 409);
    const bank = { ...cash, idempotencyKey: retryKey(), method: 'bank', bankReference: `BANK-${prefix}`, note: '' };
    secondInvoice = (await call(`/finance/invoices/${secondInvoice._id}/payments`, first.token, bank, 201)).record;
    await call(path, first.token, { ...bank, idempotencyKey: retryKey(), revision: 1 }, 409);
    assert.equal((await call(`/finance/invoices/${invoice._id}`, first.token)).record.payments.length, 1);
    const contenders = [0, 1].map(() => ({ ...cash, idempotencyKey: retryKey(), revision: 1, amountMinor: 80000 }));
    const responses = await Promise.all(contenders.map(body => fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${first.token}` }, body: JSON.stringify(body)
    })));
    assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
    invoice = (await call(`/finance/invoices/${invoice._id}`, first.token)).record;
    assert.equal(invoice.netPaidMinor, 120000);
    assert.equal(invoice.balanceMinor, 0);
    assert.equal(invoice.paymentStatus, 'paid');
    assert.equal(invoice.payments.length, 2);
    const listed = await call('/finance/invoices', student.token);
    assert.equal(listed.total, 2);
    assert.equal(listed.records[0].payments, undefined);
    assert.equal(listed.records[0].bankReferences, undefined);
    assert.equal(listed.summary[0].invoicedMinor, 240000);
    assert.equal(listed.summary[0].netPaidMinor, 160000);
    assert.equal(listed.summary[0].balanceMinor, 80000);
  });
  await t.test('audited refunds preserve receipts, prevent over-refunds and permit zero-balance void/reissue', async () => {
    const payment = invoice.payments[0], path = `/finance/invoices/${invoice._id}/payments/${payment._id}/refunds`;
    const refund = { revision: invoice.__v, idempotencyKey: retryKey(), amountMinor: 10000, method: 'cash', refundedOn: day, reason: 'Approved partial refund', confirmed: true };
    await call(path, parentToken, refund, 403);
    await call(path, first.token, { ...refund, amountMinor: 40001 }, 400);
    await call(path, first.token, { ...refund, refundedOn: dateAgo(1) }, 400);
    await call(path, first.token, { ...refund, refundedOn: new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10) }, 400);
    const contenders = [refund, { ...refund, idempotencyKey: retryKey() }];
    const responses = await Promise.all(contenders.map(body => fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${first.token}` }, body: JSON.stringify(body)
    })));
    assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
    const accepted = contenders[responses.findIndex(response => response.status === 201)];
    invoice = (await call(path, first.token, accepted)).record;
    assert.equal(invoice.netPaidMinor, 110000);
    assert.equal(invoice.payments[0].amountMinor, 40000);
    assert.equal(invoice.payments[0].refundedMinor, 10000);
    assert.equal(invoice.payments[0].refunds.length, 1);
    assert.equal(invoice.payments[0].receiptNumber, payment.receiptNumber);
    await call(`/finance/invoices/${invoice._id}/void`, first.token, { revision: invoice.__v, reason: 'Not refundable yet' }, 409, 'PATCH');
    await call(path, first.token, { ...refund, revision: invoice.__v, idempotencyKey: retryKey(), amountMinor: 30001 }, 400);
    invoice = (await call(path, first.token, { ...refund, revision: invoice.__v, idempotencyKey: retryKey(), amountMinor: 30000 }, 201)).record;
    invoice = (await call(`/finance/invoices/${invoice._id}/payments/${invoice.payments[1]._id}/refunds`, first.token, {
      ...refund, revision: invoice.__v, idempotencyKey: retryKey(), amountMinor: 80000
    }, 201)).record;
    assert.equal(invoice.netPaidMinor, 0);
    invoice = (await call(`/finance/invoices/${invoice._id}/void`, first.token, { revision: invoice.__v, reason: 'Fully refunded; corrected fee plan' }, 200, 'PATCH')).record;
    assert.equal(invoice.paymentStatus, 'voided');
    assert.equal(invoice.balanceMinor, 0);
    assert.equal(invoice.payments.length, 2);
    await call(`/finance/invoices/${invoice._id}/payments`, first.token, { revision: invoice.__v, idempotencyKey: retryKey(), amountMinor: 1, method: 'cash', receivedOn: day, confirmed: true }, 409);
    const reissued = (await call('/finance/invoices', first.token, { studentEmail: student.user.email, planId: feePlan._id, planRevision: feePlan.__v, invoiceNumber: 'REISSUED' }, 201)).record;
    assert.equal(reissued.currency, 'USD');
    assert.equal(reissued.totalMinor, 175000);
    const report = await call(`/finance/reports/collections?${query({ from: day, to: day })}`, first.token);
    assert.equal(report.receipts[0].amountMinor, 160000);
    assert.equal(report.receipts[0].count, 3);
    assert.equal(report.refunds[0].amountMinor, 120000);
    assert.equal(report.refunds[0].count, 3);
    await call(`/finance/reports/collections?${query({ from: day, to: day })}`, student.token, undefined, 403);
  });
  await t.test('full scholarships need no receipt, and empty collection reports have explicit arrays', async () => {
    const body = { name: 'Full scholarship plan', classId: grade._id, currency: 'JPY', dueOn: day,
      items: [{ categoryId: feeCategory._id, name: 'Tuition', amountMinor: 100 }] };
    await call('/finance/plans', first.token, { ...body, dueOn: '2026-02-31' }, 400);
    await call('/finance/plans', first.token, { ...body, dueOn: '1900-01-01' }, 400);
    await call(`/finance/categories/${feeCategory._id}`, first.token, { revision: 1, name: 'Stale category' }, 409, 'PATCH');
    const plan = (await call('/finance/plans', first.token, body, 201)).record;
    const issue = { studentEmail: student.user.email, planId: plan._id, planRevision: 0, discountMinor: 100, discountType: 'scholarship' };
    await call('/finance/invoices', first.token, issue, 400);
    const full = (await call('/finance/invoices', first.token, { ...issue, discountReason: 'Full scholarship approved' }, 201)).record;
    assert.equal(full.paymentStatus, 'paid');
    assert.equal(full.totalMinor, 0);
    assert.equal(full.netPaidMinor, 0);
    assert.equal(full.payments.length, 0);
    const report = await call(`/finance/reports/collections?${query({ from: day, to: day })}`, second.token);
    assert.deepEqual(report.receipts, []);
    assert.deepEqual(report.refunds, []);
  });
  await t.test('bank transaction references remain reserved after full refunds and invoice voiding', async () => {
    const refunded = (await call(`/finance/invoices/${secondInvoice._id}/payments/${secondInvoice.payments[0]._id}/refunds`, first.token, {
      revision: secondInvoice.__v, idempotencyKey: retryKey(), amountMinor: 40000, method: 'bank',
      bankReference: `BANK-REFUND-${prefix}`, refundedOn: day, reason: 'Entire bank payment returned', confirmed: true
    }, 201)).record;
    await call(`/finance/invoices/${refunded._id}/void`, first.token, { revision: refunded.__v, reason: 'Returned funds; invoice withdrawn' }, 200, 'PATCH');
    const active = (await call('/finance/invoices', first.token)).records.find(record => record.planId === feePlan._id && record.state === 'issued');
    await call(`/finance/invoices/${active._id}/payments`, first.token, {
      revision: active.__v, idempotencyKey: retryKey(), amountMinor: 1000, method: 'bank',
      bankReference: `BANK-${prefix}`, receivedOn: day, confirmed: true
    }, 409);
    assert.equal((await call(`/finance/invoices/${active._id}`, first.token)).record.netPaidMinor, 0);
  });
  await t.test('fee statements paginate and total all scoped currencies without publishing legacy balances', async () => {
    for (let index = 0; index < 26; index++) {
      const plan = (await call('/finance/plans', first.token, { name: `Paged fees ${index}`, classId: otherGrade._id, currency: index === 25 ? 'JPY' : 'INR',
        dueOn: day, items: [{ categoryId: feeCategory._id, name: 'Tuition', amountMinor: 100 }] }, 201)).record;
      await call('/finance/invoices', first.token, { studentEmail: otherClass.user.email, planId: plan._id, planRevision: 0, invoiceNumber: `PAGE-${index}` }, 201);
    }
    const one = await call('/finance/invoices', otherClass.token), two = await call('/finance/invoices?page=2', otherClass.token);
    assert.equal(one.total, 26);
    assert.equal(one.records.length, 25);
    assert.equal(two.records.length, 1);
    assert.equal(one.summary.find(row => row._id === 'INR').invoicedMinor, 2500);
    assert.equal(one.summary.find(row => row._id === 'JPY').invoicedMinor, 100);
    assert.ok(one.records.every(record => record.studentId === otherClass.user.id));
    const legacy = await StudentFee.create({ schoolId: first.school._id, studentId: otherClass.user.id,
      structureId: new mongoose.Types.ObjectId(), amount: 123, dueDate: new Date() });
    assert.equal((await call('/finance/invoices', otherClass.token)).legacyCount, 1);
    await call(`/finance/invoices/${legacy._id}`, otherClass.token, undefined, 404);
    await call('/finance/invoices?page=0', otherClass.token, undefined, 400);
    await call('/finance/invoices?status=unknown', otherClass.token, undefined, 400);
  });
  const examQuestions = [
    { type: 'mcq', text: 'Single choice', marks: 1, options: ['Correct', 'Incorrect'], correctAnswers: [0] },
    { type: 'multiple-select', text: 'Multiple choices', marks: 1, options: ['A', 'B', 'C'], correctAnswers: [0, 2] },
    { type: 'true-false', text: 'A true statement', marks: 1, correctAnswer: true },
    { type: 'fill-blank', text: 'Water', marks: 1, correctAnswers: ['water', 'H2O'] },
    { type: 'short-answer', text: 'Brief explanation', marks: 2 },
    { type: 'long-answer', text: 'Full explanation', marks: 2 },
    { type: 'numerical', text: 'Inclusive decimal tolerance', marks: 1, correctAnswer: 1, tolerance: 0.1 },
    { type: 'matching', text: 'Match labels', marks: 1, pairs: [{ left: 'One', right: 'First' }, { left: 'Two', right: 'Second' }] }
  ];
  let paper, sitting, savedExamAnswers;
  const examBody = () => ({
    title: 'Scheduled examination', classId: grade._id, sectionId: section._id, subjectId: teaching.subjectId,
    startAt: new Date(Date.now() - 600000).toISOString(), endAt: new Date(Date.now() + 3600000).toISOString(),
    durationMinutes: 10, passingMarks: 6, instructions: 'Save every answer before submitting.', questions: examQuestions
  });
  await t.test('typed examination drafts enforce class ownership, marking rules, schedules and immutable publication', async () => {
    const body = examBody();
    await call('/exams/papers', student.token, body, 403);
    await call('/exams/papers', otherTeacher.token, body, 403);
    await call('/exams/papers', second.token, body, 404);
    await call('/exams/papers', teacher.token, { ...body, maximumMarks: 999 }, 400);
    await call('/exams/papers', teacher.token, { ...body, questions: [{ ...examQuestions[0], correctAnswers: [] }] }, 400);
    await call('/exams/papers', teacher.token, { ...body, startAt: '2026-02-31T12:00:00.000Z' }, 400);
    await call('/exams/papers', teacher.token, { ...body, sectionId: otherSection._id }, 400);
    paper = (await call('/exams/papers', teacher.token, body, 201)).record;
    assert.equal(paper.maximumMarks, 10);
    await call(`/exams/papers/${paper._id}`, otherTeacher.token, undefined, 404);
    await call(`/exams/papers/${paper._id}`, student.token, undefined, 403);
    await call(`/exams/papers/${paper._id}/start`, student.token, {}, 404);
    assert.equal((await call('/exams/papers', student.token)).total, 0);
    paper = (await call(`/exams/papers/${paper._id}`, teacher.token, { revision: 0, title: 'Reviewed examination' }, 200, 'PATCH')).record;
    await call(`/exams/papers/${paper._id}`, teacher.token, { revision: 0, title: 'Stale draft' }, 409, 'PATCH');
    paper = (await call(`/exams/papers/${paper._id}/publish`, teacher.token, { revision: paper.__v })).record;
    await call(`/exams/papers/${paper._id}`, teacher.token, { revision: paper.__v, passingMarks: 0 }, 409, 'PATCH');
    await call(`/exams/papers/${paper._id}/archive`, teacher.token, { revision: paper.__v }, 409);
    await call('/exams/papers?status=unknown', first.token, undefined, 400);
  });
  await t.test('one authorized examination sitting has a fixed deadline and never exposes answer keys or unpublished scores', async () => {
    await call(`/exams/papers/${paper._id}/start`, otherClass.token, {}, 404);
    await call(`/exams/papers/${paper._id}/start`, outsider.token, {}, 404);
    await call(`/exams/papers/${paper._id}/start`, parentToken, {}, 403);
    const [one, two] = await Promise.all([
      call(`/exams/papers/${paper._id}/start`, student.token, {}),
      call(`/exams/papers/${paper._id}/start`, student.token, {})
    ]);
    assert.equal(one.attempt._id, two.attempt._id);
    assert.equal(one.attempt.expiresAt, two.attempt.expiresAt);
    assert.equal(Date.parse(one.attempt.expiresAt) - Date.parse(one.attempt.startedAt), 600000);
    const { ExamSitting } = require('../models/Exams');
    assert.equal(await ExamSitting.countDocuments({ paperId: paper._id, studentId: student.user.id }), 1);
    assert.equal(one.attempt.obtainedMarks, undefined);
    assert.equal(one.attempt.autoMarks, undefined);
    for (const question of one.paper.questions) {
      for (const key of ['correctOptionIds', 'acceptedTexts', 'correctNumber', 'correctPairs', 'explanation']) assert.equal(question[key], undefined);
    }
    const listed = await call('/exams/papers', student.token);
    assert.equal(listed.total, 1);
    assert.equal(listed.records[0].questions, undefined);
    assert.equal((await call('/exams/papers', otherClass.token)).total, 0);
    sitting = one.attempt;
  });
  await t.test('examination drafts recover lost responses and reject competing revisions or protected grading payloads', async () => {
    savedExamAnswers = paper.questions.map(question => ({
      questionId: question.id,
      ...(['mcq', 'multiple-select', 'true-false'].includes(question.type) ? { optionIds: question.correctOptionIds } :
        question.type === 'matching' ? { matches: question.correctPairs } : question.type === 'numerical' ? { number: 1.1 } :
          { text: question.type === 'fill-blank' ? ' WATER ' : '  Preserved written response\nwith indentation' })
    }));
    const path = `/exams/papers/${paper._id}/answers`;
    await call(path, student.token, { revision: 0, answers: savedExamAnswers, obtainedMarks: 10 }, 400, 'PATCH');
    await call(path, student.token, { revision: 0, answers: [{ ...savedExamAnswers[0], optionIds: [savedExamAnswers[0].optionIds[0], savedExamAnswers[0].optionIds[0]] }] }, 400, 'PATCH');
    const body = { revision: 0, answers: savedExamAnswers, reviewQuestionIds: [paper.questions[0].id] };
    sitting = (await call(path, student.token, body, 200, 'PATCH')).attempt;
    const recovered = (await call(path, student.token, body, 200, 'PATCH')).attempt;
    assert.equal(recovered.revision, sitting.revision);
    assert.equal(recovered.answers[4].text, savedExamAnswers[4].text);
    const concurrent = await Promise.all(['One editor', 'Another editor'].map(text =>
      fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student.token}` },
        body: JSON.stringify({ revision: sitting.revision, answers: savedExamAnswers.map((answer, index) => index === 4 ? { ...answer, text } : answer), reviewQuestionIds: [] })
      })));
    assert.deepEqual(concurrent.map(response => response.status).sort(), [200, 409]);
    sitting = (await call(`/exams/papers/${paper._id}/attempt`, student.token)).attempt;
    await call(`/exams/papers/${paper._id}/submit`, student.token, { revision: sitting.revision, answers: [] }, 400);
    await call(`/exams/papers/${paper._id}/submit`, student.token, { revision: 0 }, 409);
    sitting = (await call(`/exams/papers/${paper._id}/submit`, student.token, { revision: sitting.revision })).attempt;
    assert.equal(sitting.status, 'submitted');
    assert.equal(sitting.submitReason, 'manual');
    assert.equal(sitting.obtainedMarks, undefined);
    assert.equal((await call(`/exams/papers/${paper._id}/submit`, student.token, { revision: sitting.revision })).attempt._id, sitting._id);
    await call(path, student.token, { revision: sitting.revision, answers: [] }, 409, 'PATCH');
  });
  await t.test('descriptive evaluation and explicit publication keep family results private until the examination ends', async () => {
    const path = `/exams/papers/${paper._id}/attempts/${sitting._id}`;
    assert.equal((await call('/exams/results', student.token)).total, 0);
    assert.equal((await call(`/exams/results?studentId=${student.user.id}`, parentToken)).total, 0);
    await call(path, outsider.token, undefined, 403);
    await call(path, otherTeacher.token, undefined, 404);
    await call(`${path}/grade`, teacher.token, { revision: sitting.revision }, 400);
    const grades = paper.questions.filter(question => ['short-answer', 'long-answer'].includes(question.type))
      .map(question => ({ questionId: question.id, marks: question.marks, feedback: 'Teacher-reviewed response' }));
    await call(`${path}/grade`, teacher.token, { revision: sitting.revision, grades: [{ ...grades[0], marks: 3 }, grades[1]] }, 400);
    sitting = (await call(`${path}/grade`, teacher.token, { revision: sitting.revision, grades })).record;
    assert.equal((await call(reportPath, parentToken)).exams.length, 0);
    assert.equal(sitting.obtainedMarks, 10);
    assert.equal(sitting.grade, 'A');
    await call(`${path}/publish`, teacher.token, { revision: sitting.__v }, 409);
    const { ExamPaper } = require('../models/Exams');
    // Advance only this fixture's examination window instead of waiting an hour.
    await ExamPaper.updateOne({ _id: paper._id, schoolId: first.school._id }, { $set: { endAt: new Date(Date.now() - 1000) } });
    sitting = (await call(`${path}/publish`, teacher.token, { revision: sitting.__v })).record;
    const familyReport = await call(reportPath, parentToken);
    assert.equal(familyReport.exams[0].obtainedMarks, 10);
    assert.equal(familyReport.exams[0].answers, undefined);
    assert.equal(familyReport.exams[0].snapshot.studentEmail, undefined);
    assert.deepEqual((await call(reportPath, student.token)).exams, familyReport.exams);
    assert.ok(sitting.resultPublishedAt);
    await call(`${path}/grade`, teacher.token, { revision: sitting.__v, grades }, 409);
    const result = await call('/exams/results', student.token);
    assert.equal(result.total, 1);
    assert.equal(result.records[0].obtainedMarks, 10);
    assert.equal(result.summary[0].maximumMarks, 10);
    assert.equal(result.summary[0].obtainedMarks, 10);
    assert.equal((await call(`/exams/results?studentId=${student.user.id}`, parentToken)).total, 1);
    await call(`/exams/results?studentId=${otherClass.user.id}`, parentToken, undefined, 404);
    await call(`/exams/results?studentId=${otherClass.user.id}`, student.token, undefined, 403);
    assert.equal((await call('/exams/results', outsider.token)).total, 0);
    assert.equal((await call(`/exams/papers/${paper._id}/attempt`, student.token)).attempt.obtainedMarks, 10);
  });
  await t.test('deadline finalization grades only confirmed examination answers once, including concurrent recovery', async () => {
    let objective = (await call('/exams/papers', teacher.token, { ...examBody(), title: 'Deadline test', durationMinutes: 1, passingMarks: 1, questions: [examQuestions[0]] }, 201)).record;
    objective = (await call(`/exams/papers/${objective._id}/publish`, teacher.token, { revision: 0 })).record;
    let attempt = (await call(`/exams/papers/${objective._id}/start`, student.token, {})).attempt;
    assert.equal(Date.parse(attempt.expiresAt) - Date.parse(attempt.startedAt), 60000);
    const answers = [{ questionId: objective.questions[0].id, optionIds: objective.questions[0].correctOptionIds }];
    attempt = (await call(`/exams/papers/${objective._id}/answers`, student.token, { revision: 0, answers }, 200, 'PATCH')).attempt;
    const { ExamSitting } = require('../models/Exams'), { finalizeExpired } = require('../services/examService');
    const expiresAt = new Date(Date.now() - 60000);
    await ExamSitting.updateOne({ _id: attempt._id, schoolId: first.school._id }, { $set: { startedAt: new Date(expiresAt.getTime() - 60000), expiresAt } });
    await Promise.all([
      finalizeExpired({ schoolId: first.school._id, paperId: objective._id }),
      call(`/exams/papers/${objective._id}/attempt`, student.token)
    ]);
    const record = await ExamSitting.findById(attempt._id).lean();
    assert.equal(record.status, 'evaluated');
    assert.equal(record.obtainedMarks, 1);
    assert.equal(record.submitReason, 'time-expired');
    assert.equal(record.submittedAt.toISOString(), expiresAt.toISOString());
    assert.equal(record.__v, attempt.revision + 1);
    assert.equal(record.resultPublishedAt, null);
    await call(`/exams/papers/${objective._id}/answers`, student.token, { revision: record.__v, answers: [] }, 409, 'PATCH');
    const recovered = await call(`/exams/papers/${objective._id}/submit`, student.token, { revision: record.__v });
    assert.equal(recovered.canSave, false);
    assert.equal(recovered.attempt.submitReason, 'time-expired');
    assert.equal(recovered.attempt.obtainedMarks, undefined);
  });
  await t.test('withdrawal and teaching deactivation revoke new operations without erasing history', async () => {
    await call(`/academics/enrollments/${enrollment._id}`, first.token, { status: 'withdrawn' }, 200, 'PATCH');
    assert.equal((await call('/school/assignments', student.token)).assignments.length, 0);
    assert.equal((await call('/school/progress', student.token)).submissions.length, 1);
    assert.equal((await call('/learning/homework', student.token)).submissions[0].marks, 85);
    assert.equal((await call('/learning/materials', student.token)).total, 0);
    const roster = await call(`/attendance/roster?${query({ classId: grade._id, sectionId: section._id, date: day })}`, teacher.token);
    assert.equal(roster.students.length, 0);
    await call(`/academics/teacher-assignments/${teaching._id}`, first.token, { status: 'inactive' }, 200, 'PATCH');
    assert.equal((await call('/school/submissions', teacher.token)).submissions.length, 0);
    assert.equal((await call('/learning/homework', teacher.token)).total, 0);
    await call(`/learning/homework/${homework._id}/submissions`, teacher.token, undefined, 403);
    await call(`/attendance/roster?${query({ classId: grade._id, sectionId: section._id, date: day })}`, teacher.token, undefined, 403);
    assert.equal((await call('/school/submissions', first.token)).submissions.length, 1);
  });
  await t.test('only the school admin can grant, customize and revoke teacher permissions', async () => {
    const path = `/school/people/${teacher.user.id}/access`;
    const put = (token, grant, status = 200) => call(path, token, grant, status, 'PUT');
    const catalog = (await call('/school/people', first.token)).roleCatalog;
    const principal = { title: 'Principal', permissions: catalog.presets.Principal, revision: 0 };
    for (const token of [teacher.token, parentToken, student.token]) {
      await put(token, principal, 403);
      await call(path, token, undefined, 403);
    }
    await put(second.token, principal, 404);
    await call(`/school/people/${student.user.id}/access`, first.token, principal, 404, 'PUT');
    await put(first.token, { ...principal, permissions: ['admin'] }, 400);
    await put(first.token, { ...principal, title: 'admin' }, 400);
    await put(first.token, { ...principal, role: 'admin' }, 400);
    await put(first.token, principal);
    const me = await call('/school/me', teacher.token);
    assert.equal(me.user.role, 'teacher');
    assert.equal(me.user.staffAccess.title, 'Principal');
    assert.equal(me.school.teacherJoinCode, undefined);
    await call('/school/people', teacher.token, undefined, 403);
    await call('/academics/audit', teacher.token, undefined, 403);
    await call('/academics/teacher-assignments', teacher.token, {}, 403);
    await call('/school/profile', teacher.token, { name: 'Forbidden' }, 403, 'PATCH');
    await put(teacher.token, principal, 403);
    await put(first.token, principal, 409);
    for (const scope of ['academics', 'attendance', 'timetable', 'examinations']) {
      const data = await call('/academics?scope=' + scope, teacher.token);
      assert.ok(data.classes.length);
      if (scope !== 'academics') assert.equal(data.enrollments.length, 0);
    }
    assert.equal((await call('/school/submissions', teacher.token)).submissions.length, 1);
    assert.ok((await call('/exams/papers', teacher.token)).total > 0);
    await call('/attendance', teacher.token);
    await call('/school/announcements', teacher.token, { title: 'Family day', message: 'Meet us', audience: 'parents' }, 201);
    await call('/library/sync', teacher.token, {});
    await put(first.token, { title: 'Dean', permissions: ['results'], revision: 1 });
    await call('/academics?scope=timetable', teacher.token, undefined, 403);
    await call('/library/sync', teacher.token, {}, 403);
    assert.equal((await call('/school/submissions', teacher.token)).submissions.length, 1);
    await put(first.token, { title: 'Teacher', permissions: [], revision: 2 });
    assert.equal((await call('/school/submissions', teacher.token)).submissions.length, 0);
    const access = await call(path, first.token);
    assert.equal(access.history.length, 3);
    assert.equal(access.history[0].before.title, 'Dean');
    assert.equal(access.history[0].after.title, 'Teacher');
  });
  await t.test('logout revokes the actual token and immediate sign-in creates a new session', async () => {
    tokenHashes.push(crypto.createHash('sha256').update(student.token).digest('hex'));
    await call('/auth/logout', student.token, {});
    await call('/school/me', student.token, undefined, 401);
    const signedIn = await call('/auth/signin', null, {
      email: `${prefix}-student@example.invalid`, password: 'TestPassword123!'
    });
    assert.notEqual(signedIn.token, student.token);
    await call('/school/me', signedIn.token);
  });
});
