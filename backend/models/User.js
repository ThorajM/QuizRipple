const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  isEmailVerified: { type: Boolean, default: false },
  emailVerifiedAt: Date,
  emailVerificationRequired: { type: Boolean, default: false },
  emailVerificationHash: { type: String, select: false, match: /^[a-f0-9]{64}$/ },
  emailVerificationExpiresAt: { type: Date, select: false },
  emailVerificationRequestedAt: { type: Date, select: false },
  isActive: { type: Boolean, default: true },
  staffAccess: {
    type: new mongoose.Schema({
      title: { type: String, required: true },
      permissions: [String],
      revision: { type: Number, required: true }
    }, { _id: false }),
    default: undefined
  },
  // Kept with the grant so an access change and its history are one atomic write.
  staffAccessHistory: { type: [mongoose.Schema.Types.Mixed], select: false, default: undefined },
  authVersion: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  passwordResetHash: { type: String, select: false, match: /^[a-f0-9]{64}$/ },
  passwordResetExpiresAt: { type: Date, select: false },
  passwordResetRequestedAt: { type: Date, select: false },
  role: {
    type: String,
    enum: ['student', 'teacher', 'admin', 'parent', 'superadmin', 'independent'],
    default: 'independent'
  },
  schoolId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'School',
    default: null,
    index: true
  },
  name: { 
    type: String, 
    required: true,
    trim: true,
    maxlength: 50 
  },
  email: { 
    type: String, 
    unique: true, 
    required: true,
    lowercase: true,
    trim: true 
  },
  
  password: { 
    type: String, 
    required: true,
    minlength: 6 
  },
  mobile: { 
    type: String,
    trim: true 
  },
  dob: Date,
  className: {
    type: String,
    trim: true,
    maxlength: 50,
    default: ''
  },
  gender: {
    type: String,
    enum: ['male', 'female', 'other', 'prefer-not-to-say']
  },
  // Additional profile fields
  bio: {
    type: String,
    maxlength: 500,
    default: ''
  },
  location: {
    type: String,
    maxlength: 100,
    default: ''
  },
  website: {
    type: String,
    default: ''
  },
  avatar: {
    type: String,
    default: ''
  },
  // User stats
  totalQuizzes: {
    type: Number,
    default: 0
  },
  averageScore: {
    type: Number,
    default: 0
  },
  bestScore: {
    type: Number,
    default: 0
  },
  streak: {
    type: Number,
    default: 0
  },
  rank: {
    type: String,
    default: 'Beginner'
  },
  // Preferences
  emailNotifications: {
    type: Boolean,
    default: true
  },
  pushNotifications: {
    type: Boolean,
    default: false
  },
  theme: {
    type: String,
    enum: ['light', 'dark', 'auto'],
    default: 'light'
  },
  language: {
    type: String,
    default: 'en'
  }
}, {
  timestamps: true
});

userSchema.index({ passwordResetHash: 1 }, { unique: true, sparse: true });
userSchema.index({ emailVerificationHash: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('User', userSchema);
