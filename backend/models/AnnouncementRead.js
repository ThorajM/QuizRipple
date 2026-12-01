const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
  announcementId: { type: mongoose.Schema.Types.ObjectId, ref: 'Announcement', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  readAt: { type: Date, required: true }
});
schema.index({ schoolId: 1, announcementId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('AnnouncementRead', schema);
