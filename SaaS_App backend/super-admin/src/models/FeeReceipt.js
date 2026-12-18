const mongoose = require('mongoose');

const feeReceiptSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    receiptNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentTransaction',
      required: true,
      unique: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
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
    studentPhone: {
      type: String,
      trim: true,
      default: '',
    },
    courseTitle: {
      type: String,
      trim: true,
      default: '',
    },
    amountPaid: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
    },
    paymentMode: {
      type: String,
      trim: true,
      default: 'online',
    },
    transactionRef: {
      type: String,
      trim: true,
      default: '',
    },
    feeSnapshot: {
      originalFee: { type: Number, default: 0 },
      discountAmount: { type: Number, default: 0 },
      finalPayable: { type: Number, default: 0 },
      totalPaidTillDate: { type: Number, default: 0 },
      balanceAfterPayment: { type: Number, default: 0 },
    },
    issuedAt: {
      type: Date,
      default: Date.now,
    },
    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

feeReceiptSchema.index({ organizationId: 1, studentId: 1, issuedAt: -1 });

module.exports = mongoose.model('FeeReceipt', feeReceiptSchema);
