const mongoose = require('mongoose');

const schoolSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
  palette: { type: String, enum: ['plum', 'forest', 'navy', 'clay'], default: 'plum' },
  monogram: { type: String, default: '', trim: true, uppercase: true, match: /^[A-Z0-9]{0,4}$/ },
  schoolType: { type: String, default: '' },
  boardAffiliation: { type: String, default: '' },
  registrationNumber: { type: String, default: '' },
  schoolEmail: { type: String, default: '' },
  phone: { type: String, default: '' },
  principalName: { type: String, default: '' },
  address: { type: String, default: '', trim: true },
  city: { type: String, default: '' },
  state: { type: String, default: '' },
  country: { type: String, default: '' },
  postalCode: { type: String, default: '' },
  website: { type: String, default: '' },
  logo: { type: String, default: '' },
  board: { type: String, default: '', trim: true },
  adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  currentAcademicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear', default: null },
  timeZone: {
    type: String, default: 'UTC',
    validate: {
      validator: value => { try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; } },
      message: 'Provide a valid IANA time zone, such as Asia/Kolkata'
    }
  },
  teacherJoinCode: { type: String, required: true, uppercase: true, trim: true, unique: true },
  studentJoinCode: { type: String, required: true, uppercase: true, trim: true, unique: true },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' }
}, { timestamps: true });

module.exports = mongoose.model('School', schoolSchema);
