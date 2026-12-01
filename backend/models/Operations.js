const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
  sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSection', required: true },
  date: { type: String, required: true, index: true },
  status: { type: String, enum: ['present', 'absent', 'late', 'half-day', 'leave'], required: true },
  remarks: { type: String, default: '' },
  markedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });
attendanceSchema.index({ schoolId: 1, studentId: 1, date: 1 }, { unique: true });

const periodSchema = new mongoose.Schema({
  name: { type: String, required: true },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true }
}, { _id: false });

const timetableEntrySchema = new mongoose.Schema({
  name: { type: String, required: true },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSubject', required: true },
  room: { type: String, default: '' }
}, { _id: false });

const timetableSchema = new mongoose.Schema({
  schemaVersion: { type: Number, default: 2 },
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
  sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSection', required: true },
  day: { type: String, enum: ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'], required: true },
  periods: { type: [periodSchema], default: [] },
  entries: { type: [timetableEntrySchema], default: [] }
}, { timestamps: true });
timetableSchema.index({ schoolId: 1, classId: 1, sectionId: 1, day: 1 }, { unique: true });

const parentLinkSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  relationship: { type: String, default: 'Guardian' },
  verified: { type: Boolean, default: false }
}, { timestamps: true });
parentLinkSchema.index({ schoolId: 1, parentId: 1, studentId: 1 }, { unique: true });

const notificationSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  audience: { type: String, enum: ['all','teachers','students','parents','specific'], default: 'all' },
  title: { type: String, required: true },
  message: { type: String, required: true },
  type: { type: String, enum: ['info','success','warning','danger'], default: 'info' },
  readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  scheduledAt: { type: Date, default: null }
}, { timestamps: true });

const auditSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', default: null, index: true },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  action: { type: String, required: true },
  entity: { type: String, required: true },
  entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
  before: { type: mongoose.Schema.Types.Mixed, default: null },
  after: { type: mongoose.Schema.Types.Mixed, default: null },
  ipAddress: { type: String, default: '' }
}, { timestamps: true });

module.exports = {
  Attendance: mongoose.model('Attendance', attendanceSchema),
  Timetable: mongoose.model('Timetable', timetableSchema),
  ParentStudent: mongoose.model('ParentStudent', parentLinkSchema),
  Notification: mongoose.model('Notification', notificationSchema),
  AuditLog: mongoose.model('AuditLog', auditSchema)
};
