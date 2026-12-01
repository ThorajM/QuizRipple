const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const User = require('./models/User');
const School = require('./models/School');
const { AcademicYear, SchoolClass, SchoolSection, SchoolSubject, StudentEnrollment } = require('./models/Academic');
const { ParentStudent } = require('./models/Operations');
const TeacherAssignment = require('./models/TeacherAssignment');

async function seed() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seeding is disabled in production');
  await mongoose.connect(process.env.MONGO_URI);
  await require('./migrateAcademicIndexes')();

  const superPassword = process.env.SUPERADMIN_PASSWORD || 'SuperAdmin123!';
  await User.findOneAndUpdate(
    { email: 'superadmin@schoolsphere.local' },
    {
      name: 'SchoolSphere Super Admin',
      email: 'superadmin@schoolsphere.local',
      password: await bcrypt.hash(superPassword, 12),
      role: 'superadmin',
      isEmailVerified: true
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  let school = await School.findOne({ code: 'SS-DEMO-10001' });
  if (!school) {
    const admin = await User.findOneAndUpdate(
      { email: 'admin@demo-school.local' },
      {
        name: 'Demo School Admin',
        email: 'admin@demo-school.local',
        password: await bcrypt.hash('Admin123!', 12),
        role: 'admin',
        isEmailVerified: true
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    school = await School.create({
      name: 'Demo International School',
      code: 'SS-DEMO-10001',
      schoolType: 'Co-educational',
      boardAffiliation: 'CBSE',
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
    admin.schoolId = school._id;
    await admin.save();
  }

  const now = new Date();
  const startYear = now.getUTCFullYear() - (now.getUTCMonth() < 3 ? 1 : 0);
  const yearName = `${startYear}-${startYear + 1}`;
  const year = await AcademicYear.findOneAndUpdate(
    { schoolId: school._id, name: yearName },
    { name: yearName, startDate: new Date(`${startYear}-04-01`), endDate: new Date(`${startYear + 1}-03-31`), isCurrent: true },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const grade = await SchoolClass.findOneAndUpdate(
    { schoolId: school._id, academicYearId: year._id, name: 'Class 10' },
    { schoolId: school._id, academicYearId: year._id, name: 'Class 10', capacity: 40 },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  const section = await SchoolSection.findOneAndUpdate(
    { schoolId: school._id, classId: grade._id, name: 'A' },
    { schoolId: school._id, classId: grade._id, name: 'A', capacity: 40 },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  const subject = await SchoolSubject.findOneAndUpdate(
    { schoolId: school._id, name: 'Mathematics' },
    { schoolId: school._id, name: 'Mathematics', code: 'MATH', classIds: [grade._id] },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const teacher = await User.findOneAndUpdate(
    { email: 'teacher@demo-school.local' },
    { name: 'Demo Teacher', email: 'teacher@demo-school.local', password: await bcrypt.hash('Teacher123!', 12), role: 'teacher', schoolId: school._id, isEmailVerified: true },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  const student = await User.findOneAndUpdate(
    { email: 'student@demo-school.local' },
    { name: 'Demo Student', email: 'student@demo-school.local', password: await bcrypt.hash('Student123!', 12), role: 'student', schoolId: school._id, className: 'Class 10', isEmailVerified: true },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  const parent = await User.findOneAndUpdate(
    { email: 'parent@demo-school.local' },
    { name: 'Demo Parent', email: 'parent@demo-school.local', password: await bcrypt.hash('Parent123!', 12), role: 'parent', schoolId: school._id, isEmailVerified: true },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  await ParentStudent.findOneAndUpdate(
    { schoolId: school._id, parentId: parent._id, studentId: student._id },
    { schoolId: school._id, parentId: parent._id, studentId: student._id, relationship: 'Parent', verified: true },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  await StudentEnrollment.updateMany(
    { schoolId: school._id, studentId: student._id, academicYearId: { $ne: year._id }, status: 'active' },
    { $set: { status: 'promoted' } }
  );
  await StudentEnrollment.findOneAndUpdate(
    { schoolId: school._id, studentId: student._id, academicYearId: year._id },
    { schoolId: school._id, studentId: student._id, classId: grade._id, sectionId: section._id, academicYearId: year._id, rollNumber: '10A-001', status: 'active' },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  await TeacherAssignment.findOneAndUpdate(
    { schoolId: school._id, teacherId: teacher._id, classId: grade._id, subjectId: subject._id },
    { $set: { status: 'active' } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  await School.updateOne({ _id: school._id }, { $set: { currentAcademicYearId: year._id, timeZone: 'Asia/Kolkata' } });

  console.log('Demo data seeded');
  console.log('Super Admin: superadmin@schoolsphere.local / ' + superPassword);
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
