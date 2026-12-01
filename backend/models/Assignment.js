const mongoose = require('mongoose');

const assignmentSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  quizId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolQuiz', required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true, trim: true },
  targetType: { type: String, enum: ['all', 'class'], default: 'all' },
  targetClass: { type: String, default: '' },
  targetClassId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', default: null },
  dueAt: { type: Date, required: true },
  status: { type: String, enum: ['scheduled', 'active', 'closed'], default: 'active' }
}, { timestamps: true });

module.exports = mongoose.model('Assignment', assignmentSchema);
