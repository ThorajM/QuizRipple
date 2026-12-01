const mongoose = require('mongoose');

const optionSchema = new mongoose.Schema({
  id: { type: String, required: true },
  text: { type: String, required: true },
  correct: { type: Boolean, default: false }
}, { _id: false });

const questionSchema = new mongoose.Schema({
  id: { type: String, required: true },
  text: { type: String, required: true },
  type: { type: String, enum: ['mcq','multiple-select','true-false','fill','short','long','numerical','match'], default: 'mcq' },
  category: { type: String, default: 'General' },
  explanation: { type: String, default: '' },
  difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
  points: { type: Number, default: 1, min: 0 },
  options: { type: [optionSchema], required: true }
}, { _id: false });

const quizSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, default: '', maxlength: 1000 },
  subject: { type: String, default: 'General', trim: true },
  timeLimit: { type: Number, default: 1800, min: 60 },
  passingScore: { type: Number, default: 70, min: 0, max: 100 },
  questions: { type: [questionSchema], default: [] },
  status: { type: String, enum: ['draft', 'published'], default: 'draft' }
}, { timestamps: true });

module.exports = mongoose.model('SchoolQuiz', quizSchema);
