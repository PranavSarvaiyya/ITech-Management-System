const mongoose = require('mongoose');

const internshipSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    bannerUrl: {
      type: String,
      trim: true,
      default: '',
    },
    buttonLabel: {
      type: String,
      trim: true,
      default: 'Apply Now',
    },
    deadline: {
      type: Date,
      default: null,
    },
    notifyStaffIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'StaffProfile',
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

internshipSchema.index({ organizationId: 1, isActive: 1, createdAt: -1 });

module.exports = mongoose.model('Internship', internshipSchema);
