const mongoose = require('mongoose');

const referralStatusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ['registered', 'enrolled', 'cancelled'],
      required: true,
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    referenceId: {
      type: String,
      trim: true,
      default: '',
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const referralRelationshipSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    referralCodeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ReferralCode',
      required: true,
      index: true,
    },
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    referrerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    referredUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    referredStudentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StudentProfile',
      default: null,
    },
    status: {
      type: String,
      enum: ['registered', 'enrolled', 'cancelled'],
      default: 'registered',
      index: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
    },
    enrollmentCourseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      default: null,
    },
    registeredAt: {
      type: Date,
      default: Date.now,
    },
    enrolledAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    statusHistory: {
      type: [referralStatusHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

referralRelationshipSchema.index({ organizationId: 1, createdAt: -1 });

module.exports = mongoose.model('ReferralRelationship', referralRelationshipSchema);
