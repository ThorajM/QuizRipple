const express = require('express');
const bcrypt = require('bcryptjs');
const signToken = require('../services/sessionToken');
const crypto = require('crypto');
const User = require('../models/User');
const School = require('../models/School');
const SchoolQuiz = require('../models/Quiz');
const Assignment = require('../models/Assignment');
const QuizSubmission = require('../models/QuizSubmission');
const QuizAttempt = require('../models/QuizAttempt');
const Announcement = require('../models/Announcement');
const auth = require('../middleware/auth');
const requireRoles = require('../middleware/roles');
const { normalizeQuestions, studentQuiz, scoreAnswers, eligibleAssignment } = require('../services/schoolAssessment');
const { StudentEnrollment, SchoolClass } = require('../models/Academic');
const { classAccess, teacherClassIds, schoolError, fail } = require('../services/schoolAccess');
const { verificationRequired, sendVerification } = require('../services/emailVerification');

const { can, permissions, presets, validGrant } = require('../services/staffAccess');
const router = express.Router();
const staffFilter = req => ({
  schoolId: req.currentUser.schoolId,
  ...(req.currentUser.role === 'teacher' ? { createdBy: req.user.id } : {})
});
const requiredText = value => typeof value === 'string' && value.trim().length > 0;
const studentClassIds = user => StudentEnrollment.find({
  schoolId: user.schoolId, studentId: user._id, status: 'active'
}).distinct('classId');
const studentAssignments = async user => ({
  schoolId: user.schoolId, status: 'active', $or: [
    { targetType: 'all' },
    { targetType: 'class', targetClassId: { $in: await studentClassIds(user) } },
    { targetType: 'class', targetClassId: null, targetClass: user.className }
  ]
});
const managedAssignments = async req => ({
  ...staffFilter(req), ...(req.currentUser.role === 'teacher'
    ? { targetType: 'class', targetClassId: { $in: await teacherClassIds(req.currentUser) } } : {})
});
const eligibleStudent = async (assignment, user) =>
  eligibleAssignment(assignment, user, assignment.targetClassId ? await studentClassIds(user) : []);
const draftData = attempt => ({
  draftAnswers: (attempt.draftAnswers || []).map(answer => ({ questionId: answer.questionId, optionId: answer.optionId })),
  draftRevision: attempt.draftRevision ?? 0,
  draftSavedAt: attempt.draftSavedAt || null
});

const randomCode = (prefix, length = 6) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let value = '';
  crypto.randomBytes(length).forEach(byte => { value += chars[byte % chars.length]; });
  return `${prefix}-${value}`;
};

const publicUser = user => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  ...(user.role === 'teacher' && validGrant(user.staffAccess) ? { staffAccess: user.staffAccess } : {}),
  schoolId: user.schoolId,
  className: user.className,
  isActive: user.isActive !== false,
  isEmailVerified: user.isEmailVerified,
  emailVerifiedAt: user.emailVerifiedAt,
  emailVerificationRequired: user.emailVerificationRequired
});

const sendRequiredVerification = async (user, res) => {
  if (!user.emailVerificationRequired) return true;
  try {
    await sendVerification(user);
    return true;
  } catch (error) {
    if (error.status !== 503) throw error;
    res.status(503).json({
      success: false, accountCreated: true, verificationRequired: true,
      message: `The account was saved, but verification email could not be delivered. ${error.message}`
    });
    return false;
  }
};

router.post('/create', async (req, res) => {
  try {
    const { schoolName, address, board, adminName, email, password, mobile } = req.body;
    if (![schoolName, adminName, email, password].every(requiredText)) {
      return res.status(400).json({ success: false, message: 'School name, admin name, email, and password are required' });
    }
    if (password.length < 6 || Buffer.byteLength(password) > 72 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 254) {
      return res.status(400).json({ success: false, message: 'Use a valid email address and a password of 6 characters to 72 UTF-8 bytes' });
    }
    const normalizedEmail = email.toLowerCase().trim();
    if (await User.findOne({ email: normalizedEmail })) {
      return res.status(409).json({ success: false, message: 'An account already exists with this email' });
    }

    const admin = await User.create({
      name: adminName,
      email: normalizedEmail,
      password: await bcrypt.hash(password, 12),
      mobile,
      role: 'admin',
      isEmailVerified: false,
      emailVerificationRequired: verificationRequired()
    });

    let school;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        school = await School.create({
          name: schoolName,
          code: randomCode('SCH', 8),
          address,
          board,
          adminId: admin._id,
          teacherJoinCode: randomCode('TCH', 6),
          studentJoinCode: randomCode('STD', 6)
        });
        break;
      } catch (error) {
        if (error.code !== 11000) throw error;
      }
    }
    if (!school) throw new Error('Could not generate unique school codes');

    admin.schoolId = school._id;
    await admin.save();

    if (!await sendRequiredVerification(admin, res)) return;
    if (admin.emailVerificationRequired) {
      return res.status(201).json({
        success: true, verificationRequired: true,
        message: 'School registration saved. Verify the administrator email, then sign in to receive your school codes.'
      });
    }
    res.status(201).json({
      success: true,
      token: signToken(admin),
      user: publicUser(admin),
      school
    });
  } catch (error) {
    console.error('Create school error:', error);
    res.status(500).json({ success: false, message: 'Could not create the school' });
  }
});

router.post('/join', async (req, res) => {
  try {
    const { name, email, password, mobile, className, joinCode } = req.body;
    if (![name, email, password, joinCode].every(requiredText)) {
      return res.status(400).json({ success: false, message: 'Name, email, password, and school code are required' });
    }
    if (password.length < 6 || Buffer.byteLength(password) > 72 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 254) {
      return res.status(400).json({ success: false, message: 'Use a valid email address and a password of 6 characters to 72 UTF-8 bytes' });
    }
    const normalizedEmail = email.toLowerCase().trim();
    const normalizedCode = joinCode.toUpperCase().trim();
    if (await User.findOne({ email: normalizedEmail })) {
      return res.status(409).json({ success: false, message: 'An account already exists with this email' });
    }

    const school = await School.findOne({
      status: 'active',
      $or: [
        { code: normalizedCode },
        { teacherJoinCode: normalizedCode },
        { studentJoinCode: normalizedCode }
      ]
    });
    if (!school) return res.status(404).json({ success: false, message: 'Invalid or inactive school code' });

    let role = 'student';
    if (school.teacherJoinCode === normalizedCode) role = 'teacher';
    else if (school.code === normalizedCode) {
      return res.status(400).json({ success: false, message: 'Use the teacher or student join code for school accounts' });
    }
    if (role === 'student' && !requiredText(className)) {
      return res.status(400).json({ success: false, message: 'Class name is required for students' });
    }

    const user = await User.create({
      name,
      email: normalizedEmail,
      password: await bcrypt.hash(password, 12),
      mobile,
      className: role === 'student' ? className : '',
      role,
      schoolId: school._id,
      isActive: false,
      isEmailVerified: false,
      emailVerificationRequired: verificationRequired()
    });

    if (!await sendRequiredVerification(user, res)) return;
    res.status(201).json({
      success: true,
      approvalRequired: true,
      verificationRequired: user.emailVerificationRequired,
      user: publicUser(user),
      school: { id: school._id, name: school.name, code: school.code }
    });
  } catch (error) {
    console.error('Join school error:', error);
    res.status(500).json({ success: false, message: 'Could not join the school' });
  }
});

router.use(auth, requireRoles('admin', 'teacher', 'student', 'parent'));

const calendar = require('./schoolCalendar');
router.use('/calendar', calendar.router);
router.use('/report-card', require('./reportCards'));

router.get('/me', async (req, res) => {
  const user = req.currentUser;
  const school = { ...req.currentSchool };
  if (user.role !== 'admin') {
    delete school.teacherJoinCode;
    delete school.studentJoinCode;
  }
  res.json({ success: true, user: publicUser(user), school });
});

router.patch('/profile', requireRoles('admin'), async (req, res) => {
  const allowed = ['name', 'address', 'board', 'schoolEmail', 'phone', 'principalName', 'website', 'timeZone', 'palette', 'monogram'];
  if (!req.body || Object.keys(req.body).some(key => !allowed.includes(key)) ||
      Object.values(req.body).some(value => typeof value !== 'string') ||
      (req.body.name !== undefined && !requiredText(req.body.name))) {
    return res.status(400).json({ success: false, message: 'Provide valid school profile fields' });
  }
  const school = await School.findOneAndUpdate(
    { _id: req.currentUser.schoolId },
    { $set: req.body },
    { returnDocument: 'after', runValidators: true }
  );
  res.json({ success: true, school });
});

router.get('/overview', auth, async (req, res) => {
  const user = req.currentUser;
  const schoolId = user.schoolId;
  const announcementFilter = { schoolId, archivedAt: null };
  if (!can(user, 'notices')) announcementFilter.audience = { $in: ['all', `${user.role}s`] };
  const assignmentFilter = user.role === 'student' ? await studentAssignments(user) : await managedAssignments(req);
  const [teachers, students, quizzes, assignments, announcements, upcoming] = await Promise.all([
    User.countDocuments({ schoolId, role: 'teacher' }),
    User.countDocuments({ schoolId, role: 'student' }),
    user.role === 'student' || user.role === 'parent' ? 0 : SchoolQuiz.countDocuments(staffFilter(req)),
    user.role === 'parent' ? 0 : Assignment.countDocuments(assignmentFilter),
    Announcement.find(announcementFilter).sort({ createdAt: -1 }).limit(10).lean(),
    calendar.upcoming(req.currentSchool)
  ]);
  res.json({ success: true, role: user.role, schoolId, counts: { teachers, students, quizzes, assignments }, announcements, upcoming });
});

router.get('/people', auth, requireRoles('admin'), async (req, res) => {
  const users = await User.find({ schoolId: req.currentUser.schoolId })
    .select('name email role className isActive emailVerificationRequired emailVerifiedAt staffAccess')
    .sort({ role: 1, name: 1 })
    .lean();
  res.json({ success: true, users, roleCatalog: { permissions, presets } });
});

const teacherFilter = req => {
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) fail(400, 'Select a teacher');
  return { _id: req.params.id, schoolId: req.currentUser.schoolId, role: 'teacher' };
};

router.get('/people/:id/access', requireRoles('admin'), async (req, res) => {
  const teacher = await User.findOne(teacherFilter(req)).select('staffAccess +staffAccessHistory').lean();
  if (!teacher) fail(404, 'Teacher not found in this school');
  res.json({ success: true, staffAccess: teacher.staffAccess, history: teacher.staffAccessHistory || [] });
});

router.put('/people/:id/access', requireRoles('admin'), async (req, res) => {
  const grant = req.body;
  if (!validGrant(grant) || !Number.isSafeInteger(grant.revision) || grant.revision < 0 ||
      Object.keys(grant).some(key => !['title', 'permissions', 'revision'].includes(key))) {
    fail(400, 'Select a valid role and permissions, or choose Teacher to remove extra permissions');
  }
  const record = await User.findOne(teacherFilter(req)).select('staffAccess isActive').lean();
  if (!record) fail(404, 'Teacher not found in this school');
  if (record.isActive === false && grant.title !== 'Teacher') fail(409, 'Activate the teacher before assigning a role');
  const previous = record.staffAccess || { title: 'Teacher', permissions: [], revision: 0 };
  if (previous.revision !== grant.revision) fail(409, 'Access changed. Refresh the page before editing again.');
  const staffAccess = { ...grant, revision: previous.revision + 1 };
  const entry = { at: new Date(), actor: req.currentUser.name, actorId: req.currentUser._id, before: previous, after: staffAccess };
  const saved = await User.updateOne({
    ...teacherFilter(req), isActive: record.isActive,
    'staffAccess.revision': record.staffAccess ? previous.revision : { $exists: false }
  }, {
    $set: { staffAccess },
    $push: { staffAccessHistory: { $each: [entry], $position: 0, $slice: 25 } }
  }, { runValidators: true });
  if (!saved.matchedCount) fail(409, 'Account changed. Refresh the page before editing again.');
  res.json({ success: true, staffAccess, entry });
});

router.post('/people', auth, requireRoles('admin'), async (req, res) => {
  const { name, email, password, role, className } = req.body;
  if (![name, email, password].every(requiredText) || !['teacher', 'student', 'parent'].includes(role)) {
    return res.status(400).json({ success: false, message: 'Name, email, password, and role are required' });
  }
  if (password.length < 6 || Buffer.byteLength(password) > 72 || (role === 'student' && !requiredText(className)) ||
      email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ success: false, message: 'Use a valid email, a password of 6 characters to 72 UTF-8 bytes, and a class for students' });
  }
  const normalizedEmail = email.toLowerCase().trim();
  if (await User.findOne({ email: normalizedEmail })) {
    return res.status(409).json({ success: false, message: 'Email already registered' });
  }
  const user = await User.create({
    name,
    email: normalizedEmail,
    password: await bcrypt.hash(password, 12),
    role,
    className: role === 'student' ? className || '' : '',
    schoolId: req.currentUser.schoolId,
    isEmailVerified: false,
    emailVerificationRequired: verificationRequired()
  });
  if (!await sendRequiredVerification(user, res)) return;
  res.status(201).json({ success: true, user: publicUser(user) });
});

router.patch('/people/:id', requireRoles('admin'), async (req, res) => {
  const allowed = ['name', 'className', 'password', 'isActive'];
  if (!req.body || Object.keys(req.body).some(key => !allowed.includes(key)) ||
      (req.body.name !== undefined && !requiredText(req.body.name)) ||
      (req.body.className !== undefined && !requiredText(req.body.className)) ||
      (req.body.isActive !== undefined && typeof req.body.isActive !== 'boolean') ||
      (req.body.password !== undefined && (typeof req.body.password !== 'string' || req.body.password.length < 6 || Buffer.byteLength(req.body.password) > 72))) {
    return res.status(400).json({ success: false, message: 'Provide a name, valid class, boolean account status, or password of at least 6 characters' });
  }
  const user = await User.findOne({
    _id: req.params.id, schoolId: req.currentUser.schoolId, role: { $in: ['teacher', 'student', 'parent'] }
  });
  if (!user) return res.status(404).json({ success: false, message: 'School member not found' });
  if (req.body.className !== undefined && user.role !== 'student') {
    return res.status(400).json({ success: false, message: 'Only students have a class' });
  }
  for (const key of ['name', 'className', 'isActive']) {
    if (req.body[key] !== undefined) user[key] = req.body[key];
  }
  if (req.body.password !== undefined) {
    user.password = await bcrypt.hash(req.body.password, 12);
    user.$inc('authVersion', 1);
    user.passwordResetHash = undefined;
    user.passwordResetExpiresAt = undefined;
  }
  await user.save();
  res.json({ success: true, user: publicUser(user) });
});

router.post('/announcements', auth, requireRoles('admin', 'teacher'), async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ success: false, message: 'A notice object is required' });
  }
  const { title, message, audience = 'all' } = req.body;
  if (Object.keys(req.body).some(key => !['title', 'message', 'audience'].includes(key)) ||
      ![title, message].every(requiredText) || title.length > 180 || message.length > 3000 ||
      !['all', 'teachers', 'students', 'parents'].includes(audience)) {
    return res.status(400).json({ success: false, message: 'Title, message, and a valid audience are required' });
  }
  if (audience === 'parents' && !can(req.currentUser, 'notices')) {
    return res.status(403).json({ success: false, message: 'Parent-only notices require school notice management access' });
  }
  const item = await Announcement.create({
    schoolId: req.currentUser.schoolId,
    authorId: req.user.id,
    title,
    message,
    audience
  });
  res.status(201).json({ success: true, announcement: item });
});

router.get('/quizzes', requireRoles('admin', 'teacher'), async (req, res) => {
  const quizzes = await SchoolQuiz.find(staffFilter(req)).sort({ createdAt: -1 }).lean();
  res.json({ success: true, quizzes });
});

router.post('/quizzes', auth, requireRoles('admin', 'teacher'), async (req, res) => {
  const { title, description, subject, timeLimit, passingScore, questions, status = 'draft' } = req.body;
  if (!requiredText(title)) {
    return res.status(400).json({ success: false, message: 'Title and at least one question are required' });
  }
  if ((timeLimit !== undefined && (!Number.isInteger(timeLimit) || timeLimit < 60 || timeLimit > 14400)) ||
      (passingScore !== undefined && (typeof passingScore !== 'number' || !Number.isFinite(passingScore) || passingScore < 0 || passingScore > 100)) ||
      !['draft', 'published'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Use a time limit of 60-14400 seconds, a passing score of 0-100, and a valid status' });
  }
  const normalizedQuestions = normalizeQuestions(questions, subject);

  const quiz = await SchoolQuiz.create({
    schoolId: req.currentUser.schoolId,
    createdBy: req.user.id,
    title,
    description,
    subject,
    timeLimit,
    passingScore,
    questions: normalizedQuestions,
    status
  });
  res.status(201).json({ success: true, quiz });
});

router.put('/quizzes/:id/publish', auth, requireRoles('admin', 'teacher'), async (req, res) => {
  const quiz = await SchoolQuiz.findOneAndUpdate(
    { _id: req.params.id, ...staffFilter(req) },
    { status: 'published' },
    { returnDocument: 'after' }
  );
  if (!quiz) return res.status(404).json({ success: false, message: 'Quiz not found' });
  res.json({ success: true, quiz });
});

router.get('/assignments', requireRoles('admin', 'teacher', 'student'), async (req, res) => {
  const user = req.currentUser;
  const filter = user.role === 'student' ? await studentAssignments(user) : await managedAssignments(req);
  const assignments = await Assignment.find(filter)
    .populate('quizId', 'title subject timeLimit passingScore status').sort({ dueAt: 1 }).lean();
  if (user.role === 'student') {
    const [submissions, attempts] = await Promise.all([
      QuizSubmission.find({ schoolId: user.schoolId, studentId: user._id }).lean(),
      QuizAttempt.find({ schoolId: user.schoolId, studentId: user._id }).select('assignmentId expiresAt').lean()
    ]);
    const submittedIds = new Set(submissions.map(item => String(item.assignmentId)));
    const attemptByAssignment = new Map(attempts.map(item => [String(item.assignmentId), item]));
    return res.json({
      success: true,
      assignments: assignments.map(item => ({
        ...item, submitted: submittedIds.has(String(item._id)), started: attemptByAssignment.has(String(item._id)),
        attemptExpiresAt: attemptByAssignment.get(String(item._id))?.expiresAt
      })),
      submissions
    });
  }
  res.json({ success: true, assignments });
});

router.post('/assignments', auth, requireRoles('admin', 'teacher'), async (req, res) => {
  const { quizId, title, targetType = 'all', targetClass = '', targetClassId, dueAt } = req.body;
  if (!requiredText(quizId) || !requiredText(title) ||
      !['all', 'class'].includes(targetType) || (targetType === 'class' && !requiredText(targetClass) && !requiredText(targetClassId)) ||
      !requiredText(dueAt) || !Number.isFinite(Date.parse(dueAt)) || Date.parse(dueAt) <= Date.now()) {
    return res.status(400).json({ success: false, message: 'Select a published quiz, valid class target, title, and future due date' });
  }
  const quiz = await SchoolQuiz.findOne({ _id: quizId, ...staffFilter(req), status: 'published' });
  if (!quiz) return res.status(404).json({ success: false, message: 'Quiz not found' });
  if (req.currentUser.role === 'teacher' && targetType === 'all') {
    return res.status(403).json({ success: false, message: 'Teachers can assign tests only to their assigned classes' });
  }
  let grade;
  if (targetType === 'class') {
    const id = targetClassId || (await SchoolClass.findOne({ schoolId: req.currentUser.schoolId, name: targetClass }))?._id;
    grade = await classAccess(req.currentUser, id);
  }
  const assignment = await Assignment.create({
    schoolId: req.currentUser.schoolId,
    quizId,
    createdBy: req.user.id,
    title,
    targetType,
    targetClass: grade?.name || '',
    targetClassId: grade?._id || null,
    dueAt
  });
  res.status(201).json({ success: true, assignment });
});

router.post('/assignments/:id/start', requireRoles('student'), async (req, res) => {
  const assignment = await Assignment.findOne({ _id: req.params.id, schoolId: req.currentUser.schoolId });
  if (!assignment || !await eligibleStudent(assignment, req.currentUser)) {
    return res.status(404).json({ success: false, message: 'Active assignment not found for your class' });
  }
  const now = new Date();
  if (now >= assignment.dueAt) return res.status(403).json({ success: false, message: 'Assignment deadline has passed' });
  if (await QuizSubmission.exists({ assignmentId: assignment._id, studentId: req.user.id })) {
    return res.status(409).json({ success: false, message: 'This test has already been submitted' });
  }
  const quiz = await SchoolQuiz.findOne({ _id: assignment.quizId, schoolId: req.currentUser.schoolId, status: 'published' }).lean();
  if (!quiz) return res.status(404).json({ success: false, message: 'Published test not found' });
  const filter = { assignmentId: assignment._id, studentId: req.user.id };
  const expiresAt = new Date(Math.min(now.getTime() + quiz.timeLimit * 1000, assignment.dueAt.getTime()));
  let attempt;
  try {
    attempt = await QuizAttempt.findOneAndUpdate(filter, {
      $setOnInsert: { ...filter, schoolId: req.currentUser.schoolId, startedAt: now, expiresAt }
    }, { upsert: true, returnDocument: 'after', runValidators: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    attempt = await QuizAttempt.findOne(filter);
  }
  if (!attempt || now >= attempt.expiresAt) {
    return res.status(403).json({ success: false, message: 'Your test time has expired' });
  }
  res.json({ success: true, quiz: studentQuiz(quiz), startedAt: attempt.startedAt, expiresAt: attempt.expiresAt, serverTime: now, phase: 'in-progress', ...draftData(attempt) });
});

router.get('/assignments/:id/attempt', requireRoles('student'), async (req, res) => {
  const assignment = await Assignment.findOne({ _id: req.params.id, schoolId: req.currentUser.schoolId });
  if (!assignment || !await eligibleStudent(assignment, req.currentUser)) fail(404, 'Active assignment not found for your class');
  const attempt = await QuizAttempt.findOne({ assignmentId: assignment._id, studentId: req.user.id, schoolId: req.currentUser.schoolId });
  if (!attempt) fail(404, 'Start this test before reading saved answers');
  const [quiz, submitted] = await Promise.all([
    SchoolQuiz.findOne({ _id: assignment.quizId, schoolId: req.currentUser.schoolId, status: 'published' }).lean(),
    QuizSubmission.exists({ assignmentId: assignment._id, studentId: req.user.id })
  ]);
  if (!quiz) fail(404, 'Published test not found');
  const now = new Date();
  const expiresAt = new Date(Math.min(attempt.expiresAt.getTime(), assignment.dueAt.getTime()));
  res.json({ success: true, quiz: studentQuiz(quiz), startedAt: attempt.startedAt, expiresAt, serverTime: now,
    phase: submitted ? 'submitted' : now >= expiresAt ? 'expired' : 'in-progress', ...draftData(attempt) });
});

router.patch('/assignments/:id/answers', requireRoles('student'), async (req, res) => {
  if (!req.body || Array.isArray(req.body) || Object.keys(req.body).some(key => !['answers', 'revision'].includes(key)) ||
      !Number.isSafeInteger(req.body.revision) || req.body.revision < 0) fail(400, 'Provide answers and the displayed non-negative draft revision');
  const assignment = await Assignment.findOne({ _id: req.params.id, schoolId: req.currentUser.schoolId });
  if (!assignment || !await eligibleStudent(assignment, req.currentUser)) fail(404, 'Active assignment not found for your class');
  const quiz = await SchoolQuiz.findOne({ _id: assignment.quizId, schoolId: req.currentUser.schoolId, status: 'published' }).lean();
  if (!quiz) fail(404, 'Published test not found');
  const validated = scoreAnswers(quiz, req.body.answers).answers;
  const byQuestion = new Map(validated.map(answer => [answer.questionId, answer.optionId]));
  const answers = quiz.questions.filter(question => byQuestion.has(question.id))
    .map(question => ({ questionId: question.id, optionId: byQuestion.get(question.id) }));
  const filter = { assignmentId: assignment._id, studentId: req.user.id, schoolId: req.currentUser.schoolId };
  if (await QuizSubmission.exists(filter)) fail(409, 'This test has already been submitted; reload saved answers');
  const now = new Date();
  if (now >= assignment.dueAt) fail(403, 'Assignment deadline has passed; saved answers are read-only');
  const attempt = await QuizAttempt.findOneAndUpdate({
    ...filter, expiresAt: { $gt: now },
    ...(req.body.revision === 0 ? { $or: [{ draftRevision: 0 }, { draftRevision: { $exists: false } }] } : { draftRevision: req.body.revision })
  }, { $set: { draftAnswers: answers, draftSavedAt: now }, $inc: { draftRevision: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!attempt) {
    const current = await QuizAttempt.findOne(filter);
    if (!current) fail(403, 'Start this test before saving answers');
    if (now >= current.expiresAt) fail(403, 'Your test time has expired; saved answers are read-only');
    if ((current.draftRevision ?? 0) <= req.body.revision ||
        JSON.stringify(draftData(current).draftAnswers) !== JSON.stringify(answers)) fail(409, 'Saved answers changed in another window. Discard local changes and reload before continuing');
    return res.json({ success: true, ...draftData(current) });
  }
  res.json({ success: true, ...draftData(attempt) });
});

router.post('/assignments/:id/submit', auth, requireRoles('student'), async (req, res) => {
  const assignment = await Assignment.findOne({ _id: req.params.id, schoolId: req.currentUser.schoolId });
  if (!assignment || !await eligibleStudent(assignment, req.currentUser)) {
    return res.status(404).json({ success: false, message: 'Active assignment not found for your class' });
  }
  const existing = await QuizSubmission.findOne({ assignmentId: assignment._id, studentId: req.user.id });
  if (existing) return res.status(409).json({ success: false, message: 'This quiz has already been submitted' });

  const attempt = await QuizAttempt.findOne({ assignmentId: assignment._id, studentId: req.user.id, schoolId: req.currentUser.schoolId });
  if (!attempt) return res.status(403).json({ success: false, message: 'Start the test before submitting' });
  const now = new Date();
  if (now >= assignment.dueAt || now >= attempt.expiresAt) {
    return res.status(403).json({ success: false, message: 'Your test time or assignment deadline has expired' });
  }
  const quiz = await SchoolQuiz.findOne({ _id: assignment.quizId, schoolId: req.currentUser.schoolId, status: 'published' });
  if (!quiz) return res.status(404).json({ success: false, message: 'Quiz not found' });
  const score = scoreAnswers(quiz, req.body.answers);
  const submission = await QuizSubmission.create({
    schoolId: req.currentUser.schoolId,
    assignmentId: assignment._id,
    quizId: quiz._id,
    studentId: req.user.id,
    ...score,
    timeSpent: Math.max(0, Math.floor((now - attempt.startedAt) / 1000))
  });
  res.status(201).json({ success: true, submission });
});

router.get('/submissions', auth, requireRoles('admin', 'teacher'), async (req, res) => {
  const filter = { schoolId: req.currentUser.schoolId };
  if (!can(req.currentUser, 'results')) {
    filter.assignmentId = { $in: await Assignment.find(await managedAssignments(req)).distinct('_id') };
  }
  const submissions = await QuizSubmission.find(filter)
    .populate('studentId', 'name email className')
    .populate('quizId', 'title subject')
    .populate('assignmentId', 'title dueAt')
    .sort({ submittedAt: -1 })
    .lean();
  res.json({ success: true, submissions });
});

router.get('/progress', requireRoles('admin', 'teacher', 'student'), async (req, res) => {
  const user = req.currentUser;
  const filter = { schoolId: user.schoolId };
  if (user.role === 'student') filter.studentId = user._id;
  if (user.role === 'teacher' && !can(user, 'results')) {
    filter.assignmentId = { $in: await Assignment.find(await managedAssignments(req)).distinct('_id') };
  }
  const submissions = await QuizSubmission.find(filter)
    .populate('studentId', 'name email className')
    .populate('quizId', 'title subject')
    .sort({ submittedAt: -1 })
    .lean();
  res.json({ success: true, submissions });
});

router.use(schoolError);

module.exports = router;
