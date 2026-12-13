const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const School = require('../models/School');
const auth = require('../middleware/auth');
const requireRoles = require('../middleware/roles');
const router = express.Router();

router.get('/schools', auth, requireRoles('superadmin'), async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const search = String(req.query.search || '').trim();
  const filter = search ? { $or: [{ name: new RegExp(search, 'i') }, { code: new RegExp(search, 'i') }] } : {};
  const [schools, total] = await Promise.all([
    School.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    School.countDocuments(filter)
  ]);
  res.json({ success: true, schools, total, page, totalPages: Math.ceil(total / limit) });
});

router.patch('/schools/:id/status', auth, requireRoles('superadmin'), async (req, res) => {
  const status = req.body.status;
  if (!['active', 'inactive'].includes(status)) return res.status(400).json({ success: false, message: 'Invalid status' });
  const school = await School.findByIdAndUpdate(req.params.id, { status }, { returnDocument: 'after' });
  if (!school) return res.status(404).json({ success: false, message: 'School not found' });
  res.json({ success: true, school });
});

router.get('/overview', auth, requireRoles('superadmin'), async (req, res) => {
  const [schools, activeSchools, users] = await Promise.all([
    School.countDocuments(),
    School.countDocuments({ status: 'active' }),
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }])
  ]);
  const counts = users.reduce((result, item) => ({ ...result, [item._id]: item.count }), {});
  res.json({
    success: true,
    overview: {
      schools,
      activeSchools,
      inactiveSchools: schools - activeSchools,
      teachers: counts.teacher || 0,
      students: counts.student || 0,
      parents: counts.parent || 0
    }
  });
});

module.exports = router;
