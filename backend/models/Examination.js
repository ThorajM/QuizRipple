const mongoose = require('mongoose');

const attemptSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  examinationId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolExamination', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  answers: { type: [mongoose.Schema.Types.Mixed], default: [] },
  startedAt: { type: Date, required: true },
  submittedAt: { type: Date, default: null },
  totalMarks: { type: Number, default: 0 },
  obtainedMarks: { type: Number, default: 0 },
  percentage: { type: Number, default: 0 },
  grade: { type: String, default: '' },
  passed: { type: Boolean, default: false },
  evaluatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  status: { type: String, enum: ['in-progress','submitted','evaluated','published'], default: 'in-progress' }
}, { timestamps: true });
attemptSchema.index({ examinationId: 1, studentId: 1 }, { unique: true });

const examinationSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true },
  subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSubject', default: null },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
  sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSection', default: null },
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  durationMinutes: { type: Number, required: true },
  maximumMarks: { type: Number, required: true },
  passingMarks: { type: Number, required: true },
  instructions: { type: String, default: '' },
  questions: { type: [mongoose.Schema.Types.Mixed], default: [] },
  originalDocument: { type: mongoose.Schema.Types.Mixed, default: null },
  status: { type: String, enum: ['draft','scheduled','published','closed'], default: 'draft' }
}, { timestamps: true });

module.exports = {
  Examination: mongoose.model('SchoolExamination', examinationSchema),
  ExamAttempt: mongoose.model('ExamAttempt', attemptSchema)
};
