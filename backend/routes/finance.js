const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const requireRoles = require('../middleware/roles');
const User = require('../models/User');
const { AcademicYear, SchoolClass, StudentEnrollment } = require('../models/Academic');
const { FinanceCategory, FeePlan, FeeInvoice } = require('../models/Finance');
const { FeeCategory: LegacyCategory, FeeStructure: LegacyPlan, StudentFee: LegacyInvoice } = require('../models/SchoolModules');
const { AuditLog } = require('../models/Operations');
const { fail, schoolRecord, reportStudentId, schoolToday, schoolError } = require('../services/schoolAccess');

const router = express.Router();
router.use(auth, requireRoles('admin', 'student', 'parent'));
const exact = (body, allowed) => {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !allowed.includes(key))) fail(400, 'Unsupported or protected finance fields');
};
const text = (value, label, maximum, optional = false) => {
  if (optional && (value === undefined || value === '')) return '';
  if (typeof value !== 'string' || !value.trim() || value.length > maximum) fail(400, `${label} must contain 1-${maximum} characters`);
  return value.trim();
};
const minor = (value, label, positive = false) => {
  if (!Number.isSafeInteger(value) || value < (positive ? 1 : 0) || value > 100000000) fail(400, `${label} must be ${positive ? '1' : '0'}-100000000 integer minor units`);
  return value;
};
const date = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value) fail(400, 'Provide a real calendar date in YYYY-MM-DD format');
  return value;
};
const revision = (body, previous) => {
  if (!Number.isSafeInteger(body.revision) || body.revision < 0) fail(400, 'Include the displayed non-negative revision');
  if (body.revision !== previous.__v) fail(409, 'Finance record changed. Refresh before trying again');
};
const page = req => {
  const value = req.query.page === undefined ? 1 : Number(req.query.page);
  if (!Number.isSafeInteger(value) || value < 1 || value > 1000000) fail(400, 'Choose a valid positive page number');
  return value;
};
const nameKey = name => name.normalize('NFKC').toUpperCase();
const audit = (req, action, entity, entityId, after, before = null) => AuditLog.create({
  schoolId: req.currentUser.schoolId, actorId: req.user.id, action: `finance.${action}`, entity, entityId, after, before, ipAddress: req.ip
});
const serialize = (source, today) => {
  const record = source.toObject ? source.toObject() : { ...source };
  delete record.bankReferences;
  const balanceMinor = record.state === 'voided' ? 0 : record.totalMinor - record.netPaidMinor;
  const paymentStatus = record.state === 'voided' ? 'voided' : balanceMinor === 0 ? 'paid'
    : record.dueOn < today ? 'overdue' : record.netPaidMinor > 0 ? 'partial' : 'unpaid';
  return { ...record, balanceMinor, paymentStatus };
};
const invoiceFor = async req => {
  const record = await schoolRecord(FeeInvoice, req.params.id, req.currentUser.schoolId);
  if (req.currentUser.role !== 'admin') {
    const studentId = await reportStudentId(req.currentUser, req.query.studentId);
    if (String(studentId) !== String(record.studentId)) fail(404, 'Invoice not found');
  }
  return record;
};
const list = async (Model, req) => {
  const current = page(req), filter = { schoolId: req.currentUser.schoolId };
  const [records, total] = await Promise.all([
    Model.find(filter).sort({ name: 1, _id: 1 }).skip((current - 1) * 25).limit(25).lean(), Model.countDocuments(filter)
  ]);
  return { success: true, records, total, page: current, totalPages: Math.max(1, Math.ceil(total / 25)) };
};
const categoryData = (body, previous) => {
  exact(body, ['name', 'description', 'status', ...(previous ? ['revision'] : [])]);
  const input = { description: '', status: 'active', ...(previous?.toObject() || {}), ...body };
  const name = text(input.name, 'Category name', 80);
  if (!['active', 'archived'].includes(input.status)) fail(400, 'Choose active or archived');
  return { name, nameKey: nameKey(name), description: text(input.description, 'Description', 500, true), status: input.status };
};
router.get('/categories', requireRoles('admin'), async (req, res) => {
  const result = await list(FinanceCategory, req);
  result.legacyCount = await LegacyCategory.countDocuments({ schoolId: req.currentUser.schoolId });
  res.json(result);
});
router.post('/categories', requireRoles('admin'), async (req, res) => {
  const record = await FinanceCategory.create({ ...categoryData(req.body), schoolId: req.currentUser.schoolId });
  await audit(req, 'create-category', 'fee-category', record._id, record.toObject());
  res.status(201).json({ success: true, record });
});
router.patch('/categories/:id', requireRoles('admin'), async (req, res) => {
  const previous = await schoolRecord(FinanceCategory, req.params.id, req.currentUser.schoolId);
  const data = categoryData(req.body, previous);
  revision(req.body, previous);
  const record = await FinanceCategory.findOneAndUpdate({ _id: previous._id, schoolId: req.currentUser.schoolId, __v: req.body.revision },
    { $set: data, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Category changed. Refresh before saving');
  await audit(req, 'update-category', 'fee-category', record._id, record.toObject(), previous.toObject());
  res.json({ success: true, record });
});
const planData = async (req, previous) => {
  exact(req.body, ['name', 'classId', 'currency', 'dueOn', 'items', 'status', ...(previous ? ['revision'] : [])]);
  const input = { status: 'active', ...(previous?.toObject() || {}), ...req.body };
  const name = text(input.name, 'Fee plan name', 80), schoolId = req.currentUser.schoolId;
  if (!Intl.supportedValuesOf('currency').includes(input.currency) || !['active', 'archived'].includes(input.status)) fail(400, 'Choose a supported currency and plan status');
  const grade = await schoolRecord(SchoolClass, input.classId, schoolId);
  const year = await schoolRecord(AcademicYear, grade.academicYearId, schoolId);
  const dueOn = date(input.dueOn);
  if (dueOn < year.startDate.toISOString().slice(0, 10) || dueOn > year.endDate.toISOString().slice(0, 10)) fail(400, 'Fee due date must fall within the class academic year');
  if (previous && String(previous.classId) !== String(grade._id) && await FeeInvoice.exists({ schoolId, planId: previous._id })) fail(409, 'An invoiced plan cannot move classes; archive it and create another plan');
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 25) fail(400, 'Provide 1-25 fee line items');
  const items = [], names = new Set();
  for (const item of input.items) {
    exact(item, ['categoryId', 'name', 'amountMinor']);
    const category = await schoolRecord(FinanceCategory, item.categoryId, schoolId);
    const name = text(item.name, 'Line item name', 80), amountMinor = minor(item.amountMinor, 'Line item amount', true);
    const retained = previous?.items.some(saved => String(saved.categoryId) === String(category._id) && saved.name === name && saved.amountMinor === amountMinor);
    if (category.status !== 'active' && !retained) fail(400, 'New or changed fee items must use active school categories');
    if (names.has(nameKey(name))) fail(400, 'Fee line item names must be distinct within the plan');
    names.add(nameKey(name));
    items.push({ categoryId: category._id, name, amountMinor });
  }
  const totalMinor = minor(items.reduce((sum, item) => sum + item.amountMinor, 0), 'Total plan amount', true);
  return { name, nameKey: nameKey(name), classId: grade._id, academicYearId: year._id, currency: input.currency, dueOn, items, totalMinor, status: input.status };
};
router.get('/plans', requireRoles('admin'), async (req, res) => {
  const result = await list(FeePlan, req);
  result.legacyCount = await LegacyPlan.countDocuments({ schoolId: req.currentUser.schoolId });
  res.json(result);
});
router.post('/plans', requireRoles('admin'), async (req, res) => {
  const record = await FeePlan.create({ ...await planData(req), schoolId: req.currentUser.schoolId });
  await audit(req, 'create-plan', 'fee-plan', record._id, record.toObject());
  res.status(201).json({ success: true, record });
});
router.patch('/plans/:id', requireRoles('admin'), async (req, res) => {
  const previous = await schoolRecord(FeePlan, req.params.id, req.currentUser.schoolId);
  revision(req.body, previous);
  const record = await FeePlan.findOneAndUpdate({ _id: previous._id, schoolId: req.currentUser.schoolId, __v: req.body.revision },
    { $set: await planData(req, previous), $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Fee plan changed. Refresh before saving');
  await audit(req, 'update-plan', 'fee-plan', record._id, record.toObject(), previous.toObject());
  res.json({ success: true, record });
});
router.post('/invoices', requireRoles('admin'), async (req, res) => {
  exact(req.body, ['studentEmail', 'planId', 'planRevision', 'invoiceNumber', 'discountMinor', 'discountType', 'discountReason']);
  const schoolId = req.currentUser.schoolId, school = req.currentSchool;
  const email = text(req.body.studentEmail, 'Student school email', 254).toLowerCase();
  const student = await User.findOne({ schoolId, role: 'student', isActive: true, email }).lean();
  if (!student) fail(404, 'Active student not found in your school');
  const previous = await schoolRecord(FeePlan, req.body.planId, schoolId);
  revision({ revision: req.body.planRevision }, previous);
  if (previous.status !== 'active') fail(409, 'Choose an active fee plan');
  if (await FeeInvoice.exists({ schoolId, studentId: student._id, planId: previous._id, state: 'issued' })) fail(409, 'This student already has an issued invoice for this plan');
  const [grade, year, enrollments] = await Promise.all([
    schoolRecord(SchoolClass, previous.classId, schoolId), schoolRecord(AcademicYear, previous.academicYearId, schoolId),
    StudentEnrollment.find({ schoolId, studentId: student._id, status: 'active' }).limit(2).lean()
  ]);
  if (String(grade.academicYearId) !== String(year._id) || enrollments.length !== 1 ||
      String(enrollments[0].classId) !== String(grade._id) || String(enrollments[0].academicYearId) !== String(year._id)) fail(409, 'Student must have one active canonical enrollment in the fee plan class/year');
  const amountMinor = minor(previous.items.reduce((sum, item) => sum + item.amountMinor, 0), 'Plan amount', true);
  if (amountMinor !== previous.totalMinor) fail(409, 'Fee plan total needs administrator review');
  const discountMinor = minor(req.body.discountMinor === undefined ? 0 : req.body.discountMinor, 'Discount');
  if (discountMinor > amountMinor) fail(400, 'Discount cannot exceed the plan amount');
  const discountType = req.body.discountType === undefined ? 'discount' : req.body.discountType;
  if (!['discount', 'scholarship'].includes(discountType)) fail(400, 'Choose discount or scholarship');
  const discountReason = text(req.body.discountReason, 'Discount/scholarship reason', 500, discountMinor === 0);
  const localNumber = req.body.invoiceNumber === undefined || req.body.invoiceNumber === ''
    ? crypto.randomBytes(8).toString('hex').toUpperCase() : req.body.invoiceNumber;
  if (typeof localNumber !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9/.-]{0,39}$/.test(localNumber)) fail(400, 'Invoice number must contain 1-40 letters/numbers, slash, dot or hyphen');
  const snapshot = {
    schoolName: text(school.name, 'School name', 120), schoolAddress: text(school.address, 'School address', 2000, true),
    schoolContact: text([school.schoolEmail, school.phone].filter(Boolean).join(' / '), 'School contact', 500, true),
    studentName: text(student.name, 'Student name', 160), studentEmail: student.email,
    className: text(grade.name, 'Class name', 240), yearName: text(year.name, 'Academic year name', 120),
    yearStart: year.startDate.toISOString().slice(0, 10), planName: previous.name
  };
  const plan = await FeePlan.findOneAndUpdate({ _id: previous._id, schoolId, __v: req.body.planRevision, status: 'active' }, { $inc: { __v: 1 } }, { returnDocument: 'after' });
  if (!plan) fail(409, 'Fee plan changed. Refresh before issuing');
  const record = await FeeInvoice.create({
    schoolId, studentId: student._id, planId: plan._id, academicYearId: year._id, classId: grade._id,
    invoiceNumber: `${school.code}-${localNumber.toUpperCase()}`, currency: plan.currency, dueOn: plan.dueOn, issuedOn: schoolToday(school),
    items: plan.items.map(item => item.toObject()), amountMinor, discountMinor, discountType, discountReason,
    totalMinor: amountMinor - discountMinor, netPaidMinor: 0, snapshot, issuedBy: req.currentUser._id
  });
  await audit(req, 'issue-invoice', 'fee-invoice', record._id, record.toObject());
  res.status(201).json({ success: true, record: serialize(record, schoolToday(school)) });
});
router.get('/invoices', async (req, res) => {
  const schoolId = req.currentUser.schoolId, studentId = await reportStudentId(req.currentUser, req.query.studentId);
  const scope = { schoolId, ...(studentId ? { studentId } : {}) }, today = schoolToday(req.currentSchool);
  const status = req.query.status || 'all', current = page(req), filter = { ...scope };
  if (!['all', 'unpaid', 'partial', 'paid', 'overdue', 'voided'].includes(status)) fail(400, 'Choose a supported invoice status');
  if (status !== 'all') {
    filter.state = status === 'voided' ? 'voided' : 'issued';
    if (status === 'paid') filter.$expr = { $eq: ['$netPaidMinor', '$totalMinor'] };
    if (['unpaid', 'partial', 'overdue'].includes(status)) filter.$expr = { $lt: ['$netPaidMinor', '$totalMinor'] };
    if (status === 'unpaid') { filter.netPaidMinor = 0; filter.dueOn = { $gte: today }; }
    if (status === 'partial') { filter.netPaidMinor = { $gt: 0 }; filter.dueOn = { $gte: today }; }
    if (status === 'overdue') filter.dueOn = { $lt: today };
  }
  const [records, total, summary, legacyCount] = await Promise.all([
    FeeInvoice.find(filter).select('-payments -bankReferences').sort({ dueOn: -1, _id: -1 }).skip((current - 1) * 25).limit(25).lean(),
    FeeInvoice.countDocuments(filter),
    FeeInvoice.aggregate([{ $match: { ...filter, schoolId: new mongoose.Types.ObjectId(schoolId), ...(studentId ? { studentId: new mongoose.Types.ObjectId(studentId) } : {}) } },
      { $group: { _id: '$currency', count: { $sum: 1 },
        invoicedMinor: { $sum: { $cond: [{ $eq: ['$state', 'issued'] }, '$totalMinor', 0] } },
        netPaidMinor: { $sum: '$netPaidMinor' },
        balanceMinor: { $sum: { $cond: [{ $eq: ['$state', 'issued'] }, { $subtract: ['$totalMinor', '$netPaidMinor'] }, 0] } } } }, { $sort: { _id: 1 } }]),
    LegacyInvoice.countDocuments(scope)
  ]);
  res.json({ success: true, records: records.map(record => serialize(record, today)), total, summary, legacyCount, page: current,
    totalPages: Math.max(1, Math.ceil(total / 25)), schoolToday: today });
});
router.get('/invoices/:id', async (req, res) => res.json({
  success: true, record: serialize(await invoiceFor(req), schoolToday(req.currentSchool)), schoolToday: schoolToday(req.currentSchool)
}));
const transactionData = (req, refund) => {
  exact(req.body, ['revision', 'idempotencyKey', 'amountMinor', 'method', 'bankReference', 'confirmed', ...(refund ? ['refundedOn', 'reason'] : ['receivedOn', 'note'])]);
  if (req.body.confirmed !== true) fail(400, 'Confirm that the school has already completed and verified this offline transaction');
  if (typeof req.body.idempotencyKey !== 'string' || !/^[a-fA-F0-9]{32}$/.test(req.body.idempotencyKey)) fail(400, 'Include a 32-character transaction retry key');
  if (!['cash', 'bank'].includes(req.body.method)) fail(400, 'Only school-recorded cash or bank transactions are supported; no gateway payment is verified here');
  const bankReference = text(req.body.bankReference, 'Bank reference', 120, true).toUpperCase();
  if ((req.body.method === 'bank' && !/^[A-Z0-9][A-Z0-9./_-]{2,119}$/.test(bankReference)) ||
      (req.body.method === 'cash' && bankReference)) fail(400, 'Bank transactions require a unique 3-120 character reference without spaces; cash must not include a bank reference');
  const on = date(req.body[refund ? 'refundedOn' : 'receivedOn']);
  if (on > schoolToday(req.currentSchool)) fail(400, 'Transaction date cannot be in the school-calendar future');
  return { idempotencyKey: req.body.idempotencyKey.toUpperCase(), amountMinor: minor(req.body.amountMinor, 'Transaction amount', true),
    method: req.body.method, bankReference, [refund ? 'refundedOn' : 'receivedOn']: on,
    [refund ? 'reason' : 'note']: text(req.body[refund ? 'reason' : 'note'], refund ? 'Refund reason' : 'Note', 500, !refund) };
};
const sameTransaction = (record, data) => Object.entries(data).every(([key, value]) => record[key] === value);
const ensureKeyUnused = (invoice, key) => {
  if (invoice.payments.some(payment => payment.idempotencyKey === key || payment.refunds.some(refund => refund.idempotencyKey === key))) fail(409, 'Transaction retry key is already used for a different operation');
};
const bankUpdate = (invoice, reference) => {
  if (!reference) return {};
  if (invoice.bankReferences?.includes(reference)) fail(409, 'This bank reference is already recorded');
  return { $addToSet: { bankReferences: reference } };
};
const commit = async (req, previous, update) => {
  revision(req.body, previous);
  if (previous.state !== 'issued') fail(409, 'Voided invoices cannot receive further transactions');
  const record = await FeeInvoice.findOneAndUpdate({ _id: previous._id, schoolId: req.currentUser.schoolId, __v: req.body.revision, state: 'issued' },
    { ...update, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Invoice changed. Refresh the ledger before trying again');
  return record;
};
router.post('/invoices/:id/payments', requireRoles('admin'), async (req, res) => {
  const data = transactionData(req, false), previous = await invoiceFor(req);
  const existing = previous.payments.find(payment => payment.idempotencyKey === data.idempotencyKey);
  if (existing) {
    if (!sameTransaction(existing, data)) fail(409, 'This retry key belongs to a different payment');
    return res.json({ success: true, record: serialize(previous, schoolToday(req.currentSchool)), paymentId: existing._id });
  }
  ensureKeyUnused(previous, data.idempotencyKey);
  revision(req.body, previous);
  if (data.amountMinor > previous.totalMinor - previous.netPaidMinor) fail(400, 'Payment exceeds the invoice outstanding balance');
  if (previous.payments.length >= 100) fail(409, 'This invoice has reached its limit of 100 recorded payments');
  const payment = { ...data, _id: new mongoose.Types.ObjectId(), recordedBy: req.currentUser._id,
    recorderName: text(req.currentUser.name, 'Recorder name', 160), receiptNumber: `${req.currentSchool.code}-RCPT-${crypto.randomBytes(10).toString('hex').toUpperCase()}`,
    recordedAt: new Date(), refundedMinor: 0, refunds: [] };
  const record = await commit(req, previous, { $push: { payments: payment },
    $set: { netPaidMinor: previous.netPaidMinor + data.amountMinor }, ...bankUpdate(previous, data.bankReference) });
  await audit(req, 'record-payment', 'fee-invoice', record._id, payment);
  res.status(201).json({ success: true, record: serialize(record, schoolToday(req.currentSchool)), paymentId: payment._id });
});
router.post('/invoices/:id/payments/:paymentId/refunds', requireRoles('admin'), async (req, res) => {
  const data = transactionData(req, true), previous = await invoiceFor(req);
  if (!mongoose.isObjectIdOrHexString(req.params.paymentId)) fail(400, 'Choose a valid payment');
  const payment = previous.payments.id(req.params.paymentId);
  if (!payment) fail(404, 'Payment not found on this invoice');
  const existing = payment.refunds.find(refund => refund.idempotencyKey === data.idempotencyKey);
  if (existing) {
    if (!sameTransaction(existing, data)) fail(409, 'This retry key belongs to a different refund');
    return res.json({ success: true, record: serialize(previous, schoolToday(req.currentSchool)), refundId: existing._id });
  }
  ensureKeyUnused(previous, data.idempotencyKey);
  revision(req.body, previous);
  if (data.refundedOn < payment.receivedOn) fail(400, 'A refund cannot predate the original receipt');
  if (data.amountMinor > payment.amountMinor - payment.refundedMinor) fail(400, 'Refund exceeds the unrefunded amount of this payment');
  if (payment.refunds.length >= 10) fail(409, 'This payment has reached its limit of 10 refund records');
  const refund = { ...data, _id: new mongoose.Types.ObjectId(), recordedBy: req.currentUser._id, recorderName: text(req.currentUser.name, 'Recorder name', 160), recordedAt: new Date() };
  const payments = previous.payments.map(item => String(item._id) === String(payment._id)
    ? { ...item.toObject(), refundedMinor: item.refundedMinor + data.amountMinor, refunds: [...item.refunds.map(value => value.toObject()), refund] } : item.toObject());
  const record = await commit(req, previous, { $set: { payments, netPaidMinor: previous.netPaidMinor - data.amountMinor }, ...bankUpdate(previous, data.bankReference) });
  await audit(req, 'record-refund', 'fee-invoice', record._id, { paymentId: payment._id, ...refund });
  res.status(201).json({ success: true, record: serialize(record, schoolToday(req.currentSchool)), refundId: refund._id });
});
router.patch('/invoices/:id/void', requireRoles('admin'), async (req, res) => {
  exact(req.body, ['revision', 'reason']);
  const previous = await invoiceFor(req);
  if (previous.netPaidMinor !== 0) fail(409, 'Refund all recorded funds before voiding this invoice');
  const data = { state: 'voided', voidReason: text(req.body.reason, 'Void reason', 500), voidedBy: req.currentUser._id, voidedAt: new Date() };
  const record = await commit(req, previous, { $set: data });
  await audit(req, 'void-invoice', 'fee-invoice', record._id, data);
  res.json({ success: true, record: serialize(record, schoolToday(req.currentSchool)) });
});
router.get('/reports/collections', requireRoles('admin'), async (req, res) => {
  const from = date(req.query.from), to = date(req.query.to);
  if (from > to || to > schoolToday(req.currentSchool) || Date.parse(to) - Date.parse(from) > 365 * 86400000) fail(400, 'Choose up to 366 school-calendar days ending no later than today');
  const [result] = await FeeInvoice.aggregate([
    { $match: { schoolId: new mongoose.Types.ObjectId(req.currentUser.schoolId) } }, { $unwind: '$payments' },
    { $facet: {
      receipts: [{ $match: { 'payments.receivedOn': { $gte: from, $lte: to } } },
        { $group: { _id: '$currency', count: { $sum: 1 }, amountMinor: { $sum: '$payments.amountMinor' } } }, { $sort: { _id: 1 } }],
      refunds: [{ $unwind: '$payments.refunds' }, { $match: { 'payments.refunds.refundedOn': { $gte: from, $lte: to } } },
        { $group: { _id: '$currency', count: { $sum: 1 }, amountMinor: { $sum: '$payments.refunds.amountMinor' } } }, { $sort: { _id: 1 } }]
    } }
  ]);
  res.json({ success: true, from, to, ...result });
});
router.use((error, req, res, next) => {
  if (error.code === 11000) return res.status(409).json({ success: false,
    message: error.keyPattern?.bankReferences ? 'This bank transaction reference is already recorded in your school'
      : 'A matching finance record already exists. Refresh and review the ledger before retrying' });
  next(error);
});
router.use(schoolError);
module.exports = router;
