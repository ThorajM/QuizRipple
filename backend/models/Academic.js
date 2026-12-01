const mongoose = require('mongoose');

const academicYearSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  name: { type: String, required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  isCurrent: { type: Boolean, default: false }
}, { timestamps: true });

const classSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear' },
  name: { type: String, required: true },
  capacity: { type: Number, default: 40 },
  classTeacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
classSchema.index({ schoolId: 1, academicYearId: 1, name: 1 }, { unique: true });

const sectionSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true, index: true },
  name: { type: String, required: true },
  capacity: { type: Number, default: 40 },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
sectionSchema.index({ schoolId: 1, classId: 1, name: 1 }, { unique: true });

const subjectSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  name: { type: String, required: true },
  code: { type: String, default: '' },
  classIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass' }],
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

const enrollmentSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
  sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSection', required: true },
  academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear', required: true },
  rollNumber: { type: String, default: '' },
  status: { type: String, enum: ['active', 'promoted', 'withdrawn'], default: 'active' }
}, { timestamps: true });
enrollmentSchema.index({ schoolId: 1, studentId: 1, academicYearId: 1 }, { unique: true });

module.exports = {
  AcademicYear: mongoose.model('AcademicYear', academicYearSchema),
  SchoolClass: mongoose.model('SchoolClass', classSchema),
  SchoolSection: mongoose.model('SchoolSection', sectionSchema),
  SchoolSubject: mongoose.model('SchoolSubject', subjectSchema),
  StudentEnrollment: mongoose.model('StudentEnrollment', enrollmentSchema)
};
