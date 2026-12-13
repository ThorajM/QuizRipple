const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const requireRoles = require('../middleware/roles');
const User = require('../models/User');
const { LibraryBook, BookIssue } = require('../models/SchoolModules');
const { AuditLog } = require('../models/Operations');
const { fail, schoolRecord, reportStudentId, schoolToday, schoolError } = require('../services/schoolAccess');

const { can, requireAccess } = require('../services/staffAccess');
const router = express.Router();
router.use(auth, requireRoles('admin', 'teacher', 'student', 'parent'));
const fields = ['title', 'author', 'isbn', 'publisher', 'category', 'quantity', 'status'];
const exactFields = (body, allowed) => {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !allowed.includes(key))) fail(400, 'Unsupported or protected library fields');
};
const pageNumber = req => {
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) fail(400, 'Choose a valid positive page number');
  return page;
};
const loanState = (loan, today) => {
  const end = loan.returnedOn || today;
  const overdueDays = Math.max(0, Math.round((Date.parse(end) - Date.parse(new Date(loan.dueAt).toISOString().slice(0, 10))) / 86400000));
  return { overdueDays, isOverdue: !loan.returnedAt && overdueDays > 0,
    estimatedFineMinor: loan.returnedAt ? loan.fineMinor : overdueDays * loan.fineRateMinor };
};
const publicBook = book => ({
  ...Object.fromEntries(['_id', '__v', ...fields].map(field => [field, book[field]])),
  __v: book.__v ?? 0,
  requiresReview: book.schemaVersion !== 2,
  availableCopies: book.schemaVersion === 2 ? book.quantity - book.activeLoans.length : null,
  pendingCount: book.pendingEvents?.length || 0
});

const projectOnce = async (Model, filter, update) => {
  try { await Model.updateOne(filter, update, { upsert: true }); }
  catch (error) {
    if (error.code !== 11000) throw error;
    const retried = await Model.updateOne(filter, update);
    if (retried.matchedCount !== 1) throw error;
  }
};

// Inventory and recovery events commit in the same book document. Projections are
// idempotent, so an interrupted request cannot lose a loan or return a copy twice.
const syncBook = async (bookId, schoolId) => {
  const book = await LibraryBook.findOne({ _id: bookId, schoolId }).select('pendingEvents').lean();
  if (!book) fail(404, 'Library title no longer exists in your school');
  for (const event of book?.pendingEvents || []) {
    const loan = event.loan;
    const common = { schemaVersion: 2, schoolId, bookId, userId: loan.userId, issuedAt: loan.issuedAt,
      dueAt: loan.dueAt, issuedBy: loan.issuedBy, fineRateMinor: loan.fineRateMinor, currency: loan.currency };
    const state = event.action === 'issue' ? { ...common, status: 'issued' } : { ...common, status: 'returned',
      returnedAt: event.returnedAt, returnedOn: event.returnedOn, returnedBy: event.actorId, fineMinor: event.fineMinor };
    try {
      await projectOnce(BookIssue, { _id: loan._id, schoolId, bookId },
        event.action === 'issue' ? { $setOnInsert: state } : { $set: state });
      await projectOnce(AuditLog, { _id: event._id, schoolId }, { $setOnInsert: {
        schoolId, actorId: event.actorId, action: `library.${event.action}`, entity: 'book-issue',
        entityId: loan._id, after: state, ipAddress: event.ipAddress
      } });
      await LibraryBook.updateOne({ _id: bookId, schoolId }, { $pull: { pendingEvents: { _id: event._id } } });
    } catch (error) {
      console.error('Library history synchronization failed:', error);
      fail(503, 'Library history needs synchronization. Inventory changes are retained; ask an administrator to recover pending circulation before retrying.');
    }
  }
};
const validateBook = async (req, previous) => {
  exactFields(req.body, previous ? [...fields, 'revision'] : fields);
  if (previous && !Number.isSafeInteger(req.body.revision)) fail(400, 'Include the displayed book revision');
  if (previous && req.body.revision !== (previous.__v ?? 0)) fail(409, 'Book changed. Reload before editing again');
  const merged = { ...(previous?.toObject() || { author: '', isbn: '', publisher: '', category: '', status: 'active' }), ...req.body };
  for (const key of fields.filter(key => !['quantity', 'status'].includes(key))) {
    const maximum = key === 'isbn' ? 32 : 160;
    if (typeof merged[key] !== 'string' || merged[key].length > maximum || (key === 'title' && !merged[key].trim())) fail(400, `${key} must be ${key === 'title' ? '1' : '0'}-${maximum} characters`);
    merged[key] = merged[key].trim();
  }
  if (!Number.isSafeInteger(merged.quantity) || merged.quantity < 1 || merged.quantity > 1000) fail(400, 'Book quantity must be 1-1000');
  if (!['active', 'archived'].includes(merged.status)) fail(400, 'Choose active or archived');
  return Object.fromEntries(fields.map(key => [key, merged[key]]));
};
const metadataAudit = (req, action, book, before = null) => AuditLog.create({
  schoolId: req.currentUser.schoolId, actorId: req.user.id, action, entity: 'library-book', entityId: book._id,
  before, after: action === 'delete' ? null : publicBook(book.toObject()), ipAddress: req.ip
});

router.get('/books', async (req, res) => {
  const page = pageNumber(req);
  const filter = { schoolId: req.currentUser.schoolId, ...(can(req.currentUser, 'library') ? {} : { schemaVersion: 2, status: 'active' }) };
  const [records, total] = await Promise.all([
    LibraryBook.find(filter).sort({ title: 1, _id: 1 }).skip((page - 1) * 25).limit(25).lean(),
    LibraryBook.countDocuments(filter)
  ]);
  res.json({ success: true, records: records.map(publicBook), total, page, totalPages: Math.max(1, Math.ceil(total / 25)),
    schoolToday: schoolToday(req.currentSchool) });
});
router.post('/books', requireAccess('library'), async (req, res) => {
  const data = await validateBook(req);
  const record = await LibraryBook.create({ ...data, schoolId: req.currentUser.schoolId });
  await metadataAudit(req, 'create', record);
  res.status(201).json({ success: true, record: publicBook(record.toObject()) });
});
router.patch('/books/:id', requireAccess('library'), async (req, res) => {
  const schoolId = req.currentUser.schoolId;
  const previous = await schoolRecord(LibraryBook, req.params.id, schoolId);
  const data = await validateBook(req, previous);
  const raw = await LibraryBook.findOne({ _id: previous._id, schoolId }).lean();
  if (!raw) fail(409, 'Book was removed. Reload the catalogue');
  if (raw.schemaVersion !== 2 && await BookIssue.exists({ schoolId, bookId: previous._id, status: { $ne: 'returned' } })) fail(409, 'This older title has unresolved loans. Reconcile its legacy circulation before review');
  const record = await LibraryBook.findOneAndUpdate({
    _id: previous._id, schoolId, __v: previous.__v === undefined ? { $exists: false } : req.body.revision,
    $expr: { $lte: [{ $size: { $ifNull: ['$activeLoans', []] } }, data.status === 'archived' ? 0 : data.quantity] }
  }, { $set: { ...data, schemaVersion: 2, ...(raw.schemaVersion !== 2 ? { activeLoans: [], pendingEvents: [] } : {}) },
    $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Book changed, is still on loan or quantity is below the outstanding loan count');
  await metadataAudit(req, 'update', record, publicBook(raw));
  res.json({ success: true, record: publicBook(record.toObject()) });
});
router.delete('/books/:id', requireAccess('library'), async (req, res) => {
  exactFields(req.body, ['revision']);
  const schoolId = req.currentUser.schoolId;
  const previous = await schoolRecord(LibraryBook, req.params.id, schoolId);
  if (!Number.isSafeInteger(req.body.revision)) fail(400, 'Include the displayed book revision');
  if (req.body.revision !== (previous.__v ?? 0)) fail(409, 'Book changed. Reload before deleting again');
  if (await BookIssue.exists({ schoolId, bookId: previous._id })) fail(409, 'Preserve borrowing history; archive this title instead');
  const record = await LibraryBook.findOneAndDelete({
    _id: previous._id, schoolId, __v: previous.__v === undefined ? { $exists: false } : req.body.revision,
    'activeLoans.0': { $exists: false }, 'pendingEvents.0': { $exists: false }
  });
  if (!record) fail(409, 'Book changed or still has circulation records. Reload before deleting');
  await metadataAudit(req, 'delete', record, publicBook(record.toObject()));
  res.json({ success: true });
});
router.post('/books/:id/issue', requireAccess('library'), async (req, res) => {
  exactFields(req.body, ['borrowerEmail', 'dueDate', 'fineRateMinor', 'currency']);
  const { borrowerEmail, dueDate, fineRateMinor, currency } = req.body;
  const today = schoolToday(req.currentSchool);
  if (typeof borrowerEmail !== 'string' || borrowerEmail.length > 254) fail(400, 'Provide the borrower email');
  if (typeof dueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !Number.isFinite(Date.parse(dueDate)) ||
      new Date(dueDate).toISOString().slice(0, 10) !== dueDate || dueDate < today || Date.parse(dueDate) > Date.parse(today) + 366 * 86400000) fail(400, 'Choose a valid due date from today through the next 366 days');
  if (!Number.isSafeInteger(fineRateMinor) || fineRateMinor < 0 || fineRateMinor > 100000 ||
      !Intl.supportedValuesOf('currency').includes(currency)) fail(400, 'Choose a supported currency and daily fine of 0-100000 minor units');
  const schoolId = req.currentUser.schoolId;
  await schoolRecord(LibraryBook, req.params.id, schoolId);
  const borrower = await User.findOne({ schoolId, email: borrowerEmail.trim().toLowerCase(), isActive: { $ne: false }, role: { $in: ['student', 'teacher'] } }).lean();
  if (!borrower) fail(404, 'Active student or teacher not found in your school');
  await syncBook(req.params.id, schoolId);
  const loan = { _id: new mongoose.Types.ObjectId(), userId: borrower._id, issuedAt: new Date(), dueAt: new Date(dueDate),
    issuedBy: req.currentUser._id, fineRateMinor, currency };
  const record = await LibraryBook.findOneAndUpdate({
    _id: req.params.id, schoolId, schemaVersion: 2, status: 'active', 'activeLoans.userId': { $ne: borrower._id },
    $expr: { $and: [{ $lt: [{ $size: '$activeLoans' }, '$quantity'] }, { $lt: [{ $size: '$pendingEvents' }, 100] }] }
  }, { $push: { activeLoans: loan, pendingEvents: { action: 'issue', loan, actorId: req.currentUser._id, ipAddress: req.ip } },
    $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'No available copy, borrower already holds this title, or the title needs review/reloading');
  await syncBook(record._id, schoolId);
  res.status(201).json({ success: true, loanId: loan._id });
});
router.post('/books/:id/loans/:loanId/return', requireAccess('library'), async (req, res) => {
  exactFields(req.body, []);
  const schoolId = req.currentUser.schoolId;
  const book = await schoolRecord(LibraryBook, req.params.id, schoolId);
  if (!mongoose.isObjectIdOrHexString(req.params.loanId)) fail(400, 'A valid loan ID is required');
  const loan = book.activeLoans.id(req.params.loanId);
  if (!loan) fail(409, 'This loan has already been returned or does not belong to this title');
  await syncBook(book._id, schoolId);
  const returnedAt = new Date();
  const returnedOn = schoolToday(req.currentSchool);
  const fineMinor = loanState(loan, returnedOn).estimatedFineMinor;
  const record = await LibraryBook.findOneAndUpdate({
    _id: book._id, schoolId, 'activeLoans._id': loan._id, $expr: { $lt: [{ $size: '$pendingEvents' }, 100] }
  }, { $pull: { activeLoans: { _id: loan._id } }, $push: { pendingEvents: {
    action: 'return', loan: loan.toObject(), actorId: req.currentUser._id, returnedAt, returnedOn, fineMinor, ipAddress: req.ip
  } }, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'This loan changed or has already been returned. Reload circulation');
  await syncBook(book._id, schoolId);
  res.json({ success: true, fineMinor, currency: loan.currency });
});
router.get('/loans', async (req, res) => {
  const user = req.currentUser;
  const schoolId = user.schoolId;
  let userId;
  if (user.role === 'parent') userId = await reportStudentId(user, req.query.studentId);
  else if (!can(user, 'library')) {
    if (req.query.userId && req.query.userId !== String(user._id)) fail(403, 'You may only view your own borrowing history');
    userId = user._id;
  } else if (req.query.userId) {
    const borrower = await schoolRecord(User, req.query.userId, schoolId);
    if (!['student', 'teacher'].includes(borrower.role)) fail(400, 'Choose a student or teacher borrower');
    userId = borrower._id;
  }
  const filter = { schoolId, schemaVersion: 2, ...(userId ? { userId } : {}) };
  if (await LibraryBook.exists({ schoolId, pendingEvents: { $elemMatch: userId ? { 'loan.userId': userId } : { _id: { $exists: true } } } })) fail(503, 'Borrowing history is pending synchronization. Ask an administrator to recover pending circulation');
  const today = schoolToday(req.currentSchool);
  const status = req.query.status || 'all';
  if (!['all', 'active', 'returned', 'overdue'].includes(status)) fail(400, 'Choose a valid borrowing status');
  if (status === 'returned') filter.status = 'returned';
  if (['active', 'overdue'].includes(status)) filter.status = 'issued';
  if (status === 'overdue') filter.dueAt = { $lt: new Date(today) };
  const page = pageNumber(req);
  const [records, total] = await Promise.all([
    BookIssue.find(filter).select('-fine').populate('bookId', 'title author isbn').populate('userId', 'name email role')
      .sort({ issuedAt: -1, _id: -1 }).skip((page - 1) * 25).limit(25).lean(),
    BookIssue.countDocuments(filter)
  ]);
  res.json({ success: true, records: records.map(record => ({ ...record, ...loanState(record, today) })),
    total, page, totalPages: Math.max(1, Math.ceil(total / 25)), schoolToday: today,
    legacyCount: await BookIssue.countDocuments({ schoolId, schemaVersion: { $ne: 2 }, ...(userId ? { userId } : {}) }) });
});
router.post('/sync', requireAccess('library'), async (req, res) => {
  exactFields(req.body, []);
  const filter = { schoolId: req.currentUser.schoolId, 'pendingEvents.0': { $exists: true } };
  const books = await LibraryBook.find(filter).select('_id').limit(25).lean();
  for (const book of books) await syncBook(book._id, req.currentUser.schoolId);
  res.json({ success: true, remaining: await LibraryBook.countDocuments(filter) });
});
router.use(schoolError);
module.exports = router;
