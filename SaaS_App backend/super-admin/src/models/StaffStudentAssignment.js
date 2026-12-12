const mongoose = require('mongoose');

const staffStudentAssignmentSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    staffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StaffProfile',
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
      default: null,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    unassignedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

staffStudentAssignmentSchema.index({ organizationId: 1, staffId: 1, studentId: 1, isActive: 1 });

module.exports = mongoose.model('StaffStudentAssignment', staffStudentAssignmentSchema);
