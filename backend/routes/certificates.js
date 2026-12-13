const express = require('express');
const crypto = require('crypto');
const auth = require('../middleware/auth');
const requireRoles = require('../middleware/roles');
const User = require('../models/User');
const School = require('../models/School');
const { StudentEnrollment } = require('../models/Academic');
const { Certificate, CertificateTemplate } = require('../models/SchoolModules');
const { AuditLog } = require('../models/Operations');
const { fail, schoolRecord, reportStudentId, schoolToday, schoolError } = require('../services/schoolAccess');

const router = express.Router();
const types = ['bonafide', 'transfer', 'character', 'course', 'achievement'];
const fields = ['name', 'type', 'title', 'body', 'signatoryName', 'signatoryTitle', 'status'];
const placeholders = ['studentName', 'schoolName', 'className', 'issueDate', 'certificateNumber'];
const exactFields = (body, allowed) => {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !allowed.includes(key))) fail(400, 'Unsupported or protected certificate fields');
};
const pageNumber = req => {
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) fail(400, 'Choose a valid positive page number');
  return page;
};
const checkRevision = (value, record) => {
  if (!Number.isSafeInteger(value) || value < 0) fail(400, 'Include the displayed record revision');
  if (value !== record.__v) fail(409, 'Certificate record changed. Refresh before trying again');
};
const audit = (req, action, entity, record, before = null) => AuditLog.create({
  schoolId: req.currentUser.schoolId, actorId: req.user.id, action: `certificate.${action}`, entity,
  entityId: record._id, before, after: record.toObject(), ipAddress: req.ip
});
const publicRecord = record => ({
  ...Object.fromEntries(['_id', '__v', 'studentId', 'type', 'certificateNumber', 'verificationCode', 'issueDate',
    'snapshot', 'status', 'revokedAt', 'revocationReason'].map(key => [key, record[key]]))
});
const templateData = (body, previous) => {
  exactFields(body, previous ? [...fields, 'revision'] : fields);
  const data = { status: 'active', ...(previous?.toObject() || {}), ...body };
  for (const [field, maximum] of [['name', 80], ['title', 160], ['body', 6000], ['signatoryName', 120], ['signatoryTitle', 120]]) {
    if (typeof data[field] !== 'string' || !data[field].trim() || data[field].length > maximum) fail(400, `${field} must be 1-${maximum} characters`);
    data[field] = data[field].trim();
  }
  if (!types.includes(data.type) || !['active', 'archived'].includes(data.status)) fail(400, 'Choose a supported certificate type and template status');
  for (const match of data.body.matchAll(/\{([^{}]*)\}/g)) if (!placeholders.includes(match[1])) fail(400, `Unknown template placeholder: ${match[1]}`);
  if (/[{}]/.test(data.body.replace(/\{(studentName|schoolName|className|issueDate|certificateNumber)\}/g, ''))) fail(400, 'Use only complete supported placeholders; literal braces are not supported');
  return Object.fromEntries(fields.map(field => [field, data[field]]));
};

router.get('/verify/:code', async (req, res) => {
  if (!/^[a-fA-F0-9]{32}$/.test(req.params.code)) fail(400, 'Provide the complete 32-character verification code');
  const record = await Certificate.findOne({ schemaVersion: 2, verificationCode: req.params.code.toUpperCase() }).lean();
  if (!record) fail(404, 'Certificate not found');
  const school = await School.findById(record.schoolId).select('status').lean();
  const status = school?.status === 'active' ? record.status : 'school-unavailable';
  res.json({ success: true, valid: status === 'issued', certificate: {
    certificateNumber: record.certificateNumber, type: record.type, issueDate: record.issueDate,
    studentName: record.snapshot.studentName, schoolName: record.snapshot.schoolName, title: record.snapshot.title, status
  } });
});
router.use(auth, requireRoles('admin', 'student', 'parent'));
router.get('/templates', requireRoles('admin'), async (req, res) => {
  const page = pageNumber(req);
  const filter = { schoolId: req.currentUser.schoolId };
  const [records, total] = await Promise.all([
    CertificateTemplate.find(filter).sort({ name: 1, _id: 1 }).skip((page - 1) * 25).limit(25).lean(),
    CertificateTemplate.countDocuments(filter)
  ]);
  res.json({ success: true, records, total, page, totalPages: Math.max(1, Math.ceil(total / 25)) });
});
router.post('/templates', requireRoles('admin'), async (req, res) => {
  const data = templateData(req.body);
  const record = await CertificateTemplate.create({ ...data, schoolId: req.currentUser.schoolId });
  await audit(req, 'create-template', 'certificate-template', record);
  res.status(201).json({ success: true, record });
});
router.patch('/templates/:id', requireRoles('admin'), async (req, res) => {
  const previous = await schoolRecord(CertificateTemplate, req.params.id, req.currentUser.schoolId);
  const data = templateData(req.body, previous);
  checkRevision(req.body.revision, previous);
  const record = await CertificateTemplate.findOneAndUpdate({
    _id: previous._id, schoolId: req.currentUser.schoolId, __v: req.body.revision
  }, { $set: data, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Template changed. Refresh before saving');
  await audit(req, 'update-template', 'certificate-template', record, previous.toObject());
  res.json({ success: true, record });
});
router.post('/records', requireRoles('admin'), async (req, res) => {
  exactFields(req.body, ['studentEmail', 'templateId', 'templateRevision', 'certificateNumber', 'issueDate']);
  const { studentEmail, templateId, templateRevision, issueDate } = req.body;
  const schoolId = req.currentUser.schoolId;
  if (typeof studentEmail !== 'string' || studentEmail.length > 254) fail(400, 'Provide the student school email');
  if (typeof issueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(issueDate) || !Number.isFinite(Date.parse(issueDate)) ||
      new Date(issueDate).toISOString().slice(0, 10) !== issueDate || issueDate > schoolToday(req.currentSchool)) fail(400, 'Choose a valid issue date that is not in the school-calendar future');
  const localNumber = req.body.certificateNumber === undefined || req.body.certificateNumber === ''
    ? crypto.randomBytes(6).toString('hex').toUpperCase() : req.body.certificateNumber;
  if (typeof localNumber !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9/.-]{0,39}$/.test(localNumber)) fail(400, 'Certificate number must contain 1-40 letters/numbers, slash, dot or hyphen');
  const certificateNumber = `${req.currentSchool.code}-${localNumber.toUpperCase()}`;
  if (await Certificate.exists({ certificateNumber })) fail(409, 'This school certificate number is already issued; use a new number');
  const student = await User.findOne({ schoolId, email: studentEmail.trim().toLowerCase(), role: 'student', isActive: true }).select('name').lean();
  if (!student) fail(404, 'Active student not found in your school');
  if (!student.name?.trim() || student.name.length > 160) fail(409, 'Review the student name before issuing; certificates support names of 1-160 characters');
  const previous = await schoolRecord(CertificateTemplate, templateId, schoolId);
  checkRevision(templateRevision, previous);
  const enrollments = await StudentEnrollment.find({ schoolId, studentId: student._id, status: 'active' }).limit(2)
    .populate({ path: 'classId', select: 'name', match: { schoolId } })
    .populate({ path: 'sectionId', select: 'name', match: { schoolId } }).lean();
  if (enrollments.length > 1 || enrollments.some(item => !item.classId || !item.sectionId)) fail(409, 'Review conflicting or invalid active enrollments before issuing this certificate');
  const enrollment = enrollments[0];
  const className = enrollment ? [enrollment.classId.name, enrollment.sectionId.name].join(' / ') : 'Not currently enrolled';
  if (className.length > 240) fail(409, 'Review class/section names before issuing; the combined label must be at most 240 characters');
  const values = { studentName: student.name, schoolName: req.currentSchool.name, className, issueDate, certificateNumber };
  const renderedBody = previous.body.replace(/\{(studentName|schoolName|className|issueDate|certificateNumber)\}/g, (_, key) => values[key]);
  if (renderedBody.length > 20000) fail(400, 'Rendered certificate text exceeds 20000 characters; shorten the template');
  const template = await CertificateTemplate.findOneAndUpdate({
    _id: previous._id, schoolId, __v: templateRevision, status: 'active'
  }, { $inc: { __v: 1 } }, { returnDocument: 'after' });
  if (!template) fail(409, 'Template changed or was archived. Refresh before issuing');
  const record = await Certificate.create({
    schoolId, studentId: student._id, templateId: template._id, issuedBy: req.currentUser._id,
    certificateNumber, verificationCode: crypto.randomBytes(16).toString('hex').toUpperCase(), issueDate, type: template.type,
    snapshot: { schoolName: req.currentSchool.name, schoolAddress: req.currentSchool.address,
      schoolContact: [req.currentSchool.schoolEmail, req.currentSchool.phone].filter(Boolean).join(' / '),
      studentName: student.name, className, title: template.title,
      body: renderedBody,
      signatoryName: template.signatoryName, signatoryTitle: template.signatoryTitle }
  });
  await audit(req, 'issue', 'certificate', record);
  res.status(201).json({ success: true, record: publicRecord(record.toObject()) });
});
router.get('/records', async (req, res) => {
  const studentId = await reportStudentId(req.currentUser, req.query.studentId);
  const status = req.query.status || 'all';
  if (!['all', 'issued', 'revoked'].includes(status)) fail(400, 'Choose all, issued or revoked');
  const page = pageNumber(req);
  const scope = { schoolId: req.currentUser.schoolId, ...(studentId ? { studentId } : {}) };
  const filter = { ...scope, schemaVersion: 2, ...(status === 'all' ? {} : { status }) };
  const [records, total, legacyCount] = await Promise.all([
    Certificate.find(filter).sort({ issueDate: -1, _id: -1 }).skip((page - 1) * 25).limit(25).lean(),
    Certificate.countDocuments(filter), Certificate.countDocuments({ ...scope, schemaVersion: { $ne: 2 } })
  ]);
  res.json({ success: true, records: records.map(publicRecord), legacyCount, total, page, totalPages: Math.max(1, Math.ceil(total / 25)), schoolToday: schoolToday(req.currentSchool) });
});
router.get('/records/:id', async (req, res) => {
  const scoped = await schoolRecord(Certificate, req.params.id, req.currentUser.schoolId);
  const record = await Certificate.findOne({ _id: scoped._id, schoolId: req.currentUser.schoolId, schemaVersion: 2 }).lean();
  if (!record) fail(404, 'Validated certificate not found');
  if (req.currentUser.role !== 'admin') {
    const studentId = await reportStudentId(req.currentUser, req.query.studentId);
    if (String(studentId) !== String(record.studentId)) fail(404, 'Certificate not found');
  }
  res.json({ success: true, record: publicRecord(record) });
});
router.patch('/records/:id/revoke', requireRoles('admin'), async (req, res) => {
  exactFields(req.body, ['revision', 'reason']);
  const previous = await schoolRecord(Certificate, req.params.id, req.currentUser.schoolId);
  checkRevision(req.body.revision, previous);
  if (typeof req.body.reason !== 'string' || !req.body.reason.trim() || req.body.reason.length > 500) fail(400, 'Provide a revocation reason of 1-500 characters');
  const record = await Certificate.findOneAndUpdate({
    _id: previous._id, schoolId: req.currentUser.schoolId, schemaVersion: 2, status: 'issued', __v: req.body.revision
  }, { $set: { status: 'revoked', revokedAt: new Date(), revocationReason: req.body.reason.trim() }, $inc: { __v: 1 } }, { returnDocument: 'after' });
  if (!record) fail(409, 'Certificate changed or was already revoked');
  await audit(req, 'revoke', 'certificate', record, previous.toObject());
  res.json({ success: true, record: publicRecord(record.toObject()) });
});
router.use(schoolError);
module.exports = router;
