const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
  subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSubject', default: null },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' }
}, { timestamps: true });

schema.index({ schoolId: 1, teacherId: 1, classId: 1, subjectId: 1 }, { unique: true });

module.exports = mongoose.model('TeacherAssignment', schema);
