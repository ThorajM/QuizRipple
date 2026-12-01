const mongoose = require('mongoose');

const money = { type: Number, required: true, min: 0, max: 100000000, validate: Number.isSafeInteger };
const schoolId = { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true };
const categorySchema = new mongoose.Schema({
  schoolId, name: { type: String, required: true, maxlength: 80 },
  nameKey: { type: String, required: true },
  description: { type: String, default: '', maxlength: 500 },
  status: { type: String, enum: ['active', 'archived'], default: 'active' }
}, { timestamps: true });
categorySchema.index({ schoolId: 1, nameKey: 1 }, { unique: true });

const itemSchema = new mongoose.Schema({
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'FinanceCategory', required: true },
  name: { type: String, required: true, maxlength: 80 },
  amountMinor: money
}, { _id: false });
const planSchema = new mongoose.Schema({
  schoolId,
  academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear', required: true },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
  name: { type: String, required: true, maxlength: 80 },
  nameKey: { type: String, required: true },
  currency: { type: String, required: true },
  dueOn: { type: String, required: true },
  items: { type: [itemSchema], required: true, validate: items => items.length >= 1 && items.length <= 25 },
  totalMinor: money,
  status: { type: String, enum: ['active', 'archived'], default: 'active' }
}, { timestamps: true });
planSchema.index({ schoolId: 1, classId: 1, nameKey: 1 }, { unique: true });

const refundSchema = new mongoose.Schema({
  idempotencyKey: { type: String, required: true },
  amountMinor: money,
  refundedOn: { type: String, required: true },
  method: { type: String, enum: ['cash', 'bank'], required: true },
  bankReference: { type: String, default: '' },
  reason: { type: String, required: true, maxlength: 500 },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  recorderName: { type: String, required: true, maxlength: 160 },
  recordedAt: { type: Date, default: Date.now }
});
const paymentSchema = new mongoose.Schema({
  idempotencyKey: { type: String, required: true },
  receiptNumber: { type: String, required: true },
  amountMinor: money,
  receivedOn: { type: String, required: true },
  method: { type: String, enum: ['cash', 'bank'], required: true },
  bankReference: { type: String, default: '' },
  note: { type: String, default: '', maxlength: 500 },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  recorderName: { type: String, required: true, maxlength: 160 },
  recordedAt: { type: Date, default: Date.now },
  refundedMinor: { ...money, default: 0 },
  refunds: { type: [refundSchema], default: [], validate: refunds => refunds.length <= 10 }
});
const invoiceSchema = new mongoose.Schema({
  schoolId,
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  planId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeePlan', required: true },
  academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear', required: true },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
  invoiceNumber: { type: String, required: true },
  currency: { type: String, required: true },
  dueOn: { type: String, required: true },
  issuedOn: { type: String, required: true },
  items: { type: [itemSchema], required: true, validate: items => items.length >= 1 && items.length <= 25 },
  amountMinor: money,
  discountMinor: { ...money, default: 0 },
  discountType: { type: String, enum: ['discount', 'scholarship'], default: 'discount' },
  discountReason: { type: String, default: '', maxlength: 500 },
  totalMinor: money,
  netPaidMinor: { ...money, default: 0 },
  state: { type: String, enum: ['issued', 'voided'], default: 'issued' },
  snapshot: {
    type: new mongoose.Schema({
      schoolName: { type: String, required: true, maxlength: 120 },
      schoolAddress: { type: String, default: '', maxlength: 2000 },
      schoolContact: { type: String, default: '', maxlength: 500 },
      studentName: { type: String, required: true, maxlength: 160 },
      studentEmail: { type: String, required: true, maxlength: 254 },
      className: { type: String, required: true, maxlength: 240 },
      yearName: { type: String, required: true, maxlength: 120 },
      yearStart: { type: String, required: true },
      planName: { type: String, required: true, maxlength: 80 }
    }, { _id: false }), required: true
  },
  payments: { type: [paymentSchema], default: [], validate: payments => payments.length <= 100 },
  bankReferences: { type: [String], default: undefined },
  issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  voidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  voidedAt: { type: Date, default: null },
  voidReason: { type: String, default: '', maxlength: 500 }
}, { timestamps: true });
invoiceSchema.index({ schoolId: 1, invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ schoolId: 1, studentId: 1, planId: 1 }, {
  unique: true, partialFilterExpression: { state: 'issued' }, name: 'one_issued_student_fee_plan'
});
invoiceSchema.index({ schoolId: 1, bankReferences: 1 }, {
  unique: true, partialFilterExpression: { bankReferences: { $exists: true } }, name: 'school_bank_transaction'
});
invoiceSchema.index({ 'payments.receiptNumber': 1 }, {
  unique: true, partialFilterExpression: { 'payments.receiptNumber': { $exists: true } }, name: 'fee_receipt_number'
});
invoiceSchema.index({ schoolId: 1, studentId: 1, dueOn: -1 });

module.exports = {
  FinanceCategory: mongoose.model('FinanceCategory', categorySchema),
  FeePlan: mongoose.model('FeePlan', planSchema),
  FeeInvoice: mongoose.model('FeeInvoice', invoiceSchema)
};
