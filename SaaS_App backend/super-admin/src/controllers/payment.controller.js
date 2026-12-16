const Order = require('../models/Order');
const PaymentTransaction = require('../models/PaymentTransaction');
const StudentProfile = require('../models/StudentProfile');
const Course = require('../models/Course');

/**
 * GET /api/payments
 * Searchable, filterable, paginated payment transactions + summary metrics for Super Admin.
 */
async function listPayments(req, res, next) {
  try {
    const organizationId = req.user.organizationId;
    const {
      studentId,
      courseId,
      status,
      startDate,
      endDate,
      search,
      page = '1',
      limit = '25',
    } = req.query;

    const filter = { organizationId };
    if (studentId) filter.studentId = studentId;
    if (courseId) filter.courseId = courseId;
    if (status) filter.status = status;

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { gatewayPaymentId: regex },
        { gatewayOrderId: regex },
        { paymentMethod: regex },
        { failureReason: regex },
      ];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
    const skip = (pageNum - 1) * limitNum;

    const [transactions, total, allOrgTxns, students, courses] = await Promise.all([
      PaymentTransaction.find(filter)
        .populate({
          path: 'studentId',
          select: 'phone userId',
          populate: { path: 'userId', select: 'name email' },
        })
        .populate('courseId', 'title price currency')
        .populate('orderId', 'orderNumber status')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      PaymentTransaction.countDocuments(filter),
      PaymentTransaction.find({ organizationId }).select('amount status').lean(),
      StudentProfile.find({ organizationId })
        .populate('userId', 'name email')
        .select('_id userId')
        .lean(),
      Course.find({ organizationId }).select('_id title price currency').lean(),
    ]);

    const summary = {
      totalCollected: 0,
      successCount: 0,
      pendingCount: 0,
      failedCount: 0,
      refundedCount: 0,
    };

    for (const tx of allOrgTxns) {
      if (tx.status === 'success') {
        summary.successCount += 1;
        summary.totalCollected += tx.amount || 0;
      } else if (tx.status === 'pending') {
        summary.pendingCount += 1;
      } else if (tx.status === 'failed' || tx.status === 'cancelled') {
        summary.failedCount += 1;
      } else if (tx.status === 'refunded') {
        summary.refundedCount += 1;
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        transactions,
        summary,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.max(1, Math.ceil(total / limitNum)),
        },
        filters: {
          students: students.map((s) => ({
            id: s._id,
            name: s.userId?.name || '',
            email: s.userId?.email || '',
          })),
          courses,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/payments/orders
 * List recent course purchase orders for the Payment overview screen.
 */
async function listOrders(req, res, next) {
  try {
    const orders = await Order.find({ organizationId: req.user.organizationId })
      .populate({
        path: 'studentId',
        select: 'phone userId',
        populate: { path: 'userId', select: 'name email' },
      })
      .populate('courseId', 'title price currency')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({
      success: true,
      data: { orders },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listPayments,
  listOrders,
};
