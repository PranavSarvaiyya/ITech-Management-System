const mongoose = require('mongoose');
const LeaveRequest = require('../models/LeaveRequest');
const { logActivity } = require('../utils/activityLogger');
const { LEAVE_STATUSES } = require('../models/LeaveRequest');

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

const leavePopulate = [
  { path: 'requesterId', select: 'name email role isActive' },
  { path: 'staffProfileId', select: 'phone specialization' },
  { path: 'studentProfileId', select: 'phone' },
  { path: 'reviewedBy', select: 'name email role' },
];

/**
 * GET /api/leaves
 * List leave requests within the Super Admin's organization (filterable by status, requesterRole, staffProfileId).
 */
async function listLeaves(req, res, next) {
  try {
    const filter = { organizationId: req.user.organizationId };

    if (req.query.status) {
      if (!LEAVE_STATUSES.includes(req.query.status)) {
        return res.status(400).json({
          success: false,
          message: `Invalid status filter. Allowed: ${LEAVE_STATUSES.join(', ')}`,
        });
      }
      filter.status = req.query.status;
    }

    if (req.query.requesterRole) {
      if (!['staff', 'student'].includes(req.query.requesterRole)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid requesterRole filter. Allowed: staff, student',
        });
      }
      filter.requesterRole = req.query.requesterRole;
    }

    if (req.query.staffProfileId) {
      if (!isValidObjectId(req.query.staffProfileId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid staffProfileId filter',
        });
      }
      filter.staffProfileId = req.query.staffProfileId;
    }

    const leaves = await LeaveRequest.find(filter)
      .populate(leavePopulate)
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: leaves.length,
      data: { leaves },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/leaves/:id
 * Fetch a single leave request scoped to the authenticated organization.
 */
async function getLeaveById(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid leave request ID',
      });
    }

    const leave = await LeaveRequest.findOne({
      _id: id,
      organizationId: req.user.organizationId,
    })
      .populate(leavePopulate)
      .lean();

    if (!leave) {
      return res.status(404).json({
        success: false,
        message: 'Leave request not found',
      });
    }

    await logActivity({
      req,
      actionType: 'DECISION',
      module: 'LeaveRequest',
      entityId: leave._id,
      description: `Marked leave request as ${status} for ${leave.userId?.name || 'applicant'}`,
      afterData: { status, reviewNote: reviewNote || '' },
    });

    return res.status(200).json({
      success: true,
      data: { leave },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/leaves/:id/decision
 * Approve, reject, or put a leave request on hold.
 */
async function decideLeave(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid leave request ID',
      });
    }

    const { status, reviewNote } = req.body;

    const leave = await LeaveRequest.findOneAndUpdate(
      { _id: id, organizationId: req.user.organizationId },
      {
        $set: {
          status,
          reviewNote: reviewNote || '',
          reviewedBy: req.user.userId,
          reviewedAt: new Date(),
        },
      },
      { new: true }
    )
      .populate(leavePopulate)
      .lean();

    if (!leave) {
      return res.status(404).json({
        success: false,
        message: 'Leave request not found',
      });
    }

    await logActivity({
      req,
      actionType: 'DECISION',
      module: 'LeaveRequest',
      entityId: leave._id,
      description: `Marked leave request as ${status} for ${leave.userId?.name || 'applicant'}`,
      afterData: { status, reviewNote: reviewNote || '' },
    });

    return res.status(200).json({
      success: true,
      message: `Leave request marked as ${status}`,
      data: { leave },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listLeaves,
  getLeaveById,
  decideLeave,
};
