// Mounted under /api/school after authentication and school membership checks.
const router = require('express').Router();
const SchoolEvent = require('../models/SchoolEvent');
const requireRoles = require('../middleware/roles');
const { fail, schoolToday, schoolRecord } = require('../services/schoolAccess');

const admin = requireRoles('admin');
const publicFields = 'title date kind location details __v';

const validDate = require('../services/calendarDate');

function eventFields(body) {
  const { date, title, kind, location = '', details = '' } = body || {};
  if (!validDate(date)) fail(400, 'Choose a valid calendar date');
  if (![title, location, details].every(value => typeof value === 'string') || !title.trim() ||
    !SchoolEvent.schema.path('kind').enumValues.includes(kind)) fail(400, 'Enter an event title and choose a category');
  return { date, title: title.trim(), kind, location: location.trim(), details: details.trim() };
}

async function upcoming(school) {
  return SchoolEvent.find({ schoolId: school._id, cancelledAt: null, date: { $gte: schoolToday(school) } })
    .select(publicFields).sort({ date: 1, title: 1, _id: 1 }).limit(4).lean();
}

router.get('/', async (req, res) => {
  const { month } = req.query;
  if (typeof month !== 'string' || !validDate(month + '-01')) fail(400, 'Choose a valid month');
  const events = await SchoolEvent.find({
    schoolId: req.currentSchool._id, cancelledAt: null, date: { $gte: month + '-01', $lte: month + '-31' }
  }).select(publicFields).sort({ date: 1, title: 1, _id: 1 }).lean();
  res.json({ events });
});

router.post('/', admin, async (req, res) => {
  const event = await SchoolEvent.create({ ...eventFields(req.body), schoolId: req.currentSchool._id, createdBy: req.currentUser._id });
  res.status(201).json({ id: event._id });
});

async function change(req, res, fields) {
  const event = await schoolRecord(SchoolEvent, req.params.id, req.currentSchool._id);
  if (!Number.isSafeInteger(req.body?.revision)) fail(400, 'Include the event revision');
  const saved = await SchoolEvent.updateOne({
    schoolId: req.currentSchool._id, _id: event._id, cancelledAt: null, __v: req.body.revision
  }, { $set: fields, $inc: { __v: 1 } }, { runValidators: true });
  if (!saved.matchedCount) fail(409, 'This event changed. Refresh the calendar and try again.');
  res.json({ success: true });
}

router.put('/:id', admin, (req, res) => change(req, res, eventFields(req.body)));
router.delete('/:id', admin, (req, res) => change(req, res, { cancelledAt: new Date() }));

module.exports = { router, upcoming };
