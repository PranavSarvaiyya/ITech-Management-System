const mongoose = require('mongoose');

const feeAllocationSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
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
    chapterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chapter',
      default: null,
      index: true,
    },
    thresholdType: {
      type: String,
      enum: ['amount', 'percentage'],
      default: 'percentage',
    },
    unlockThresholdAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    unlockPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    displayOrder: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

feeAllocationSchema.index(
  { organizationId: 1, courseId: 1, topicId: 1, chapterId: 1 },
  { unique: true }
);

module.exports = mongoose.model('FeeAllocation', feeAllocationSchema);
