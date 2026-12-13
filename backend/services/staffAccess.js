// School leadership extends teaching duties. No preset confers administrator status.
const permissions = {
  academics: ['Academic setup', 'Manage years, classes, subjects, sections and student enrollments.'],
  timetable: ['Timetable', 'Create, edit and remove schedules for all classes.'],
  attendance: ['Attendance', 'Mark attendance, view reports and export registers across classes.'],
  examinations: ['Examinations', 'Manage all papers, including answer keys, marking and publication.'],
  results: ['Assessment results', 'Read student submissions and scores across the school.'],
  notices: ['School notices', 'Read and archive all notices and publish to parents.'],
  library: ['Library', 'Manage inventory, lending, returns and borrowing history.']
};
const presets = {
  Teacher: [],
  Principal: Object.keys(permissions),
  'Academic Supervisor': ['academics', 'timetable', 'attendance', 'results'],
  Dean: ['attendance', 'examinations', 'results', 'notices'],
  'Exam Coordinator': ['examinations', 'results'],
  Librarian: ['library'],
  'Custom role': []
};

const validGrant = grant => grant && typeof grant.title === 'string' &&
  Object.hasOwn(presets, grant.title) && Array.isArray(grant.permissions) &&
  grant.permissions.every(key => typeof key === 'string' && Object.hasOwn(permissions, key)) &&
  new Set(grant.permissions).size === grant.permissions.length &&
  (grant.title === 'Teacher' ? grant.permissions.length === 0 : grant.permissions.length > 0);

const can = (user, key) => user.role === 'admin' ||
  (user.role === 'teacher' && validGrant(user.staffAccess) && user.staffAccess.permissions.includes(key));

// Mount only after school membership and active user checks.
const requireAccess = key => (req, res, next) => can(req.currentUser, key)
  ? next() : res.status(403).json({ success: false, message: 'Your school role does not allow this action' });

module.exports = { permissions, presets, validGrant, can, requireAccess };
