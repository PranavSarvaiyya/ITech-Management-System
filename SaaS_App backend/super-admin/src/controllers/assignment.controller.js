const mongoose = require('mongoose');
const StaffProfile = require('../models/StaffProfile');
const StudentProfile = require('../models/StudentProfile');
const Course = require('../models/Course');
const StaffStudentAssignment = require('../models/StaffStudentAssignment');
const { logActivity } = require('../utils/activityLogger');

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

const assignmentPopulate = [
  {
    path: 'staffId',
    select: 'phone specialization isActive userId',
    populate: { path: 'userId', select: 'name email isActive' },
  },
  {
    path: 'studentId',
    select: 'phone isActive userId courseIds',
    populate: [
      { path: 'userId', select: 'name email isActive' },
      { path: 'courseIds', select: 'title' },
    ],
  },
  {
    path: 'courseId',
    select: 'title duration isActive',
  },
];

/**
 * POST /api/assignments
 * Assign a student to a staff/trainer within the authenticated Super Admin's organization.
 */
async function createAssignment(req, res, next) {
  try {
    const { staffId, studentId, courseId } = req.body;
    const organizationId = req.user.organizationId;

    const [staff, student] = await Promise.all([
      StaffProfile.findOne({ _id: staffId, organizationId }).lean(),
      StudentProfile.findOne({ _id: studentId, organizationId }).lean(),
    ]);

    if (!staff) {
      return res.status(404).json({
        success: false,
        message: 'Staff member not found in your organization',
      });
    }

    if (!staff.isActive) {
      return res.status(400).json({
        success: false,
        message: 'Cannot assign students to an inactive staff member',
      });
    }

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found in your organization',
      });
    }

    if (!student.isActive) {
      return res.status(400).json({
        success: false,
        message: 'Cannot assign an inactive student',
      });
    }

    if (courseId) {
      const course = await Course.findOne({ _id: courseId, organizationId }).lean();
      if (!course) {
        return res.status(404).json({
          success: false,
          message: 'Course not found in your organization',
        });
      }
    }

    const existing = await StaffStudentAssignment.findOne({
      organizationId,
      staffId,
      studentId,
      courseId: courseId || null,
      isActive: true,
    }).lean();

    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'This student is already actively assigned to this staff member',
      });
    }

    const assignment = await StaffStudentAssignment.create({
      organizationId,
      staffId,
      studentId,
      courseId: courseId || null,
      assignedBy: req.user.userId,
      isActive: true,
    });

    const populated = await StaffStudentAssignment.findById(assignment._id)
      .populate(assignmentPopulate)
      .lean();

    await logActivity({
      req,
      actionType: 'ASSIGN',
      module: 'Assignment',
      entityId: assignment._id,
      description: `Assigned student "${populated.studentId?.userId?.name || ''}" to staff "${populated.staffId?.userId?.name || ''}"`,
      afterData: { staffId, studentId, courseId: courseId || null },
    });

    return res.status(201).json({
      success: true,
      message: 'Student assigned to staff successfully',
      data: { assignment: populated },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/assignments/bulk
 * Assign multiple students to a single staff/trainer in one request.
 */
async function bulkCreateAssignments(req, res, next) {
  try {
    const { staffId, studentIds, courseId } = req.body;
    const organizationId = req.user.organizationId;
    const uniqueStudentIds = [...new Set(studentIds)];

    const staff = await StaffProfile.findOne({ _id: staffId, organizationId }).lean();
    if (!staff) {
      return res.status(404).json({
        success: false,
        message: 'Staff member not found in your organization',
      });
    }
    if (!staff.isActive) {
      return res.status(400).json({
        success: false,
        message: 'Cannot assign students to an inactive staff member',
      });
    }

    if (courseId) {
      const course = await Course.findOne({ _id: courseId, organizationId }).lean();
      if (!course) {
        return res.status(404).json({
          success: false,
          message: 'Course not found in your organization',
        });
      }
    }

    const students = await StudentProfile.find({
      _id: { $in: uniqueStudentIds },
      organizationId,
      isActive: true,
    })
      .select('_id')
      .lean();

    if (students.length !== uniqueStudentIds.length) {
      return res.status(400).json({
        success: false,
        message: 'One or more students were not found or are inactive in your organization',
      });
    }

    const existingAssignments = await StaffStudentAssignment.find({
      organizationId,
      staffId,
      studentId: { $in: uniqueStudentIds },
      courseId: courseId || null,
      isActive: true,
    })
      .select('studentId')
      .lean();

    const alreadyAssignedSet = new Set(existingAssignments.map((a) => a.studentId.toString()));
    const toCreateIds = uniqueStudentIds.filter((id) => !alreadyAssignedSet.has(id));

    let created = [];
    if (toCreateIds.length > 0) {
      const docs = toCreateIds.map((studentId) => ({
        organizationId,
        staffId,
        studentId,
        courseId: courseId || null,
        assignedBy: req.user.userId,
        isActive: true,
      }));
      const inserted = await StaffStudentAssignment.insertMany(docs);
      const insertedIds = inserted.map((doc) => doc._id);
      created = await StaffStudentAssignment.find({ _id: { $in: insertedIds } })
        .populate(assignmentPopulate)
        .lean();
    }

    await logActivity({
      req,
      actionType: 'BULK_ASSIGN',
      module: 'Assignment',
      entityId: staffId,
      description: `Bulk assigned ${created.length} student(s) to staff`,
      afterData: { staffId, createdCount: created.length, skippedCount: alreadyAssignedSet.size },
    });

    return res.status(201).json({
      success: true,
      message: `${created.length} student(s) assigned, ${alreadyAssignedSet.size} skipped (already assigned)`,
      data: {
        createdCount: created.length,
        skippedCount: alreadyAssignedSet.size,
        assignments: created,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/assignments
 * List staff-student assignments within the authenticated organization.
 */
async function listAssignments(req, res, next) {
  try {
    const filter = { organizationId: req.user.organizationId };

    if (req.query.isActive === 'true') {
      filter.isActive = true;
    } else if (req.query.isActive === 'false') {
      filter.isActive = false;
    }

    for (const key of ['staffId', 'studentId', 'courseId']) {
      if (req.query[key]) {
        if (!isValidObjectId(req.query[key])) {
          return res.status(400).json({
            success: false,
            message: `Invalid ${key} filter`,
          });
        }
        filter[key] = req.query[key];
      }
    }

    const assignments = await StaffStudentAssignment.find(filter)
      .populate(assignmentPopulate)
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: assignments.length,
      data: { assignments },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/assignments/:id
 * Fetch a single assignment scoped to the authenticated organization.
 */
async function getAssignmentById(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid assignment ID',
      });
    }

    const assignment = await StaffStudentAssignment.findOne({
      _id: id,
      organizationId: req.user.organizationId,
    })
      .populate(assignmentPopulate)
      .lean();

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: 'Assignment not found',
      });
    }

    await logActivity({
      req,
      actionType: 'STATUS_CHANGE',
      module: 'Assignment',
      entityId: assignment._id,
      description: `${isActive ? 'Activated' : 'Unassigned'} staff-student assignment`,
      beforeData: { isActive: !isActive },
      afterData: { isActive },
    });

    return res.status(200).json({
      success: true,
      data: { assignment },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/assignments/:id/status
 * Activate or unassign (deactivate) a staff-student assignment while keeping history.
 */
async function updateAssignmentStatus(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid assignment ID',
      });
    }

    const { isActive } = req.body;

    const assignment = await StaffStudentAssignment.findOneAndUpdate(
      { _id: id, organizationId: req.user.organizationId },
      {
        $set: {
          isActive,
          unassignedAt: isActive ? null : new Date(),
        },
      },
      { new: true }
    )
      .populate(assignmentPopulate)
      .lean();

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: 'Assignment not found',
      });
    }

    await logActivity({
      req,
      actionType: 'STATUS_CHANGE',
      module: 'Assignment',
      entityId: assignment._id,
      description: `${isActive ? 'Activated' : 'Unassigned'} staff-student assignment`,
      beforeData: { isActive: !isActive },
      afterData: { isActive },
    });

    return res.status(200).json({
      success: true,
      message: `Assignment ${isActive ? 'activated' : 'unassigned'} successfully`,
      data: { assignment },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createAssignment,
  bulkCreateAssignments,
  listAssignments,
  getAssignmentById,
  updateAssignmentStatus,
};
