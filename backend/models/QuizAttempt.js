const mongoose = require('mongoose');

const quizAttemptSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  assignmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Assignment', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  startedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  draftAnswers: {
    type: [new mongoose.Schema({
      questionId: { type: String, required: true },
      optionId: { type: String, required: true }
    }, { _id: false })],
    default: [],
    validate: answers => answers.length <= 200
  },
  draftRevision: { type: Number, default: 0, min: 0 },
  draftSavedAt: { type: Date, default: null }
}, { timestamps: true });

quizAttemptSchema.index({ assignmentId: 1, studentId: 1 }, { unique: true });

module.exports = mongoose.model('QuizAttempt', quizAttemptSchema);