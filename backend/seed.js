const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { createHash } = require('node:crypto');
require('dotenv').config();

const User = require('./models/User');
const School = require('./models/School');
const SchoolEvent = require('./models/SchoolEvent');
const { AcademicYear, SchoolClass, SchoolSection, SchoolSubject, StudentEnrollment } = require('./models/Academic');
const { Attendance, ParentStudent, Timetable } = require('./models/Operations');
const { Homework, StudyMaterial, LibraryBook } = require('./models/SchoolModules');
const TeacherAssignment = require('./models/TeacherAssignment');
const Announcement = require('./models/Announcement');
const Quiz = require('./models/Quiz');
const Assignment = require('./models/Assignment');
const { normalizeQuestions } = require('./services/schoolAssessment');
const { schoolToday } = require('./services/schoolAccess');

async function seedAccount(email, password, fields) {
  return User.findOneAndUpdate({ email }, {
    $set: { ...fields, password: await bcrypt.hash(password, 12), isActive: true, emailVerificationRequired: false },
    $inc: { authVersion: 1 },
    $unset: { passwordResetHash: '', passwordResetExpiresAt: '', passwordResetRequestedAt: '' }
  }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true });
}

function seedRecord(model, filter, fields, now) {
  return model.findOneAndUpdate(filter, {
    $setOnInsert: { ...fields, createdAt: now, updatedAt: now }
  }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, runValidators: true, timestamps: false });
}

async function seedSchoolwork(school, grade, section, subject, admin, teacher, student, now) {
  const schoolId = school._id;
  const scope = { schoolId, classId: grade._id, sectionId: section._id };
  const lesson = { ...scope, subjectId: subject._id, teacherId: teacher._id };
  const dueAt = new Date(now.getTime() + 7 * 86400000);
  const recordId = (key, scopeId = schoolId) =>
    new mongoose.Types.ObjectId(createHash('sha256').update(`${scopeId}:${key}`).digest('hex').slice(0, 24));
  const quiz = await seedRecord(Quiz, { _id: recordId('math-quiz', grade._id) }, {
    schoolId, createdBy: teacher._id, title: 'Algebra warm-up', subject: subject.name,
    description: 'Practise solving simple equations and expanding brackets.',
    timeLimit: 600, passingScore: 60, status: 'published',
    questions: normalizeQuestions([
      { text: 'If 3x + 5 = 20, what is x?', options: [{ text: '4' }, { text: '5', correct: true }, { text: '8' }] },
      { text: 'Which expression is equal to 2(x + 3)?', options: [{ text: '2x + 3' }, { text: 'x + 6' }, { text: '2x + 6', correct: true }] },
      { text: 'Which value of x makes x² = 49 true?', options: [{ text: '7', correct: true }, { text: '14' }, { text: '24.5' }] }
    ], subject.name)
  }, now);
  await Promise.all([
    seedRecord(Assignment, { _id: recordId('math-assignment', grade._id) }, {
      schoolId, quizId: quiz._id, createdBy: teacher._id, title: 'Class 10 algebra practice',
      targetType: 'class', targetClass: grade.name, targetClassId: grade._id, dueAt, status: 'active'
    }, now),
    seedRecord(Homework, { _id: recordId('math-homework', grade._id) }, {
      ...lesson, title: 'Show your algebra steps', instructions: 'Solve 4x − 7 = 17. Explain how you check your answer.',
      dueAt, totalMarks: 5, status: 'published'
    }, now),
    seedRecord(StudyMaterial, { _id: recordId('math-material', grade._id) }, {
      ...lesson, title: 'Solving linear equations',
      description: 'Keep an equation balanced by applying the same operation to each side. To check your solution, substitute it back into the original equation.',
      status: 'active'
    }, now),
    seedRecord(SchoolEvent, { _id: recordId('family-meeting', grade.academicYearId) }, {
      schoolId, createdBy:admin._id, title:'Family open house', kind:'Meeting',
      date:schoolToday(school, new Date(now.getTime() + 3 * 86400000)), location:'School auditorium',
      details:'Meet your class teachers and visit the student project gallery.'
    }, now),
    seedRecord(Announcement, { _id: recordId('welcome-notice') }, {
      schoolId, authorId: admin._id, title: 'Welcome to the school workspace',
      message: 'Class 10 students can find their algebra practice in My Tests and their reading guide in Homework and materials. Families can follow published progress under My Children.',
      audience: 'all'
    }, now),
    seedRecord(Timetable, { ...scope, day: 'Monday' }, {
      entries: [{ name: 'Period 1', startTime: '09:00', endTime: '09:45', teacherId: teacher._id, subjectId: subject._id, room: 'Room 10A' }]
    }, now),
    seedRecord(Attendance, { schoolId, studentId: student._id, date: schoolToday(school, now) }, {
      classId: grade._id, sectionId: section._id, status: 'present', markedBy: teacher._id
    }, now),
    seedRecord(LibraryBook, { _id: recordId('library-title') }, {
      schoolId, title: 'School Mathematics Practice', author: 'SchoolSphere Demo Faculty',
      category: 'Mathematics', quantity: 8, availableCopies: 8
    }, now)
  ]);
}

async function seed() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seeding is disabled in production');
  await mongoose.connect(process.env.MONGO_URI);
  await require('./migrations/migrateAcademicIndexes')();

  const superPassword = process.env.SUPERADMIN_PASSWORD || 'SuperAdmin123!';
  await seedAccount('superadmin@schoolsphere.local', superPassword, { name: 'SchoolSphere Super Admin', role: 'superadmin' });

  let school = await School.findOne({ code: 'SS-DEMO-10001' });
  const admin = await seedAccount('admin@demo-school.local', 'Admin123!', { name: 'Demo School Admin', role: 'admin' });
  if (!school) {
    school = await School.create({
      name: 'Demo International School',
      code: 'SS-DEMO-10001',
      schoolType: 'Co-educational',
      boardAffiliation: 'CBSE',
      board: 'CBSE',
      address: 'Demo Campus',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      schoolEmail: 'office@demo-school.local',
      principalName: 'Demo Principal',
      adminId: admin._id,
      teacherJoinCode: 'TEACH-DEMO',
      studentJoinCode: 'STUDENT-DEMO'
    });
  }
  await User.updateOne({ _id: admin._id }, { $set: { schoolId: school._id } });

  const now = new Date();
  school.timeZone = 'Asia/Kolkata';
  const [yearNumber, month] = schoolToday(school, now).split('-').map(Number);
  const startYear = yearNumber - Number(month < 4);
  const yearName = `${startYear}-${startYear + 1}`;
  const year = await AcademicYear.findOneAndUpdate(
    { schoolId: school._id, name: yearName },
    { name: yearName, startDate: new Date(`${startYear}-04-01`), endDate: new Date(`${startYear + 1}-03-31`), isCurrent: true },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
  await AcademicYear.updateMany({ schoolId: school._id, _id: { $ne: year._id }, isCurrent: true }, { $set: { isCurrent: false } });

  const grade = await SchoolClass.findOneAndUpdate(
    { schoolId: school._id, academicYearId: year._id, name: 'Class 10' },
    { schoolId: school._id, academicYearId: year._id, name: 'Class 10', capacity: 40 },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
  const section = await SchoolSection.findOneAndUpdate(
    { schoolId: school._id, classId: grade._id, name: 'A' },
    { schoolId: school._id, classId: grade._id, name: 'A', capacity: 40 },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
  const subject = await SchoolSubject.findOneAndUpdate(
    { schoolId: school._id, name: 'Mathematics' },
    { $setOnInsert: { code: 'MATH' }, $addToSet: { classIds: grade._id } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  const schoolId = school._id;
  const [teacher, student, parent] = await Promise.all([
    seedAccount('teacher@demo-school.local', 'Teacher123!', { name: 'Demo Teacher', role: 'teacher', schoolId }),
    seedAccount('student@demo-school.local', 'Student123!', { name: 'Demo Student', role: 'student', schoolId, className: grade.name }),
    seedAccount('parent@demo-school.local', 'Parent123!', { name: 'Demo Parent', role: 'parent', schoolId })
  ]);
  await ParentStudent.findOneAndUpdate(
    { schoolId: school._id, parentId: parent._id, studentId: student._id },
    { schoolId: school._id, parentId: parent._id, studentId: student._id, relationship: 'Parent', verified: true },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
  await StudentEnrollment.updateMany(
    { schoolId: school._id, studentId: student._id, academicYearId: { $ne: year._id }, status: 'active' },
    { $set: { status: 'promoted' } }
  );
  await StudentEnrollment.findOneAndUpdate(
    { schoolId: school._id, studentId: student._id, academicYearId: year._id },
    { schoolId: school._id, studentId: student._id, classId: grade._id, sectionId: section._id, academicYearId: year._id, rollNumber: '10A-001', status: 'active' },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
  await TeacherAssignment.findOneAndUpdate(
    { schoolId: school._id, teacherId: teacher._id, classId: grade._id, subjectId: subject._id },
    { $set: { status: 'active' } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
  await School.updateOne({ _id: schoolId }, { $set: { adminId: admin._id, currentAcademicYearId: year._id, timeZone: school.timeZone } });
  await seedSchoolwork(school, grade, section, subject, admin, teacher, student, now);

  console.log('Demo data seeded');
  console.log('Super Admin: superadmin@schoolsphere.local / ' + (process.env.SUPERADMIN_PASSWORD ? 'configured password' : superPassword));
  console.log('Admin: admin@demo-school.local / Admin123!');
  console.log('Teacher: teacher@demo-school.local / Teacher123!');
  console.log('Student: student@demo-school.local / Student123!');
  console.log('Parent: parent@demo-school.local / Parent123!');
  await mongoose.disconnect();
}

seed().catch(async error => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
