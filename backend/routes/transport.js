const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const requireRoles = require('../middleware/roles');
const User = require('../models/User');
const { Vehicle, TransportRoute } = require('../models/SchoolModules');
const { AuditLog } = require('../models/Operations');
const { fail, schoolRecord, reportStudentId, schoolError } = require('../services/schoolAccess');

const router = express.Router();
router.use(auth, requireRoles('admin', 'student', 'parent'));
const fields = ['registration', 'capacity', 'driverName', 'driverPhone', 'status', 'routeName', 'currency', 'stops'];
const exactFields = (body, allowed) => {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !allowed.includes(key))) fail(400, 'Unsupported or protected transport fields');
};
const pageNumber = req => {
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) fail(400, 'Choose a valid positive page number');
  return page;
};
const revision = (body, record) => {
  if (!Number.isSafeInteger(body.revision) || body.revision < 0) fail(400, 'Include the displayed vehicle revision');
  if (body.revision !== (record.__v ?? 0)) fail(409, 'Vehicle changed. Refresh transport before trying again');
  return record.__v === undefined ? { $exists: false } : body.revision;
};
const publicVehicle = record => ({
  ...Object.fromEntries(['_id', ...fields].map(key => [key, record[key]])),
  __v: record.__v ?? 0, requiresReview: record.schemaVersion !== 2,
  allocatedSeats: record.schemaVersion === 2 ? record.allocations.length : null,
  availableSeats: record.schemaVersion === 2 ? record.capacity - record.allocations.length : null,
  hasAllocationHistory: record.hasAllocationHistory === true
});
const audit = (req, action, record, before = null) => AuditLog.create({
  schoolId: req.currentUser.schoolId, actorId: req.user.id, entity: 'transport-vehicle',
  entityId: record._id, action: `transport.${action}`, before, after: action === 'delete' ? null : record.toObject(), ipAddress: req.ip
});
const completeRoute = data => data.driverName && data.driverPhone && data.routeName && data.stops.length;
const allocationData = (body, vehicle) => {
  const { pickupStopId, dropStopId, monthlyFeeMinor } = body;
  if (!Number.isSafeInteger(monthlyFeeMinor) || monthlyFeeMinor < 0 || monthlyFeeMinor > 100000000) fail(400, 'Monthly fee must be 0-100000000 integer minor units');
  if (![pickupStopId, dropStopId].every(id => typeof id === 'string' && vehicle.stops.some(stop => String(stop._id) === id))) fail(400, 'Choose pickup and drop stops from this vehicle route');
  if (vehicle.stops.find(stop => String(stop._id) === pickupStopId).pickupTime >= vehicle.stops.find(stop => String(stop._id) === dropStopId).dropTime) fail(400, 'Student drop-off must follow pickup within the same day');
  return { pickupStopId, dropStopId, monthlyFeeMinor };
};
const vehicleData = (body, previous) => {
  exactFields(body, previous ? [...fields, 'revision'] : fields);
  const merged = { driverName: '', driverPhone: '', routeName: '', currency: 'INR', status: 'active', stops: [],
    ...(previous?.toObject() || {}), ...body };
  for (const [field, maximum] of [['registration', 30], ['driverName', 120], ['driverPhone', 40], ['routeName', 120]]) {
    if (typeof merged[field] !== 'string' || merged[field].length > maximum) fail(400, `${field} must be text of at most ${maximum} characters`);
    merged[field] = merged[field].trim();
  }
  if (!/^[a-zA-Z0-9 -]{2,30}$/.test(merged.registration)) fail(400, 'Vehicle registration must contain 2-30 letters, numbers, spaces or hyphens');
  merged.registration = merged.registration.replace(/[ -]/g, '').toUpperCase();
  if (merged.registration.length < 2) fail(400, 'Provide a valid vehicle registration');
  if (merged.driverPhone && (!/^[+\d ()-]{6,40}$/.test(merged.driverPhone) || merged.driverPhone.replace(/\D/g, '').length < 6)) fail(400, 'Provide a valid driver telephone number');
  if (!Number.isSafeInteger(merged.capacity) || merged.capacity < 1 || merged.capacity > 200) fail(400, 'Vehicle capacity must be 1-200');
  if (!['active', 'archived'].includes(merged.status)) fail(400, 'Choose active or archived');
  if (!Intl.supportedValuesOf('currency').includes(merged.currency)) fail(400, 'Choose a supported currency');
  if (!Array.isArray(merged.stops) || merged.stops.length > 50) fail(400, 'A route supports at most 50 stops');
  const stopIds = new Set();
  const names = new Set();
  const existingStopIds = new Set((previous?.stops || []).map(stop => String(stop._id)));
  merged.stops = merged.stops.map(stop => {
    exactFields(stop, ['_id', 'name', 'pickupTime', 'dropTime']);
    if (typeof stop.name !== 'string' || !stop.name.trim() || stop.name.length > 120) fail(400, 'Stop names must be 1-120 characters');
    const name = stop.name.trim();
    if (names.has(name.toLowerCase())) fail(400, 'Stop names must be distinct within a route');
    names.add(name.toLowerCase());
    if (![stop.pickupTime, stop.dropTime].every(time => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)) ||
        stop.pickupTime >= stop.dropTime) fail(400, 'Each stop needs valid same-day pickup and later drop times');
    if (stop._id && (!mongoose.isObjectIdOrHexString(stop._id) || !existingStopIds.has(String(stop._id)))) fail(400, 'A stop ID must belong to this saved route');
    const id = stop._id ? String(stop._id) : String(new mongoose.Types.ObjectId());
    if (stopIds.has(id)) fail(400, 'Stop IDs must be distinct');
    stopIds.add(id);
    return { _id: id, name, pickupTime: stop.pickupTime, dropTime: stop.dropTime };
  });
  const allocations = previous?.allocations || [];
  if (allocations.length) {
    if (merged.capacity < allocations.length || merged.status !== 'active') fail(409, 'Remove student allocations before archiving or reducing capacity below occupancy');
    if (merged.currency !== previous.currency) fail(409, 'Remove allocations before changing the fee currency');
    if (!completeRoute(merged)) fail(409, 'An allocated vehicle needs a driver, telephone and configured route');
    if (allocations.some(item => !stopIds.has(String(item.pickupStopId)) || !stopIds.has(String(item.dropStopId)))) fail(409, 'An allocated pickup/drop stop cannot be removed');
    if (allocations.some(item => merged.stops.find(stop => String(stop._id) === String(item.pickupStopId)).pickupTime >=
      merged.stops.find(stop => String(stop._id) === String(item.dropStopId)).dropTime)) fail(409, 'Stop times would put an allocated student drop-off before pickup');
  }
  return Object.fromEntries(fields.map(key => [key, merged[key]]));
};

router.get('/vehicles', requireRoles('admin'), async (req, res) => {
  const schoolId = req.currentUser.schoolId;
  const page = pageNumber(req);
  const [records, total, legacyRoutes] = await Promise.all([
    Vehicle.find({ schoolId }).sort({ registration: 1, _id: 1 }).skip((page - 1) * 25).limit(25).lean(),
    Vehicle.countDocuments({ schoolId }), TransportRoute.countDocuments({ schoolId })
  ]);
  res.json({ success: true, records: records.map(publicVehicle), legacyRoutes, total, page, totalPages: Math.max(1, Math.ceil(total / 25)) });
});
router.post('/vehicles', requireRoles('admin'), async (req, res) => {
  const data = vehicleData(req.body);
  const record = await Vehicle.create({ ...data, schoolId: req.currentUser.schoolId });
  await audit(req, 'create', record);
  res.status(201).json({ success: true, record: publicVehicle(record.toObject()) });
});
router.get('/vehicles/:id', requireRoles('admin'), async (req, res) => {
  const record = await schoolRecord(Vehicle, req.params.id, req.currentUser.schoolId);
  const raw = await Vehicle.findOne({ _id: record._id, schoolId: req.currentUser.schoolId }).lean();
  if (!raw) fail(409, 'Vehicle was removed. Refresh transport');
  res.json({ success: true, record: publicVehicle(raw) });
});
router.patch('/vehicles/:id', requireRoles('admin'), async (req, res) => {
  const schoolId = req.currentUser.schoolId;
  const previous = await schoolRecord(Vehicle, req.params.id, schoolId);
  exactFields(req.body, [...fields, 'revision']);
  const version = revision(req.body, previous);
  const raw = await Vehicle.findOne({ _id: previous._id, schoolId }).lean();
  if (!raw) fail(409, 'Vehicle was removed. Refresh transport');
  if (raw.schemaVersion !== 2 && await TransportRoute.exists({ schoolId, vehicleId: previous._id })) fail(409, 'Reconcile the linked legacy transport route before reviewing this vehicle');
  const data = vehicleData(req.body, previous);
  const record = await Vehicle.findOneAndUpdate({ _id: previous._id, schoolId, __v: version }, {
    $set: { ...data, schemaVersion: 2, ...(raw.schemaVersion !== 2 ? { allocations: [], hasAllocationHistory: false } : {}) },
    $inc: { __v: 1 }
  }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Vehicle changed. Refresh transport before saving');
  await audit(req, 'update', record, previous.toObject());
  res.json({ success: true, record: publicVehicle(record.toObject()) });
});
router.delete('/vehicles/:id', requireRoles('admin'), async (req, res) => {
  exactFields(req.body, ['revision']);
  const schoolId = req.currentUser.schoolId;
  const previous = await schoolRecord(Vehicle, req.params.id, schoolId);
  const version = revision(req.body, previous);
  if (await TransportRoute.exists({ schoolId, vehicleId: previous._id })) fail(409, 'Vehicle is referenced by an older route; reconcile it before deletion');
  const record = await Vehicle.findOneAndDelete({
    _id: previous._id, schoolId, __v: version, hasAllocationHistory: { $ne: true }, 'allocations.0': { $exists: false }
  });
  if (!record) fail(409, 'Preserve transport history; remove allocations and archive this vehicle instead');
  await audit(req, 'delete', record, previous.toObject());
  res.json({ success: true });
});
router.post('/vehicles/:id/allocations', requireRoles('admin'), async (req, res) => {
  exactFields(req.body, ['revision', 'studentEmail', 'pickupStopId', 'dropStopId', 'monthlyFeeMinor']);
  const schoolId = req.currentUser.schoolId;
  const previous = await schoolRecord(Vehicle, req.params.id, schoolId);
  const version = revision(req.body, previous);
  const { studentEmail } = req.body;
  if (previous.schemaVersion !== 2 || previous.status !== 'active' || !completeRoute(previous)) fail(409, 'Review and activate a complete vehicle/driver/route before allocating students');
  if (typeof studentEmail !== 'string' || studentEmail.length > 254) fail(400, 'Provide the student school email');
  const data = allocationData(req.body, previous);
  const student = await User.findOne({ schoolId, email: studentEmail.trim().toLowerCase(), role: 'student', isActive: true }).select('_id').lean();
  if (!student) fail(404, 'Active student not found in your school');
  const record = await Vehicle.findOneAndUpdate({
    _id: previous._id, schoolId, __v: version, schemaVersion: 2, status: 'active', 'allocations.studentId': { $ne: student._id },
    $expr: { $lt: [{ $size: '$allocations' }, '$capacity'] }
  }, { $push: { allocations: { studentId: student._id, ...data, allocatedAt: new Date() } },
    $set: { hasAllocationHistory: true }, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Vehicle changed, is full or already carries this student. Refresh the roster');
  await audit(req, 'allocate', record, previous.toObject());
  res.status(201).json({ success: true, record: publicVehicle(record.toObject()) });
});
router.patch('/vehicles/:id/allocations/:studentId', requireRoles('admin'), async (req, res) => {
  exactFields(req.body, ['revision', 'pickupStopId', 'dropStopId', 'monthlyFeeMinor']);
  const schoolId = req.currentUser.schoolId;
  const previous = await schoolRecord(Vehicle, req.params.id, schoolId);
  const version = revision(req.body, previous);
  const student = await schoolRecord(User, req.params.studentId, schoolId);
  if (student.role !== 'student' || !student.isActive) fail(409, 'Activate this student or remove their transport allocation');
  const data = allocationData(req.body, previous);
  const record = await Vehicle.findOneAndUpdate({
    _id: previous._id, schoolId, __v: version, schemaVersion: 2, status: 'active', 'allocations.studentId': student._id
  }, { $set: Object.fromEntries(Object.entries(data).map(([key, value]) => [`allocations.$.${key}`, value])), $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Vehicle or allocation changed. Refresh the roster before editing');
  await audit(req, 'edit-allocation', record, previous.toObject());
  res.json({ success: true, record: publicVehicle(record.toObject()) });
});
router.delete('/vehicles/:id/allocations/:studentId', requireRoles('admin'), async (req, res) => {
  exactFields(req.body, ['revision']);
  const schoolId = req.currentUser.schoolId;
  const previous = await schoolRecord(Vehicle, req.params.id, schoolId);
  const version = revision(req.body, previous);
  if (!mongoose.isObjectIdOrHexString(req.params.studentId)) fail(400, 'Choose a valid student ID');
  const record = await Vehicle.findOneAndUpdate({
    _id: previous._id, schoolId, __v: version, schemaVersion: 2, 'allocations.studentId': req.params.studentId
  }, { $pull: { allocations: { studentId: req.params.studentId } }, $inc: { __v: 1 } }, { returnDocument: 'after' });
  if (!record) fail(409, 'Allocation changed or no longer exists. Refresh the roster');
  await audit(req, 'remove-allocation', record, previous.toObject());
  res.json({ success: true, record: publicVehicle(record.toObject()) });
});
router.get('/allocations', async (req, res) => {
  const user = req.currentUser;
  const studentId = await reportStudentId(user, req.query.studentId);
  const match = { schoolId: user.schoolId, schemaVersion: 2, status: 'active' };
  if (req.query.vehicleId) {
    if (user.role !== 'admin') fail(403, 'Only administrators can request vehicle rosters');
    const vehicle = await schoolRecord(Vehicle, req.query.vehicleId, user.schoolId);
    match._id = vehicle._id;
  }
  if (studentId) match['allocations.studentId'] = new mongoose.Types.ObjectId(studentId);
  const pipeline = [{ $match: match }, { $unwind: '$allocations' }];
  if (studentId) pipeline.push({ $match: { 'allocations.studentId': new mongoose.Types.ObjectId(studentId) } });
  const page = pageNumber(req);
  const [result] = await Vehicle.aggregate([...pipeline, { $project: {
    _id: 0, vehicleId: '$_id', revision: '$__v', registration: 1, routeName: 1, driverName: 1, driverPhone: 1, currency: 1, allocation: '$allocations',
    pickup: { $arrayElemAt: [{ $filter: { input: '$stops', as: 'stop', cond: { $eq: ['$$stop._id', '$allocations.pickupStopId'] } } }, 0] },
    drop: { $arrayElemAt: [{ $filter: { input: '$stops', as: 'stop', cond: { $eq: ['$$stop._id', '$allocations.dropStopId'] } } }, 0] }
  } }, { $sort: { registration: 1, 'allocation.studentId': 1 } }, {
    $facet: {
      records: [{ $skip: (page - 1) * 25 }, { $limit: 25 }],
      count: [{ $count: 'total' }]
    }
  }]);
  const records = result.records;
  const students = await User.find({ schoolId: user.schoolId, _id: { $in: records.map(item => item.allocation.studentId) }, role: 'student' }).select('name email').lean();
  const byId = new Map(students.map(item => [String(item._id), item]));
  const total = result.count[0]?.total || 0;
  res.json({ success: true, records: records.map(item => ({ ...item, student: byId.get(String(item.allocation.studentId)) || null })),
    total, page, totalPages: Math.max(1, Math.ceil(total / 25)), timeZone: req.currentSchool.timeZone || 'UTC' });
});
router.use(schoolError);
module.exports = router;
