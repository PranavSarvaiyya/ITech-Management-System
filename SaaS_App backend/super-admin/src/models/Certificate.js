const mongoose = require('mongoose');

const certificateSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StudentProfile',
      required: true,
      index: true,
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
      index: true,
    },
    certificateNumber: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      uppercase: true,
    },
    instituteName: {
      type: String,
      trim: true,
      default: 'I-Tech Management System',
    },
    studentName: {
      type: String,
      trim: true,
      default: '',
    },
    studentEmail: {
      type: String,
      trim: true,
      default: '',
    },
    courseTitle: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['pending_approval', 'approved', 'rejected'],
      default: 'pending_approval',
      index: true,
    },
    feePaid: {
      type: Boolean,
      default: false,
    },
    courseCompleted: {
      type: Boolean,
      default: false,
    },
    completedTopicsCount: {
      type: Number,
      default: 0,
    },
    totalTopicsCount: {
      type: Number,
      default: 0,
    },
    assignedStaffIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'StaffProfile',
      },
    ],
    requestedAt: {
      type: Date,
      default: Date.now,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedByRole: {
      type: String,
      enum: ['staff', 'super_admin', ''],
      default: '',
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    rejectedReason: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

certificateSchema.index({ organizationId: 1, studentId: 1, courseId: 1 }, { unique: true });

module.exports = mongoose.model('Certificate', certificateSchema);
