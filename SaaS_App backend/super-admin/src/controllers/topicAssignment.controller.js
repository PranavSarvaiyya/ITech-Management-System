const StudentProfile = require('../models/StudentProfile');
const StaffProfile = require('../models/StaffProfile');
const Course = require('../models/Course');
const Topic = require('../models/Topic');
const TopicStaffAssignment = require('../models/TopicStaffAssignment');
const { logActivity } = require('../utils/activityLogger');

/**
 * POST /api/topic-assignments
 * Assign one or more staff members to a specific student + course + topic.
 */
async function assignStaffToTopic(req, res, next) {
  try {
    const { studentId, courseId, topicId, staffIds, replaceExisting } = req.body;
    const organizationId = req.user.organizationId;

    const [student, course, topic] = await Promise.all([
      StudentProfile.findOne({ _id: studentId, organizationId }).populate('userId', 'name email').lean(),
      Course.findOne({ _id: courseId, organizationId }).lean(),
      Topic.findOne({ _id: topicId, courseId, organizationId }).lean(),
    ]);

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }
    if (!topic) {
      return res.status(404).json({ success: false, message: 'Topic not found for this course' });
    }

    const isEnrolled = (student.courseIds || []).some((id) => String(id) === String(courseId));
    if (!isEnrolled) {
      return res.status(400).json({
        success: false,
        message: 'Student is not enrolled in the selected course',
      });
    }

    const uniqueStaffIds = [...new Set(staffIds.map(String))];
    if (uniqueStaffIds.length > 0) {
      const validStaffCount = await StaffProfile.countDocuments({
        _id: { $in: uniqueStaffIds },
        organizationId,
      });
      if (validStaffCount !== uniqueStaffIds.length) {
        return res.status(400).json({
          success: false,
          message: 'One or more staff members do not belong to this organization',
        });
      }
    }

    const currentActive = await TopicStaffAssignment.find({
      organizationId,
      studentId,
      courseId,
      topicId,
      isActive: true,
    }).lean();

    const previousStaffIds = currentActive.map((a) => String(a.staffId));

    if (replaceExisting) {
      const toDeactivate = currentActive
        .filter((a) => !uniqueStaffIds.includes(String(a.staffId)))
        .map((a) => a._id);

      if (toDeactivate.length > 0) {
        await TopicStaffAssignment.updateMany(
          { _id: { $in: toDeactivate } },
          { $set: { isActive: false, unassignedAt: new Date() } }
        );
      }
    }

    const newlyAssigned = [];
    for (const sId of uniqueStaffIds) {
      if (!previousStaffIds.includes(sId)) {
        const doc = await TopicStaffAssignment.create({
          organizationId,
          studentId,
          courseId,
          topicId,
          staffId: sId,
          assignedBy: req.user.userId,
          assignedAt: new Date(),
          isActive: true,
        });
        newlyAssigned.push(doc);
      }
    }

    await logActivity({
      req,
      actionType: 'ASSIGN',
      module: 'TopicStaffAssignment',
      entityId: `${studentId}:${courseId}:${topicId}`,
      description: `Updated staff assignment for topic "${topic.name}" (${course.title})`,
      beforeData: { staffIds: previousStaffIds },
      afterData: { staffIds: uniqueStaffIds },
    });

    const assignments = await TopicStaffAssignment.find({
      organizationId,
      studentId,
      courseId,
      topicId,
      isActive: true,
    })
      .populate({ path: 'staffId', populate: { path: 'userId', select: 'name email' } })
      .populate('topicId', 'name displayOrder')
      .lean();

    return res.status(200).json({
      success: true,
      message: 'Topic staff assignment updated',
      data: { assignments, newlyAssignedCount: newlyAssigned.length },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/topic-assignments
 * Filter by studentId, courseId, topicId, staffId, isActive.
 * Also returns groupedByStaff (one staff entry with all assigned topics listed beneath).
 */
async function listTopicAssignments(req, res, next) {
  try {
    const filter = { organizationId: req.user.organizationId };
    if (req.query.studentId) filter.studentId = req.query.studentId;
    if (req.query.courseId) filter.courseId = req.query.courseId;
    if (req.query.topicId) filter.topicId = req.query.topicId;
    if (req.query.staffId) filter.staffId = req.query.staffId;
    if (req.query.isActive !== undefined) {
      filter.isActive = req.query.isActive === 'true';
    } else {
      filter.isActive = true;
    }

    const assignments = await TopicStaffAssignment.find(filter)
      .populate({ path: 'studentId', populate: { path: 'userId', select: 'name email' } })
      .populate({ path: 'staffId', populate: { path: 'userId', select: 'name email' } })
      .populate('courseId', 'title')
      .populate('topicId', 'name displayOrder isActive')
      .sort({ createdAt: -1 })
      .lean();

    // Group topics by staff member (for student-facing / summary view)
    const staffGroupMap = new Map();
    for (const item of assignments) {
      if (!item.staffId || !item.topicId) continue;
      const staffKey = String(item.staffId._id);
      if (!staffGroupMap.has(staffKey)) {
        staffGroupMap.set(staffKey, {
          staffId: item.staffId._id,
          staffName: item.staffId.userId?.name || 'Staff',
          staffEmail: item.staffId.userId?.email || '',
          specialization: item.staffId.specialization || '',
          topics: [],
        });
      }
      const group = staffGroupMap.get(staffKey);
      const alreadyIncluded = group.topics.some(
        (t) => String(t.topicId) === String(item.topicId._id) && String(t.courseId) === String(item.courseId?._id)
      );
      if (!alreadyIncluded) {
        group.topics.push({
          topicId: item.topicId._id,
          topicName: item.topicId.name,
          courseId: item.courseId?._id || null,
          courseTitle: item.courseId?.title || '',
          assignmentId: item._id,
        });
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        assignments,
        groupedByStaff: Array.from(staffGroupMap.values()),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/topic-assignments/:id/status
 */
async function updateTopicAssignmentStatus(req, res, next) {
  try {
    const assignment = await TopicStaffAssignment.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });

    if (!assignment) {
      return res.status(404).json({ success: false, message: 'Topic assignment not found' });
    }

    const beforeActive = assignment.isActive;
    assignment.isActive = req.body.isActive;
    assignment.unassignedAt = req.body.isActive ? null : new Date();
    await assignment.save();

    await logActivity({
      req,
      actionType: 'STATUS_CHANGE',
      module: 'TopicStaffAssignment',
      entityId: assignment._id,
      description: `${req.body.isActive ? 'Activated' : 'Deactivated'} topic staff assignment`,
      beforeData: { isActive: beforeActive },
      afterData: { isActive: assignment.isActive },
    });

    return res.status(200).json({
      success: true,
      message: 'Topic assignment status updated',
      data: { assignment },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  assignStaffToTopic,
  listTopicAssignments,
  updateTopicAssignmentStatus,
};
