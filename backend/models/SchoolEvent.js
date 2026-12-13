const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true, maxlength: 120 },
  date: { type: String, required: true },
  kind: { type: String, enum: ['Event', 'Holiday', 'Meeting', 'Deadline'], required: true },
  location: { type: String, maxlength: 120 },
  details: { type: String, maxlength: 1000 },
  cancelledAt: { type: Date, default: null }
}, { timestamps: true });
eventSchema.index({ schoolId: 1, cancelledAt: 1, date: 1 });
module.exports = mongoose.model('SchoolEvent', eventSchema);
