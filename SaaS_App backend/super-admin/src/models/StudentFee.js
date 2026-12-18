const mongoose = require('mongoose');

const feeRevisionSchema = new mongoose.Schema(
  {
    oldOriginalFee: { type: Number, required: true },
    newOriginalFee: { type: Number, required: true },
    oldDiscount: { type: Number, default: 0 },
    newDiscount: { type: Number, default: 0 },
    oldFinalPayable: { type: Number, required: true },
    newFinalPayable: { type: Number, required: true },
    reason: { type: String, required: true, trim: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    effectiveDate: { type: Date, default: Date.now },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const studentFeeSchema = new mongoose.Schema(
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
    originalFee: {
      type: Number,
      required: true,
      min: 0,
    },
    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    finalPayable: {
      type: Number,
      required: true,
      min: 0,
    },
    amountPaid: {
      type: Number,
      default: 0,
      min: 0,
    },
    balance: {
      type: Number,
      default: 0,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
    },
    status: {
      type: String,
      enum: ['unpaid', 'partial', 'paid', 'waived'],
      default: 'unpaid',
      index: true,
    },
    revisionHistory: {
      type: [feeRevisionSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

studentFeeSchema.index({ organizationId: 1, studentId: 1, courseId: 1 }, { unique: true });

module.exports = mongoose.model('StudentFee', studentFeeSchema);
