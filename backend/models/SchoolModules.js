const mongoose = require('mongoose');

const homeworkSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
  sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSection' },
  subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSubject' },
  title: { type: String, required: true },
  instructions: { type: String, default: '' },
  attachments: [{ type: mongoose.Schema.Types.Mixed }],
  dueAt: { type: Date, required: true },
  totalMarks: { type: Number, default: 100 },
  status: { type: String, enum: ['draft','published','closed'], default: 'draft' }
}, { timestamps: true });

const homeworkSubmissionSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  homeworkId: { type: mongoose.Schema.Types.ObjectId, ref: 'Homework', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  attachments: [{ type: mongoose.Schema.Types.Mixed }],
  textResponse: { type: String, default: '' },
  submittedAt: { type: Date, default: Date.now },
  evaluatedAt: { type: Date, default: null },
  evaluatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  status: { type: String, enum: ['submitted','late','under-review','evaluated','resubmission'], default: 'submitted' },
  marks: { type: Number, default: null },
  feedback: { type: String, default: '' }
}, { timestamps: true });
homeworkSubmissionSchema.index({ schoolId: 1, homeworkId: 1, studentId: 1 }, { unique: true });

const materialSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSubject' },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass' },
  sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSection' },
  files: [{ type: mongoose.Schema.Types.Mixed }],
  status: { type: String, enum: ['active','archived'], default: 'active' }
}, { timestamps: true });

const feeCategorySchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  name: { type: String, required: true },
  description: { type: String, default: '' }
}, { timestamps: true });

const feeStructureSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear', required: true },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
  name: { type: String, required: true },
  items: [{ name: String, categoryId: mongoose.Schema.Types.ObjectId, amount: Number }],
  dueDate: { type: Date, required: true },
  discountAllowed: { type: Boolean, default: true }
}, { timestamps: true });

const studentFeeSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  structureId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeeStructure', required: true },
  amount: { type: Number, required: true },
  discount: { type: Number, default: 0 },
  paidAmount: { type: Number, default: 0 },
  dueAmount: { type: Number, default: 0 },
  dueDate: { type: Date, required: true },
  status: { type: String, enum: ['pending','partial','paid','overdue','refunded'], default: 'pending' }
}, { timestamps: true });

const paymentSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  studentFeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentFee', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  amount: { type: Number, required: true },
  method: { type: String, enum: ['cash','bank','upi','card','gateway','adjustment'], required: true },
  providerPaymentId: { type: String, default: '' },
  providerSignature: { type: String, default: '' },
  status: { type: String, enum: ['initiated','completed','failed','refunded'], default: 'initiated' },
  receiptNumber: { type: String, unique: true, sparse: true },
  receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
paymentSchema.index({ schoolId: 1, providerPaymentId: 1 }, { unique: true, sparse: true });

const activeLoanSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  issuedAt: { type: Date, required: true },
  dueAt: { type: Date, required: true },
  issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  fineRateMinor: { type: Number, required: true },
  currency: { type: String, required: true }
});
const circulationEventSchema = new mongoose.Schema({
  action: { type: String, enum: ['issue', 'return'], required: true },
  loan: { type: activeLoanSchema, required: true },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  returnedAt: { type: Date, default: null },
  returnedOn: { type: String, default: '' },
  fineMinor: { type: Number, default: 0 },
  ipAddress: { type: String, default: '' }
});
const libraryBookSchema = new mongoose.Schema({
  schemaVersion: { type: Number, default: 2 },
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  title: { type: String, required: true },
  author: { type: String, default: '' },
  isbn: { type: String, default: '' },
  publisher: { type: String, default: '' },
  category: { type: String, default: '' },
  quantity: { type: Number, default: 1 },
  availableCopies: { type: Number },
  status: { type: String, enum: ['active', 'archived'], default: 'active' },
  activeLoans: { type: [activeLoanSchema], default: [], validate: value => value.length <= 1000 },
  pendingEvents: { type: [circulationEventSchema], default: [], validate: value => value.length <= 100 }
}, { timestamps: true });

const bookIssueSchema = new mongoose.Schema({
  schemaVersion: { type: Number, default: 2 },
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'LibraryBook', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  issuedAt: { type: Date, default: Date.now },
  dueAt: { type: Date, required: true },
  returnedAt: { type: Date, default: null },
  fine: { type: Number, default: 0 },
  fineRateMinor: { type: Number, default: 0 },
  fineMinor: { type: Number, default: 0 },
  currency: { type: String, default: 'INR' },
  issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  returnedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  returnedOn: { type: String, default: '' },
  status: { type: String, enum: ['issued','returned','overdue'], default: 'issued' }
}, { timestamps: true });
bookIssueSchema.index({ schoolId: 1, userId: 1, issuedAt: -1 });

const transportStopSchema = new mongoose.Schema({
  name: { type: String, required: true, maxlength: 120 },
  pickupTime: { type: String, required: true },
  dropTime: { type: String, required: true }
});
const transportAllocationSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  pickupStopId: { type: mongoose.Schema.Types.ObjectId, required: true },
  dropStopId: { type: mongoose.Schema.Types.ObjectId, required: true },
  monthlyFeeMinor: { type: Number, required: true, min: 0, max: 100000000 },
  allocatedAt: { type: Date, default: Date.now }
}, { _id: false });
const vehicleSchema = new mongoose.Schema({
  schemaVersion: { type: Number, default: 2 },
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  registration: { type: String, required: true },
  capacity: { type: Number, default: 0 },
  driverName: { type: String, default: '' },
  driverPhone: { type: String, default: '' },
  status: { type: String, enum: ['active', 'archived'], default: 'active' },
  routeName: { type: String, default: '' },
  currency: { type: String, default: 'INR' },
  stops: { type: [transportStopSchema], default: [], validate: value => value.length <= 50 },
  allocations: { type: [transportAllocationSchema], default: [], validate: value => value.length <= 200 },
  hasAllocationHistory: { type: Boolean, default: false }
}, { timestamps: true });
vehicleSchema.index({ schoolId: 1, registration: 1 }, {
  unique: true, name: 'validated_school_vehicle_registration',
  partialFilterExpression: { schemaVersion: 2 }
});
vehicleSchema.index({ schoolId: 1, 'allocations.studentId': 1 }, {
  unique: true, name: 'active_student_transport',
  partialFilterExpression: { schemaVersion: 2, status: 'active', 'allocations.studentId': { $exists: true } }
});

const transportRouteSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  name: { type: String, required: true },
  vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle' },
  stops: [{ name: String, time: String, fee: Number }],
  studentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
}, { timestamps: true });

const certificateTemplateSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  name: { type: String, required: true },
  type: { type: String, enum: ['bonafide', 'transfer', 'character', 'course', 'achievement'], required: true },
  title: { type: String, required: true },
  body: { type: String, required: true },
  signatoryName: { type: String, required: true },
  signatoryTitle: { type: String, required: true },
  status: { type: String, enum: ['active', 'archived'], default: 'active' }
}, { timestamps: true });
const certificateSnapshotSchema = new mongoose.Schema({
  schoolName: { type: String, required: true },
  schoolAddress: { type: String, default: '' },
  schoolContact: { type: String, default: '' },
  studentName: { type: String, required: true },
  className: { type: String, default: '' },
  title: { type: String, required: true },
  body: { type: String, required: true },
  signatoryName: { type: String, required: true },
  signatoryTitle: { type: String, required: true }
}, { _id: false });
const certificateSchema = new mongoose.Schema({
  schemaVersion: { type: Number, default: 2 },
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['bonafide','transfer','character','course','achievement'], required: true },
  certificateNumber: { type: String, required: true, unique: true },
  verificationCode: { type: String, required: true, unique: true },
  issueDate: { type: Date, required: true },
  templateId: { type: mongoose.Schema.Types.ObjectId, ref: 'CertificateTemplate' },
  snapshot: { type: certificateSnapshotSchema, required: true },
  status: { type: String, enum: ['issued', 'revoked'], default: 'issued' },
  issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  revokedAt: { type: Date, default: null },
  revocationReason: { type: String, default: '' },
  template: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true });
certificateSchema.index({ schoolId: 1, studentId: 1, issueDate: -1 });

module.exports = {
  Homework: mongoose.model('Homework', homeworkSchema),
  HomeworkSubmission: mongoose.model('HomeworkSubmission', homeworkSubmissionSchema),
  StudyMaterial: mongoose.model('StudyMaterial', materialSchema),
  FeeCategory: mongoose.model('FeeCategory', feeCategorySchema),
  FeeStructure: mongoose.model('FeeStructure', feeStructureSchema),
  StudentFee: mongoose.model('StudentFee', studentFeeSchema),
  Payment: mongoose.model('Payment', paymentSchema),
  LibraryBook: mongoose.model('LibraryBook', libraryBookSchema),
  BookIssue: mongoose.model('BookIssue', bookIssueSchema),
  Vehicle: mongoose.model('Vehicle', vehicleSchema),
  TransportRoute: mongoose.model('TransportRoute', transportRouteSchema),
  Certificate: mongoose.model('Certificate', certificateSchema),
  CertificateTemplate: mongoose.model('CertificateTemplate', certificateTemplateSchema)
};
