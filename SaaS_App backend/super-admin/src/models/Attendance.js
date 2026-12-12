const mongoose = require('mongoose');

const ATTENDANCE_STATUSES = ['checked_in', 'on_break', 'checked_out'];

const breakEntrySchema = new mongoose.Schema(
  {
    startAt: {
      type: Date,
      required: true,
    },
    endAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const locationPointSchema = new mongoose.Schema(
  {
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    distanceMeters: { type: Number, default: null },
    insideCampus: { type: Boolean, default: null },
    ipAddress: { type: String, default: '' },
  },
  { _id: false }
);

const attendanceSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    staffProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StaffProfile',
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    checkInAt: {
      type: Date,
      required: true,
    },
    checkInLocation: {
      type: locationPointSchema,
      default: null,
    },
    checkOutAt: {
      type: Date,
      default: null,
    },
    checkOutLocation: {
      type: locationPointSchema,
      default: null,
    },
    breaks: {
      type: [breakEntrySchema],
      default: [],
    },
    status: {
      type: String,
      enum: ATTENDANCE_STATUSES,
      default: 'checked_in',
    },
  },
  {
    timestamps: true,
  }
);

attendanceSchema.index({ organizationId: 1, userId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('Attendance', attendanceSchema);
module.exports.ATTENDANCE_STATUSES = ATTENDANCE_STATUSES;
