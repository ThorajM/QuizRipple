const mongoose = require('mongoose');
const { questionTypes } = require('../services/examGrading');

const reference = ref => ({ type: mongoose.Schema.Types.ObjectId, ref, required: true });
const whole = (min, max) => ({ type: Number, min, max, validate: Number.isSafeInteger, required: true });
const bounded = (type, maximum) => ({ type: [type], default: undefined, validate: values => values.length <= maximum });
const optionSchema = new mongoose.Schema({
  id: { type: String, required: true, maxlength: 40 }, text: { type: String, required: true, maxlength: 500 }
}, { _id: false });
const pairSchema = new mongoose.Schema({
  leftId: { type: String, required: true, maxlength: 40 }, rightId: { type: String, required: true, maxlength: 40 }
}, { _id: false });
const questionSchema = new mongoose.Schema({
  id: { type: String, required: true, maxlength: 40 }, type: { type: String, enum: questionTypes, required: true },
  text: { type: String, required: true, maxlength: 6000 }, marks: whole(1, 1000),
  explanation: { type: String, default: '', maxlength: 2000 },
  options: bounded(optionSchema, 10), correctOptionIds: bounded(String, 10), acceptedTexts: bounded(String, 10),
  correctNumber: { type: Number, min: -1e12, max: 1e12, validate: Number.isFinite },
  tolerance: { type: Number, min: 0, max: 1e9, validate: Number.isFinite },
  leftItems: bounded(optionSchema, 10), rightItems: bounded(optionSchema, 10), correctPairs: bounded(pairSchema, 10)
}, { _id: false });
const paperSchema = new mongoose.Schema({
  schoolId: reference('School'), createdBy: reference('User'), academicYearId: reference('AcademicYear'),
  classId: reference('SchoolClass'), sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSection', default: null },
  subjectId: reference('SchoolSubject'),
  title: { type: String, required: true, maxlength: 160 }, instructions: { type: String, default: '', maxlength: 10000 },
  startAt: { type: Date, required: true }, endAt: { type: Date, required: true }, durationMinutes: whole(1, 240),
  maximumMarks: whole(1, 200000), passingMarks: whole(0, 200000),
  questions: { type: [questionSchema], required: true, validate: values => values.length >= 1 && values.length <= 200 },
  status: { type: String, enum: ['draft', 'published', 'closed', 'archived'], default: 'draft' },
  publishedAt: { type: Date, default: null }
}, { timestamps: true });
paperSchema.index({ schoolId: 1, classId: 1, startAt: -1 });
paperSchema.index({ schoolId: 1, createdBy: 1, startAt: -1 });

const answerSchema = new mongoose.Schema({
  questionId: { type: String, required: true, maxlength: 40 }, optionIds: bounded(String, 10),
  text: { type: String, maxlength: 10000 }, number: { type: Number, min: -1e12, max: 1e12, validate: Number.isFinite },
  matches: bounded(pairSchema, 10)
}, { _id: false });
const detailSchema = new mongoose.Schema({
  questionId: { type: String, required: true, maxlength: 40 }, maximumMarks: whole(1, 1000),
  awardedMarks: { type: Number, min: 0, max: 1000, default: null, validate: value => value === null || Number.isSafeInteger(value) },
  feedback: { type: String, default: '', maxlength: 2000 }
}, { _id: false });
const sittingSchema = new mongoose.Schema({
  schoolId: reference('School'), paperId: reference('ExamPaper'), studentId: reference('User'),
  answers: { ...bounded(answerSchema, 200), default: [] }, reviewQuestionIds: { ...bounded(String, 200), default: [] },
  startedAt: { type: Date, required: true }, expiresAt: { type: Date, required: true },
  savedAt: { type: Date, default: null }, submittedAt: { type: Date, default: null }, finalizedAt: { type: Date, default: null },
  submitReason: { type: String, enum: ['manual', 'time-expired', null], default: null },
  status: { type: String, enum: ['in-progress', 'submitted', 'evaluated'], default: 'in-progress' },
  snapshot: { type: new mongoose.Schema({
    title: { type: String, required: true, maxlength: 160 },
    studentName: { type: String, required: true, maxlength: 160 }, studentEmail: { type: String, required: true, maxlength: 254 },
    className: { type: String, required: true, maxlength: 240 }, sectionName: { type: String, default: '', maxlength: 240 },
    subjectId: reference('SchoolSubject'), subjectName: { type: String, required: true, maxlength: 160 },
    maximumMarks: whole(1, 200000), passingMarks: whole(0, 200000)
  }, { _id: false }), required: true },
  scoreDetails: { ...bounded(detailSchema, 200), default: [] }, autoMarks: { ...whole(0, 200000), default: 0 },
  obtainedMarks: { type: Number, min: 0, max: 200000, default: null },
  percentage: { type: Number, min: 0, max: 100, default: null },
  passed: { type: Boolean, default: null }, grade: { type: String, enum: ['A', 'B', 'C', 'D', 'P', 'F', null], default: null },
  evaluatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, evaluatedAt: { type: Date, default: null },
  resultPublishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, resultPublishedAt: { type: Date, default: null }
}, { timestamps: true });
sittingSchema.index({ paperId: 1, studentId: 1 }, { unique: true });
sittingSchema.index({ status: 1, expiresAt: 1 });
sittingSchema.index({ schoolId: 1, studentId: 1, resultPublishedAt: -1 });

module.exports = {
  ExamPaper: mongoose.model('ExamPaper', paperSchema),
  ExamSitting: mongoose.model('ExamSitting', sittingSchema)
};
