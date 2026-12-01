const mongoose = require('mongoose');

const submissionSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  assignmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Assignment', required: true, index: true },
  quizId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolQuiz', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  answers: { type: [mongoose.Schema.Types.Mixed], default: [] },
  correctAnswers: { type: Number, default: 0 },
  earnedPoints: { type: Number, default: 0 },
  totalPoints: { type: Number, default: 0 },
  answeredQuestions: { type: Number, default: 0 },
  totalQuestions: { type: Number, required: true },
  percentage: { type: Number, default: 0, min: 0, max: 100 },
  passed: { type: Boolean, default: false },
  timeSpent: { type: Number, default: 0 },
  submittedAt: { type: Date, default: Date.now }
}, { timestamps: true });

submissionSchema.index({ assignmentId: 1, studentId: 1 }, { unique: true });

module.exports = mongoose.model('QuizSubmission', submissionSchema);
