const User = require('../models/User');
const School = require('../models/School');

const requireRoles = (...roles) => async (req, res, next) => {
  try {
    const user = req.currentUser || await User.findById(req.user.id)
      .select('name email role staffAccess schoolId className isEmailVerified isActive').lean();
    if (!user) return res.status(401).json({ success: false, message: 'User not found' });
    if (user.isActive === false) return res.status(403).json({ success: false, message: 'Account is deactivated. Contact your school administrator.' });
    if (!roles.includes(user.role)) {
      return res.status(403).json({ success: false, message: 'You do not have permission for this action' });
    }
    if (user.role !== 'superadmin') {
      if (!user.schoolId) {
        return res.status(403).json({ success: false, message: 'School membership required' });
      }
      const school = req.currentSchool || await School.findById(user.schoolId).lean();
      if (!school || school.status !== 'active') {
        return res.status(403).json({ success: false, message: 'School is inactive or unavailable' });
      }
      req.currentSchool = school;
    }
    req.currentUser = user;
    next();
  } catch (error) {
    console.error('Authorization check failed:', error);
    next(error);
  }
};

module.exports = requireRoles;
