const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const Course = require('../models/Course');
const StaffProfile = require('../models/StaffProfile');
const StudentProfile = require('../models/StudentProfile');
const StaffStudentAssignment = require('../models/StaffStudentAssignment');
const TopicStaffAssignment = require('../models/TopicStaffAssignment');
const StudentFee = require('../models/StudentFee');
const { recalculateStudentFee } = require('../utils/unlockEngine');
const { logActivity } = require('../utils/activityLogger');

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

async function syncStudentCourseFees(organizationId, studentId, courseIds = [], courseFeesInput = [], adminUserId) {
  const feeMap = new Map();
  for (const item of Array.isArray(courseFeesInput) ? courseFeesInput : []) {
    if (item && item.courseId) {
      feeMap.set(String(item.courseId), item);
    }
  }

  for (const cId of courseIds) {
    const synced = await recalculateStudentFee(organizationId, studentId, cId);
    const override = feeMap.get(String(cId));
    if (!synced || !override) continue;

    const feeDoc = await StudentFee.findById(synced._id);
    if (!feeDoc) continue;

    const oldOriginalFee = Number(feeDoc.originalFee || 0);
    const oldDiscount = Number(feeDoc.discountAmount || 0);
    const oldFinalPayable = Number(feeDoc.finalPayable || 0);

    const newOriginalFee =
      override.originalFee !== undefined && override.originalFee !== null && override.originalFee !== ''
        ? Math.max(0, Number(override.originalFee))
        : oldOriginalFee;
    const newDiscount =
      override.discountAmount !== undefined && override.discountAmount !== null && override.discountAmount !== ''
        ? Math.max(0, Number(override.discountAmount))
        : oldDiscount;
    const newFinalPayable = Math.max(0, newOriginalFee - newDiscount);

    if (newOriginalFee !== oldOriginalFee || newDiscount !== oldDiscount) {
      feeDoc.revisionHistory.push({
        oldOriginalFee,
        newOriginalFee,
        oldDiscount,
        newDiscount,
        oldFinalPayable,
        newFinalPayable,
        reason: (override.reason && String(override.reason).trim()) || 'Updated from student enrollment form',
        updatedBy: adminUserId || null,
        effectiveDate: new Date(),
        changedAt: new Date(),
      });
      feeDoc.originalFee = newOriginalFee;
      feeDoc.discountAmount = newDiscount;
      feeDoc.finalPayable = newFinalPayable;
      await feeDoc.save();
      await recalculateStudentFee(organizationId, studentId, cId);
    }
  }
}

/**
 * Verify all provided courseIds exist inside the given organization.
 */
async function validateOrganizationCourses(courseIds, organizationId) {
  if (!courseIds || courseIds.length === 0) {
    return { valid: true, uniqueIds: [] };
  }

  const uniqueIds = [...new Set(courseIds)];
  const count = await Course.countDocuments({
    _id: { $in: uniqueIds },
    organizationId,
  });

  if (count !== uniqueIds.length) {
    return { valid: false, uniqueIds: [] };
  }

  return { valid: true, uniqueIds };
}

/**
 * Verify all provided staffIds exist and are active inside the given organization.
 */
async function validateOrganizationStaff(staffIds, organizationId) {
  if (!staffIds || staffIds.length === 0) {
    return { valid: true, uniqueIds: [] };
  }

  const uniqueIds = [...new Set(staffIds)];
  const count = await StaffProfile.countDocuments({
    _id: { $in: uniqueIds },
    organizationId,
    isActive: true,
  });

  if (count !== uniqueIds.length) {
    return { valid: false, uniqueIds: [] };
  }

  return { valid: true, uniqueIds };
}

/**
 * Sync active staff-student assignments for a student to match the given staffIds list.
 */
async function syncStudentStaffAssignments(studentId, staffIds, organizationId, assignedBy) {
  const targetSet = new Set(staffIds.map(String));

  const existingActive = await StaffStudentAssignment.find({
    organizationId,
    studentId,
    isActive: true,
  }).lean();

  const existingStaffSet = new Set(existingActive.map((a) => String(a.staffId)));

  const toUnassign = existingActive
    .filter((a) => !targetSet.has(String(a.staffId)))
    .map((a) => a._id);

  if (toUnassign.length > 0) {
    await StaffStudentAssignment.updateMany(
      { _id: { $in: toUnassign } },
      { $set: { isActive: false, unassignedAt: new Date() } }
    );
  }

  const toAssign = [...targetSet].filter((staffId) => !existingStaffSet.has(staffId));
  if (toAssign.length > 0) {
    await StaffStudentAssignment.insertMany(
      toAssign.map((staffId) => ({
        organizationId,
        staffId,
        studentId,
        courseId: null,
        assignedBy,
        isActive: true,
      }))
    );
  }
}

/**
 * Build a map of studentId -> unique assigned staff objects for active assignments.
 */
async function getAssignedStaffMap(studentIds, organizationId) {
  if (!studentIds || studentIds.length === 0) return new Map();

  const assignments = await StaffStudentAssignment.find({
    organizationId,
    studentId: { $in: studentIds },
    isActive: true,
  })
    .populate({
      path: 'staffId',
      select: 'specialization userId',
      populate: { path: 'userId', select: 'name email' },
    })
    .lean();

  const map = new Map();
  for (const item of assignments) {
    if (!item.staffId) continue;
    const key = String(item.studentId);
    if (!map.has(key)) map.set(key, []);

    const staffList = map.get(key);
    const staffIdStr = String(item.staffId._id);
    if (!staffList.some((s) => String(s.id) === staffIdStr)) {
      staffList.push({
        id: item.staffId._id,
        name: item.staffId.userId?.name || '',
        email: item.staffId.userId?.email || '',
        specialization: item.staffId.specialization || '',
      });
    }
  }
  return map;
}

/**
 * Sync per-topic staff assignments for a student from an array of { courseId, topicId, staffIds }.
 */
async function syncStudentTopicAssignments(studentId, topicAssignments, organizationId, assignedBy) {
  if (!Array.isArray(topicAssignments)) return;

  const existing = await TopicStaffAssignment.find({
    organizationId,
    studentId,
    isActive: true,
  }).lean();

  const desiredKeys = new Set();
  for (const item of topicAssignments) {
    for (const sId of [...new Set((item.staffIds || []).map(String))]) {
      desiredKeys.add(`${item.courseId}:${item.topicId}:${sId}`);
    }
  }

  const toDeactivate = existing
    .filter((a) => !desiredKeys.has(`${a.courseId}:${a.topicId}:${a.staffId}`))
    .map((a) => a._id);

  if (toDeactivate.length > 0) {
    await TopicStaffAssignment.updateMany(
      { _id: { $in: toDeactivate } },
      { $set: { isActive: false, unassignedAt: new Date() } }
    );
  }

  const existingKeys = new Set(
    existing.map((a) => `${a.courseId}:${a.topicId}:${a.staffId}`)
  );

  const toInsert = [];
  for (const key of desiredKeys) {
    if (!existingKeys.has(key)) {
      const [courseId, topicId, staffId] = key.split(':');
      toInsert.push({
        organizationId,
        studentId,
        courseId,
        topicId,
        staffId,
        assignedBy,
        assignedAt: new Date(),
        isActive: true,
      });
    }
  }

  if (toInsert.length > 0) {
    await TopicStaffAssignment.insertMany(toInsert);
  }
}

/**
 * Build a map of studentId -> active topicAssignments [{ courseId, topicId, staffId }].
 */
async function getTopicAssignmentsMap(studentIds, organizationId) {
  if (!studentIds || studentIds.length === 0) return new Map();

  const rows = await TopicStaffAssignment.find({
    organizationId,
    studentId: { $in: studentIds },
    isActive: true,
  })
    .select('studentId courseId topicId staffId')
    .lean();

  const map = new Map();
  for (const r of rows) {
    const key = String(r.studentId);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push({
      courseId: String(r.courseId),
      topicId: String(r.topicId),
      staffId: String(r.staffId),
    });
  }
  return map;
}

/**
 * Format a StudentProfile document into a safe API response object.
 */
function formatStudent(profile, userDoc, assignedStaff = [], topicAssignments = []) {
  const user = userDoc || profile.userId || {};
  return {
    id: profile._id,
    userId: user._id || profile.userId,
    organizationId: profile.organizationId,
    name: user.name || '',
    email: user.email || '',
    role: user.role || 'student',
    phone: profile.phone,
    courses: profile.courseIds || [],
    assignedStaff,
    topicAssignments,
    isActive: profile.isActive,
    activatedAt: profile.activatedAt || profile.createdAt || null,
    deactivatedAt: profile.deactivatedAt || null,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
}

/**
 * POST /api/students
 * Create a Student account (User + StudentProfile) in the Super Admin's organization.
 */
async function createStudent(req, res, next) {
  let createdUser = null;

  try {
    const { name, email, password, phone, courseIds, staffIds, topicAssignments } = req.body;
    const normalizedEmail = email.toLowerCase();

    const topicStaffIds = (topicAssignments || []).flatMap((t) => t.staffIds || []);
    const mergedStaffIds = [...new Set([...(staffIds || []), ...topicStaffIds])];

    const existingUser = await User.findOne({ email: normalizedEmail }).lean();
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists',
      });
    }

    const [courseCheck, staffCheck] = await Promise.all([
      validateOrganizationCourses(courseIds, req.user.organizationId),
      validateOrganizationStaff(mergedStaffIds, req.user.organizationId),
    ]);

    if (!courseCheck.valid) {
      return res.status(400).json({
        success: false,
        message: 'One or more courseIds do not belong to your organization',
      });
    }

    if (!staffCheck.valid) {
      return res.status(400).json({
        success: false,
        message: 'One or more staffIds were not found or are inactive in your organization',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    createdUser = await User.create({
      name,
      email: normalizedEmail,
      passwordHash,
      role: 'student',
      organizationId: req.user.organizationId,
      isActive: true,
    });

    const profile = await StudentProfile.create({
      organizationId: req.user.organizationId,
      userId: createdUser._id,
      phone,
      courseIds: courseCheck.uniqueIds,
      isActive: true,
      activatedAt: new Date(),
      createdBy: req.user.userId,
    });

    if (staffCheck.uniqueIds.length > 0) {
      await syncStudentStaffAssignments(
        profile._id,
        staffCheck.uniqueIds,
        req.user.organizationId,
        req.user.userId
      );
    }

    if (topicAssignments && topicAssignments.length > 0) {
      await syncStudentTopicAssignments(
        profile._id,
        topicAssignments,
        req.user.organizationId,
        req.user.userId
      );
    }

    await syncStudentCourseFees(
      req.user.organizationId,
      profile._id,
      courseCheck.uniqueIds,
      req.body.courseFees,
      req.user.userId
    );

    const [populated, staffMap, topicMap] = await Promise.all([
      StudentProfile.findById(profile._id)
        .populate('userId', 'name email role isActive')
        .populate('courseIds', 'title duration isActive')
        .lean(),
      getAssignedStaffMap([profile._id], req.user.organizationId),
      getTopicAssignmentsMap([profile._id], req.user.organizationId),
    ]);

    await logActivity({
      req,
      actionType: 'CREATE',
      module: 'Student',
      entityId: profile._id,
      description: `Created student "${createdUser.name}" (${createdUser.email})`,
      afterData: { name: createdUser.name, email: createdUser.email, courseIds: courseCheck.uniqueIds },
    });

    return res.status(201).json({
      success: true,
      message: 'Student created successfully',
      data: {
        student: formatStudent(
          populated,
          null,
          staffMap.get(String(profile._id)) || [],
          topicMap.get(String(profile._id)) || []
        ),
      },
    });
  } catch (error) {
    if (createdUser) {
      await User.deleteOne({ _id: createdUser._id }).catch(() => {});
    }
    return next(error);
  }
}

/**
 * GET /api/students
 * List students belonging to the authenticated Super Admin's organization.
 */
async function listStudents(req, res, next) {
  try {
    const filter = { organizationId: req.user.organizationId };

    if (req.query.isActive === 'true') {
      filter.isActive = true;
    } else if (req.query.isActive === 'false') {
      filter.isActive = false;
    }

    if (req.query.courseId) {
      if (!isValidObjectId(req.query.courseId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid courseId filter',
        });
      }
      filter.courseIds = req.query.courseId;
    }

    const profiles = await StudentProfile.find(filter)
      .populate('userId', 'name email role isActive')
      .populate('courseIds', 'title duration isActive')
      .sort({ createdAt: -1 })
      .lean();

    const [staffMap, topicMap] = await Promise.all([
      getAssignedStaffMap(
        profiles.map((p) => p._id),
        req.user.organizationId
      ),
      getTopicAssignmentsMap(
        profiles.map((p) => p._id),
        req.user.organizationId
      ),
    ]);

    let students = profiles.map((profile) =>
      formatStudent(
        profile,
        null,
        staffMap.get(String(profile._id)) || [],
        topicMap.get(String(profile._id)) || []
      )
    );

    if (req.query.search && req.query.search.trim()) {
      const term = req.query.search.trim().toLowerCase();
      students = students.filter(
        (s) =>
          s.name.toLowerCase().includes(term) ||
          s.email.toLowerCase().includes(term) ||
          s.phone.toLowerCase().includes(term)
      );
    }

    return res.status(200).json({
      success: true,
      count: students.length,
      data: { students },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/students/:id
 * Fetch a single student scoped to the authenticated organization.
 */
async function getStudentById(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid student ID',
      });
    }

    const profile = await StudentProfile.findOne({
      _id: id,
      organizationId: req.user.organizationId,
    })
      .populate('userId', 'name email role isActive')
      .populate('courseIds', 'title duration isActive')
      .lean();

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Student not found',
      });
    }

    const [staffMap, topicMap] = await Promise.all([
      getAssignedStaffMap([profile._id], req.user.organizationId),
      getTopicAssignmentsMap([profile._id], req.user.organizationId),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        student: formatStudent(
          profile,
          null,
          staffMap.get(String(profile._id)) || [],
          topicMap.get(String(profile._id)) || []
        ),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/students/:id
 * Update student details or enrolled courses within the authenticated organization.
 */
async function updateStudent(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid student ID',
      });
    }

    const profile = await StudentProfile.findOne({
      _id: id,
      organizationId: req.user.organizationId,
    });

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Student not found',
      });
    }

    const { name, phone, courseIds, staffIds, topicAssignments } = req.body;

    if (courseIds !== undefined) {
      const courseCheck = await validateOrganizationCourses(courseIds, req.user.organizationId);
      if (!courseCheck.valid) {
        return res.status(400).json({
          success: false,
          message: 'One or more courseIds do not belong to your organization',
        });
      }
      profile.courseIds = courseCheck.uniqueIds;
    }

    let validatedStaffIds = null;
    if (staffIds !== undefined || topicAssignments !== undefined) {
      const topicStaffIds = (topicAssignments || []).flatMap((t) => t.staffIds || []);
      const merged = [...new Set([...(staffIds || []), ...topicStaffIds])];
      const staffCheck = await validateOrganizationStaff(merged, req.user.organizationId);
      if (!staffCheck.valid) {
        return res.status(400).json({
          success: false,
          message: 'One or more staffIds were not found or are inactive in your organization',
        });
      }
      validatedStaffIds = staffCheck.uniqueIds;
    }

    if (name !== undefined) {
      await User.updateOne(
        { _id: profile.userId, organizationId: req.user.organizationId },
        { $set: { name } }
      );
    }

    if (phone !== undefined) profile.phone = phone;
    await profile.save();

    if (validatedStaffIds !== null) {
      await syncStudentStaffAssignments(
        profile._id,
        validatedStaffIds,
        req.user.organizationId,
        req.user.userId
      );
    }

    if (topicAssignments !== undefined) {
      await syncStudentTopicAssignments(
        profile._id,
        topicAssignments,
        req.user.organizationId,
        req.user.userId
      );
    }

    if (Array.isArray(req.body.courseFees) || Array.isArray(courseIds)) {
      await syncStudentCourseFees(
        req.user.organizationId,
        profile._id,
        profile.courseIds || [],
        req.body.courseFees,
        req.user.userId
      );
    }

    const [updated, staffMap, topicMap] = await Promise.all([
      StudentProfile.findById(profile._id)
        .populate('userId', 'name email role isActive')
        .populate('courseIds', 'title duration isActive')
        .lean(),
      getAssignedStaffMap([profile._id], req.user.organizationId),
      getTopicAssignmentsMap([profile._id], req.user.organizationId),
    ]);

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'Student',
      entityId: profile._id,
      description: `Updated student "${updated.userId?.name || ''}"`,
      afterData: { name: updated.userId?.name, phone: updated.phone, courseCount: (updated.courseIds || []).length },
    });

    return res.status(200).json({
      success: true,
      message: 'Student updated successfully',
      data: {
        student: formatStudent(
          updated,
          null,
          staffMap.get(String(profile._id)) || [],
          topicMap.get(String(profile._id)) || []
        ),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/students/:id/status
 * Activate or deactivate a student (syncs both StudentProfile and User.isActive).
 */
async function updateStudentStatus(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid student ID',
      });
    }

    const { isActive } = req.body;
    const statusUpdate = isActive
      ? { isActive: true, activatedAt: new Date() }
      : { isActive: false, deactivatedAt: new Date() };

    const profile = await StudentProfile.findOneAndUpdate(
      { _id: id, organizationId: req.user.organizationId },
      { $set: statusUpdate },
      { new: true }
    );

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Student not found',
      });
    }

    await User.updateOne(
      { _id: profile.userId, organizationId: req.user.organizationId },
      { $set: { isActive } }
    );

    const updated = await StudentProfile.findById(profile._id)
      .populate('userId', 'name email role isActive')
      .populate('courseIds', 'title duration isActive')
      .lean();

    await logActivity({
      req,
      actionType: 'STATUS_CHANGE',
      module: 'Student',
      entityId: profile._id,
      description: `${isActive ? 'Activated' : 'Deactivated'} student "${updated.userId?.name || ''}"`,
      beforeData: { isActive: !isActive },
      afterData: { isActive },
    });

    return res.status(200).json({
      success: true,
      message: `Student ${isActive ? 'activated' : 'deactivated'} successfully`,
      data: { student: formatStudent(updated) },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createStudent,
  listStudents,
  getStudentById,
  updateStudent,
  updateStudentStatus,
};
