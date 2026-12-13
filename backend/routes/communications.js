const express = require('express');
const Announcement = require('../models/Announcement');
const AnnouncementRead = require('../models/AnnouncementRead');
const auth = require('../middleware/auth');
const requireRoles = require('../middleware/roles');
const { fail, schoolRecord, schoolError } = require('../services/schoolAccess');

const { can } = require('../services/staffAccess');
const router = express.Router();
router.use(auth, requireRoles('admin', 'teacher', 'student', 'parent'));
const visible = user => ({
  schoolId: user.schoolId,
  ...(can(user, 'notices') ? {} : { audience: { $in: ['all', `${user.role}s`] } })
});
const exact = (body, fields) => {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !fields.includes(key))) {
    fail(400, 'Unsupported notice fields');
  }
};

router.get('/', async (req, res) => {
  const user = req.currentUser;
  const view = req.query.view || 'inbox';
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  if (Object.keys(req.query).some(key => !['view', 'page'].includes(key)) ||
      !['inbox', 'history', 'manage'].includes(view) || !Number.isSafeInteger(page) || page < 1 || page > 10000) {
    fail(400, 'Choose a supported notice view and page from 1 to 10000');
  }
  if (view === 'manage' && !['admin', 'teacher'].includes(user.role)) fail(403, 'Only school staff can manage notices');
  const filter = view === 'manage' ? {
    schoolId: user.schoolId, ...(!can(user, 'notices') ? { authorId: user._id } : {})
  } : { ...visible(user), ...(view === 'inbox' ? { archivedAt: null } : {}) };
  const [result] = await Announcement.aggregate([
    { $match: filter },
    { $lookup: {
      from: AnnouncementRead.collection.name, let: { noticeId: '$_id' },
      pipeline: [
        { $match: { schoolId: user.schoolId, userId: user._id, $expr: { $eq: ['$announcementId', '$$noticeId'] } } },
        { $project: { _id: 0, readAt: 1 } }
      ], as: 'receipt'
    } },
    { $set: { readAt: { $ifNull: [{ $arrayElemAt: ['$receipt.readAt', 0] }, null] }, revision: { $ifNull: ['$__v', 0] } } },
    { $project: { receipt: 0 } },
    { $facet: {
      records: [{ $sort: { createdAt: -1, _id: -1 } }, { $skip: (page - 1) * 25 }, { $limit: 25 }],
      totals: [{ $group: { _id: null, total: { $sum: 1 }, unread: { $sum: { $cond: [{ $eq: ['$readAt', null] }, 1, 0] } } } }]
    } }
  ]);
  const { total = 0, unread = 0 } = result.totals[0] || {};
  res.json({ success: true, records: result.records, total, unread, page, totalPages: Math.max(1, Math.ceil(total / 25)) });
});

router.post('/:id/read', async (req, res) => {
  exact(req.body, []);
  const user = req.currentUser;
  const notice = await schoolRecord(Announcement, req.params.id, user.schoolId);
  if (!can(user, 'notices') && !['all', `${user.role}s`].includes(notice.audience) &&
      String(notice.authorId) !== String(user._id)) fail(404, 'Notice not found for this account');
  const filter = { schoolId: user.schoolId, announcementId: notice._id, userId: user._id };
  try {
    await AnnouncementRead.updateOne(filter, { $setOnInsert: { readAt: new Date() } }, { upsert: true, runValidators: true });
  } catch (error) {
    if (error.code !== 11000 || !await AnnouncementRead.exists(filter)) throw error;
  }
  const receipt = await AnnouncementRead.findOne(filter).lean();
  if (!receipt) fail(409, 'Read confirmation is unavailable; refresh and retry');
  res.json({ success: true, readAt: receipt.readAt });
});

router.post('/:id/archive', requireRoles('admin', 'teacher'), async (req, res) => {
  exact(req.body, ['revision']);
  const user = req.currentUser;
  const notice = await schoolRecord(Announcement, req.params.id, user.schoolId);
  if (!can(user, 'notices') && String(notice.authorId) !== String(user._id)) fail(403, 'Only the author or school administrator can archive this notice');
  if (!Number.isSafeInteger(req.body.revision) || req.body.revision < 0) fail(400, 'Provide the saved notice revision');
  if (req.body.revision !== (notice.__v ?? 0) || notice.archivedAt) {
    fail(409, 'Notice changed or is already archived; refresh its history');
  }
  const record = await Announcement.findOneAndUpdate({
    _id: notice._id, schoolId: user.schoolId, archivedAt: null,
    __v: notice.__v === undefined ? { $exists: false } : notice.__v
  }, { $set: { archivedAt: new Date(), archivedBy: user._id }, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!record) fail(409, 'Notice changed; refresh its history');
  res.json({ success: true, record });
});

router.use(schoolError);
module.exports = router;
