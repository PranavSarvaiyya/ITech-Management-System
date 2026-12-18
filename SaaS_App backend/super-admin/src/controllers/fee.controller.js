const crypto = require('crypto');
const Course = require('../models/Course');
const Topic = require('../models/Topic');
const Chapter = require('../models/Chapter');
const StudentProfile = require('../models/StudentProfile');
const FeeAllocation = require('../models/FeeAllocation');
const Order = require('../models/Order');
const PaymentTransaction = require('../models/PaymentTransaction');
const StudentFee = require('../models/StudentFee');
const FeeRevisionRequest = require('../models/FeeRevisionRequest');
const FeeReceipt = require('../models/FeeReceipt');
const { computeCourseAccess, recalculateStudentFee } = require('../utils/unlockEngine');
const { ensureReceiptForTransaction, buildReceiptPdfBuffer } = require('../utils/receiptHelper');
const { logActivity } = require('../utils/activityLogger');

/**
 * GET /api/fees/allocations?courseId=...
 * List topic and chapter unlock thresholds configured for a course.
 */
async function listFeeAllocations(req, res, next) {
  try {
    const filter = { organizationId: req.user.organizationId };
    if (req.query.courseId) filter.courseId = req.query.courseId;

    const allocations = await FeeAllocation.find(filter)
      .populate('topicId', 'name displayOrder')
      .populate('chapterId', 'name displayOrder')
      .sort({ displayOrder: 1, createdAt: 1 })
      .lean();

    return res.status(200).json({ success: true, data: { allocations } });
  } catch (error) {
    return next(error);
  }
}

/**
 * PUT /api/fees/allocations
 * Create or update a topic-level or chapter-level unlock threshold for a course.
 */
async function upsertFeeAllocation(req, res, next) {
  try {
    const organizationId = req.user.organizationId;
    const {
      courseId,
      topicId,
      chapterId = null,
      thresholdType = 'percentage',
      unlockThresholdAmount = 0,
      unlockPercentage = 0,
      displayOrder = 0,
      isActive = true,
    } = req.body;

    if (!courseId || !topicId) {
      return res.status(400).json({ success: false, message: 'courseId and topicId are required' });
    }

    const [course, topic] = await Promise.all([
      Course.findOne({ _id: courseId, organizationId }).lean(),
      Topic.findOne({ _id: topicId, courseId, organizationId }).lean(),
    ]);

    if (!course || !topic) {
      return res.status(404).json({ success: false, message: 'Course or Topic not found' });
    }

    if (chapterId) {
      const ch = await Chapter.findOne({ _id: chapterId, topicId, organizationId }).lean();
      if (!ch) {
        return res.status(404).json({ success: false, message: 'Chapter not found for this topic' });
      }
    }

    const allocation = await FeeAllocation.findOneAndUpdate(
      { organizationId, courseId, topicId, chapterId: chapterId || null },
      {
        $set: {
          thresholdType: thresholdType === 'amount' ? 'amount' : 'percentage',
          unlockThresholdAmount: Math.max(0, Number(unlockThresholdAmount || 0)),
          unlockPercentage: Math.min(100, Math.max(0, Number(unlockPercentage || 0))),
          displayOrder: Number(displayOrder || 0),
          isActive: Boolean(isActive),
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'FeeAllocation',
      entityId: allocation._id,
      description: `Configured unlock threshold for topic "${topic.name}" (${course.title})`,
      afterData: {
        thresholdType: allocation.thresholdType,
        unlockThresholdAmount: allocation.unlockThresholdAmount,
        unlockPercentage: allocation.unlockPercentage,
        chapterId: allocation.chapterId,
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Unlock threshold saved',
      data: { allocation },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/fees/allocations/:id
 */
async function deleteFeeAllocation(req, res, next) {
  try {
    const deleted = await FeeAllocation.findOneAndDelete({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Fee allocation rule not found' });
    }
    return res.status(200).json({ success: true, message: 'Unlock threshold removed' });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/fees/student-access?studentId=...&courseId=...
 * Return verified fee summary and topic/chapter unlock states for a student.
 */
async function getStudentCourseAccess(req, res, next) {
  try {
    const { studentId, courseId } = req.query;
    if (!studentId || !courseId) {
      return res.status(400).json({
        success: false,
        message: 'studentId and courseId query parameters are required',
      });
    }

    const access = await computeCourseAccess(req.user.organizationId, studentId, courseId);

    return res.status(200).json({
      success: true,
      data: {
        feeSummary: access.feeSummary,
        topicsAccess: access.topicsAccess,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/fees/payments
 * Record and verify a manual/offline or online fee payment for a student and recalculate unlock access.
 */
async function recordVerifiedPayment(req, res, next) {
  try {
    const organizationId = req.user.organizationId;
    const {
      studentId,
      courseId,
      amount,
      paymentMode = 'cash',
      transactionRef = '',
      note = '',
    } = req.body;

    const numericAmount = Number(amount);
    if (!studentId || !courseId || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'studentId, courseId, and positive amount are required',
      });
    }

    const allowedModes = ['online', 'cash', 'upi', 'card', 'bank_transfer', 'other'];
    if (!allowedModes.includes(paymentMode)) {
      return res.status(400).json({
        success: false,
        message: `Invalid paymentMode. Allowed: ${allowedModes.join(', ')}`,
      });
    }

    const [student, course] = await Promise.all([
      StudentProfile.findOne({ _id: studentId, organizationId }).populate('userId', 'name').lean(),
      Course.findOne({ _id: courseId, organizationId }).lean(),
    ]);

    if (!student || !course) {
      return res.status(404).json({ success: false, message: 'Student or course not found' });
    }

    const now = new Date();
    const orderNumber = `ORD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const order = await Order.create({
      organizationId,
      studentId,
      courseId,
      orderNumber,
      amount: numericAmount,
      currency: course.currency || 'INR',
      status: 'paid',
    });

    const txn = await PaymentTransaction.create({
      organizationId,
      orderId: order._id,
      studentId,
      courseId,
      gateway: paymentMode === 'online' ? 'gateway' : 'manual',
      gatewayOrderId: orderNumber,
      gatewayPaymentId: transactionRef.trim() || `MAN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      amount: numericAmount,
      currency: course.currency || 'INR',
      paymentMethod: paymentMode,
      paymentMode,
      verifiedBy: req.user.userId,
      paidAt: now,
      status: 'success',
      statusHistory: [
        {
          status: 'success',
          note: note.trim() || `Verified ${paymentMode} payment recorded by Super Admin`,
          changedAt: now,
        },
      ],
    });

    // Ensure student is enrolled in the course
    await StudentProfile.updateOne(
      { _id: studentId },
      { $addToSet: { courseIds: courseId } }
    );

    const feeSummary = await recalculateStudentFee(organizationId, studentId, courseId);
    const receipt = await ensureReceiptForTransaction(txn, feeSummary, req.user.userId);

    await logActivity({
      req,
      actionType: 'CREATE',
      module: 'PaymentTransaction',
      entityId: txn._id,
      description: `Recorded verified ${paymentMode} payment of ${txn.currency} ${numericAmount} for ${student.userId?.name || 'student'} (${course.title})`,
      afterData: { amount: numericAmount, paymentMode, balance: feeSummary.balance, receiptNumber: receipt?.receiptNumber },
    });

    return res.status(201).json({
      success: true,
      message: 'Verified payment recorded and access recalculated',
      data: { order, transaction: txn, feeSummary, receipt },
    });
  } catch (error) {
    return next(error);
  }
}

const listStudentFees = async (req, res) => {
  try {
    const organizationId = req.user.organizationId;
    const { studentId, courseId, status } = req.query;
    const filter = { organizationId };
    if (studentId) filter.studentId = studentId;
    if (courseId) filter.courseId = courseId;
    if (status) filter.status = status;

    const fees = await StudentFee.find(filter)
      .populate({
        path: 'studentId',
        select: 'phone userId',
        populate: { path: 'userId', select: 'name email' },
      })
      .populate('courseId', 'title price category')
      .populate('revisionHistory.updatedBy', 'name email')
      .sort({ updatedAt: -1 })
      .lean();

    return res.status(200).json({ success: true, data: fees });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

const reviseStudentFee = async (req, res) => {
  try {
    const organizationId = req.user.organizationId;
    const { studentId, courseId, originalFee, discountAmount, reason, effectiveDate } = req.body;

    if (!studentId || !courseId) {
      return res.status(400).json({ success: false, message: 'studentId and courseId are required' });
    }
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ success: false, message: 'A reason is required for any fee revision' });
    }

    const [student, course] = await Promise.all([
      StudentProfile.findOne({
        organizationId,
        $or: [{ _id: studentId }, { userId: studentId }],
      })
        .select('_id')
        .lean(),
      Course.findOne({ _id: courseId, organizationId }).select('_id').lean(),
    ]);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    if (!course) return res.status(404).json({ success: false, message: 'Course not found' });

    const resolvedStudentId = student._id;
    const syncedFee = await recalculateStudentFee(organizationId, resolvedStudentId, courseId);
    const fee = syncedFee ? await StudentFee.findById(syncedFee._id) : null;
    if (!fee) {
      return res.status(404).json({ success: false, message: 'Unable to initialize student fee record' });
    }

    const oldOriginalFee = Number(fee.originalFee || 0);
    const oldDiscount = Number(fee.discountAmount || 0);
    const oldFinalPayable = Number(fee.finalPayable || 0);

    const newOriginalFee = originalFee !== undefined && originalFee !== null ? Number(originalFee) : oldOriginalFee;
    const newDiscount = discountAmount !== undefined && discountAmount !== null ? Number(discountAmount) : oldDiscount;

    if (!Number.isFinite(newOriginalFee) || newOriginalFee < 0 || !Number.isFinite(newDiscount) || newDiscount < 0) {
      return res.status(400).json({ success: false, message: 'originalFee and discountAmount must be non-negative numbers' });
    }

    const newFinalPayable = Math.max(0, newOriginalFee - newDiscount);
    const trimmedReason = String(reason).trim();

    fee.revisionHistory.push({
      oldOriginalFee,
      newOriginalFee,
      oldDiscount,
      newDiscount,
      oldFinalPayable,
      newFinalPayable,
      reason: trimmedReason,
      updatedBy: req.user.userId,
      effectiveDate: effectiveDate ? new Date(effectiveDate) : new Date(),
      changedAt: new Date(),
    });

    fee.originalFee = newOriginalFee;
    fee.discountAmount = newDiscount;
    fee.finalPayable = newFinalPayable;
    await fee.save();

    const updatedFee = await recalculateStudentFee(organizationId, resolvedStudentId, courseId);

    await logActivity({
      organizationId,
      actorId: req.user.userId,
      actorRole: 'super_admin',
      action: 'fee_revised',
      entityType: 'student_fee',
      entityId: fee._id,
      metadata: {
        studentId: resolvedStudentId,
        courseId,
        oldFinalPayable,
        newFinalPayable,
        discountAmount: newDiscount,
        reason: trimmedReason,
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Student fee updated successfully',
      data: updatedFee,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

const listFeeRequests = async (req, res) => {
  try {
    const organizationId = req.user.organizationId;
    const filter = { organizationId };
    if (req.query.status) filter.status = req.query.status;

    const requests = await FeeRevisionRequest.find(filter)
      .populate({
        path: 'studentId',
        select: 'phone userId',
        populate: { path: 'userId', select: 'name email' },
      })
      .populate('courseId', 'title price')
      .populate('reviewedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ success: true, data: requests });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

const decideFeeRequest = async (req, res) => {
  try {
    const organizationId = req.user.organizationId;
    const { decision, approvedDiscountAmount, adminNote, reason } = req.body;

    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ success: false, message: 'decision must be approved or rejected' });
    }

    const request = await FeeRevisionRequest.findOne({ _id: req.params.id, organizationId });
    if (!request) {
      return res.status(404).json({ success: false, message: 'Fee revision request not found' });
    }
    if (request.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Fee revision request has already been processed' });
    }

    request.status = decision;
    request.adminNote = adminNote ? String(adminNote).trim() : undefined;
    request.reviewedBy = req.user.userId;
    request.reviewedAt = new Date();

    if (decision === 'approved') {
      const discountToApply =
        approvedDiscountAmount !== undefined && approvedDiscountAmount !== null
          ? Number(approvedDiscountAmount)
          : Number(request.requestedDiscountAmount || 0);

      if (!Number.isFinite(discountToApply) || discountToApply < 0) {
        return res.status(400).json({ success: false, message: 'approvedDiscountAmount must be a non-negative number' });
      }

      const syncedFee = await recalculateStudentFee(organizationId, request.studentId, request.courseId);
      const fee = syncedFee ? await StudentFee.findById(syncedFee._id) : null;
      if (fee) {
        const oldOriginalFee = Number(fee.originalFee || 0);
        const oldDiscount = Number(fee.discountAmount || 0);
        const oldFinalPayable = Number(fee.finalPayable || 0);
        const newFinalPayable = Math.max(0, oldOriginalFee - discountToApply);
        const revisionReason = reason && String(reason).trim()
          ? String(reason).trim()
          : `Approved student request: ${request.reason}`;

        fee.revisionHistory.push({
          oldOriginalFee,
          newOriginalFee: oldOriginalFee,
          oldDiscount,
          newDiscount: discountToApply,
          oldFinalPayable,
          newFinalPayable,
          reason: revisionReason,
          updatedBy: req.user.userId,
          effectiveDate: new Date(),
          changedAt: new Date(),
        });
        fee.discountAmount = discountToApply;
        fee.finalPayable = newFinalPayable;
        await fee.save();
        await recalculateStudentFee(organizationId, request.studentId, request.courseId);
      }
    }

    await request.save();

    await logActivity({
      organizationId,
      actorId: req.user.userId,
      actorRole: 'super_admin',
      action: `fee_request_${decision}`,
      entityType: 'fee_revision_request',
      entityId: request._id,
      metadata: {
        studentId: request.studentId,
        courseId: request.courseId,
        decision,
        approvedDiscountAmount,
      },
    });

    return res.status(200).json({
      success: true,
      message: `Fee revision request ${decision}`,
      data: request,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

const findOrEnsureAdminReceipt = async (organizationId, id, issuedBy) => {
  let receipt = await FeeReceipt.findOne({
    organizationId,
    $or: [{ _id: id }, { transactionId: id }],
  }).lean();
  if (receipt) return receipt;

  const txn = await PaymentTransaction.findOne({
    _id: id,
    organizationId,
    status: 'success',
  }).lean();
  if (!txn) return null;

  return ensureReceiptForTransaction(txn, null, issuedBy);
};

const listReceipts = async (req, res) => {
  try {
    const organizationId = req.user.organizationId;
    const filter = { organizationId };
    if (req.query.studentId) filter.studentId = req.query.studentId;
    if (req.query.courseId) filter.courseId = req.query.courseId;

    const txnFilter = { organizationId, status: 'success' };
    if (req.query.studentId) txnFilter.studentId = req.query.studentId;
    if (req.query.courseId) txnFilter.courseId = req.query.courseId;

    const txns = await PaymentTransaction.find(txnFilter).lean();
    await Promise.all(
      txns.map((txn) => ensureReceiptForTransaction(txn, null, req.user.userId))
    );

    const receipts = await FeeReceipt.find(filter)
      .sort({ issuedAt: -1 })
      .lean();

    return res.status(200).json({ success: true, data: receipts });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

const getReceiptById = async (req, res) => {
  try {
    const receipt = await findOrEnsureAdminReceipt(
      req.user.organizationId,
      req.params.id,
      req.user.userId
    );
    if (!receipt) {
      return res.status(404).json({ success: false, message: 'Receipt not found' });
    }
    return res.status(200).json({ success: true, data: receipt });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

const downloadReceiptPdf = async (req, res) => {
  try {
    const receipt = await findOrEnsureAdminReceipt(
      req.user.organizationId,
      req.params.id,
      req.user.userId
    );
    if (!receipt) {
      return res.status(404).json({ success: false, message: 'Receipt not found' });
    }

    const pdfBuffer = buildReceiptPdfBuffer(receipt);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="receipt-${receipt.receiptNumber}.pdf"`
    );
    return res.status(200).send(pdfBuffer);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  listFeeAllocations,
  upsertFeeAllocation,
  deleteFeeAllocation,
  getStudentCourseAccess,
  recordVerifiedPayment,
  listStudentFees,
  reviseStudentFee,
  listFeeRequests,
  decideFeeRequest,
  listReceipts,
  getReceiptById,
  downloadReceiptPdf,
};
