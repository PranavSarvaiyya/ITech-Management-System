const mongoose = require('mongoose');

const topicStaffAssignmentSchema = new mongoose.Schema(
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
    topicId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Topic',
      required: true,
      index: true,
    },
    staffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StaffProfile',
      required: true,
      index: true,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignedAt: {
      type: Date,
      default: Date.now,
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

topicStaffAssignmentSchema.index({
  organizationId: 1,
  studentId: 1,
  courseId: 1,
  topicId: 1,
  staffId: 1,
  isActive: 1,
});

module.exports = mongoose.model('TopicStaffAssignment', topicStaffAssignmentSchema);
