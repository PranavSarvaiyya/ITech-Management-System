const mongoose = require('mongoose');
const Course = require('../models/Course');
const { logActivity } = require('../utils/activityLogger');

/**
 * Validate MongoDB ObjectId and return false if invalid.
 */
function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

/**
 * POST /api/courses
 * Create a new course inside the authenticated Super Admin's organization.
 */
async function createCourse(req, res, next) {
  try {
    const { title, category, description, duration, price, currency, isPublished } = req.body;
    const normalizedTitle = String(title || '').trim();

    const escaped = normalizedTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const existing = await Course.findOne({
      organizationId: req.user.organizationId,
      title: { $regex: `^${escaped}$`, $options: 'i' },
    }).lean();

    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'A course with this title already exists',
      });
    }

    const course = await Course.create({
      organizationId: req.user.organizationId,
      title: normalizedTitle,
      category: category || 'General',
      description,
      duration,
      price: price ?? 0,
      currency: currency || 'INR',
      isPublished: isPublished ?? true,
      createdBy: req.user.userId,
    });

    await logActivity({
      req,
      actionType: 'CREATE',
      module: 'Course',
      entityId: course._id,
      description: `Created course "${course.title}"`,
      afterData: { title: course.title, description: course.description, duration: course.duration },
    });

    return res.status(201).json({
      success: true,
      message: 'Course created successfully',
      data: { course },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/courses
 * List courses belonging to the authenticated Super Admin's organization.
 */
async function listCourses(req, res, next) {
  try {
    const filter = { organizationId: req.user.organizationId };

    if (req.query.isActive === 'true') {
      filter.isActive = true;
    } else if (req.query.isActive === 'false') {
      filter.isActive = false;
    }

    if (req.query.search && req.query.search.trim()) {
      const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.title = { $regex: escaped, $options: 'i' };
    }

    const courses = await Course.find(filter).sort({ createdAt: -1 }).lean();

    return res.status(200).json({
      success: true,
      count: courses.length,
      data: { courses },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/courses/:id
 * Fetch a single course scoped to the authenticated organization.
 */
async function getCourseById(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid course ID',
      });
    }

    const course = await Course.findOne({
      _id: id,
      organizationId: req.user.organizationId,
    }).lean();

    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found',
      });
    }

    return res.status(200).json({
      success: true,
      data: { course },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/courses/:id
 * Update course details within the authenticated organization.
 */
async function updateCourse(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid course ID',
      });
    }

    const existing = await Course.findOne({ _id: id, organizationId: req.user.organizationId }).lean();
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Course not found',
      });
    }

    const course = await Course.findOneAndUpdate(
      { _id: id, organizationId: req.user.organizationId },
      { $set: req.body },
      { new: true, runValidators: true }
    ).lean();

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'Course',
      entityId: course._id,
      description: `Updated course "${course.title}"`,
      beforeData: { title: existing.title, description: existing.description, duration: existing.duration },
      afterData: { title: course.title, description: course.description, duration: course.duration },
    });

    return res.status(200).json({
      success: true,
      message: 'Course updated successfully',
      data: { course },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/courses/:id/status
 * Activate or archive/deactivate a course without deleting historical records.
 */
async function updateCourseStatus(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid course ID',
      });
    }

    const course = await Course.findOneAndUpdate(
      { _id: id, organizationId: req.user.organizationId },
      { $set: { isActive: req.body.isActive } },
      { new: true }
    ).lean();

    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found',
      });
    }

    await logActivity({
      req,
      actionType: 'STATUS_CHANGE',
      module: 'Course',
      entityId: course._id,
      description: `${course.isActive ? 'Activated' : 'Archived'} course "${course.title}"`,
      beforeData: { isActive: !course.isActive },
      afterData: { isActive: course.isActive },
    });

    return res.status(200).json({
      success: true,
      message: `Course ${course.isActive ? 'activated' : 'archived'} successfully`,
      data: { course },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createCourse,
  listCourses,
  getCourseById,
  updateCourse,
  updateCourseStatus,
};
