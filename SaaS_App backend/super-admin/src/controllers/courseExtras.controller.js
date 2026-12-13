const Course = require('../models/Course');
const CourseTool = require('../models/CourseTool');
const CourseNote = require('../models/CourseNote');
const { logActivity } = require('../utils/activityLogger');

async function ensureCourse(organizationId, courseId) {
  return Course.findOne({ _id: courseId, organizationId }).lean();
}

/**
 * GET /api/courses/:courseId/tools
 */
async function listCourseTools(req, res, next) {
  try {
    const course = await ensureCourse(req.user.organizationId, req.params.courseId);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    const tools = await CourseTool.find({
      organizationId: req.user.organizationId,
      courseId: course._id,
    })
      .sort({ displayOrder: 1, createdAt: 1 })
      .lean();

    return res.status(200).json({ success: true, data: { tools } });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/courses/:courseId/tools
 */
async function createCourseTool(req, res, next) {
  try {
    const course = await ensureCourse(req.user.organizationId, req.params.courseId);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    const existingCount = await CourseTool.countDocuments({
      organizationId: req.user.organizationId,
      courseId: course._id,
    });

    const tool = await CourseTool.create({
      organizationId: req.user.organizationId,
      courseId: course._id,
      name: req.body.name,
      description: req.body.description || '',
      logoUrl: req.body.logoUrl || '',
      displayOrder: req.body.displayOrder ?? existingCount,
    });

    await logActivity({
      req,
      actionType: 'CREATE',
      module: 'CourseTool',
      entityId: tool._id,
      description: `Added tool "${tool.name}" to course "${course.title}"`,
      afterData: { name: tool.name, description: tool.description, courseId: course._id },
    });

    return res.status(201).json({
      success: true,
      message: 'Tool added to course',
      data: { tool },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/courses/:courseId/tools/:toolId
 */
async function updateCourseTool(req, res, next) {
  try {
    const existing = await CourseTool.findOne({
      _id: req.params.toolId,
      courseId: req.params.courseId,
      organizationId: req.user.organizationId,
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Course tool not found' });
    }

    const beforeData = {
      name: existing.name,
      description: existing.description,
      displayOrder: existing.displayOrder,
      isActive: existing.isActive,
    };

    if (req.body.name !== undefined) existing.name = req.body.name;
    if (req.body.description !== undefined) existing.description = req.body.description;
    if (req.body.logoUrl !== undefined) existing.logoUrl = req.body.logoUrl;
    if (req.body.displayOrder !== undefined) existing.displayOrder = req.body.displayOrder;
    if (req.body.isActive !== undefined) existing.isActive = req.body.isActive;

    await existing.save();

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'CourseTool',
      entityId: existing._id,
      description: `Updated tool "${existing.name}"`,
      beforeData,
      afterData: {
        name: existing.name,
        description: existing.description,
        displayOrder: existing.displayOrder,
        isActive: existing.isActive,
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Course tool updated',
      data: { tool: existing },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/courses/:courseId/tools/:toolId
 */
async function deleteCourseTool(req, res, next) {
  try {
    const tool = await CourseTool.findOneAndDelete({
      _id: req.params.toolId,
      courseId: req.params.courseId,
      organizationId: req.user.organizationId,
    });

    if (!tool) {
      return res.status(404).json({ success: false, message: 'Course tool not found' });
    }

    await logActivity({
      req,
      actionType: 'DELETE',
      module: 'CourseTool',
      entityId: tool._id,
      description: `Removed tool "${tool.name}"`,
      beforeData: { name: tool.name, description: tool.description, courseId: tool.courseId },
    });

    return res.status(200).json({ success: true, message: 'Course tool removed' });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/courses/:courseId/tools/reorder
 */
async function reorderCourseTools(req, res, next) {
  try {
    const { orderedIds } = req.body;
    await Promise.all(
      orderedIds.map((id, index) =>
        CourseTool.updateOne(
          { _id: id, courseId: req.params.courseId, organizationId: req.user.organizationId },
          { $set: { displayOrder: index } }
        )
      )
    );

    const tools = await CourseTool.find({
      organizationId: req.user.organizationId,
      courseId: req.params.courseId,
    })
      .sort({ displayOrder: 1, createdAt: 1 })
      .lean();

    await logActivity({
      req,
      actionType: 'REORDER',
      module: 'CourseTool',
      entityId: req.params.courseId,
      description: `Reordered ${orderedIds.length} course tools`,
    });

    return res.status(200).json({ success: true, message: 'Tools reordered', data: { tools } });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/courses/:courseId/notes
 */
async function listCourseNotes(req, res, next) {
  try {
    const course = await ensureCourse(req.user.organizationId, req.params.courseId);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    const notes = await CourseNote.find({
      organizationId: req.user.organizationId,
      courseId: course._id,
    })
      .sort({ displayOrder: 1, createdAt: 1 })
      .lean();

    return res.status(200).json({ success: true, data: { notes } });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/courses/:courseId/notes
 */
async function createCourseNote(req, res, next) {
  try {
    const course = await ensureCourse(req.user.organizationId, req.params.courseId);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    const existingCount = await CourseNote.countDocuments({
      organizationId: req.user.organizationId,
      courseId: course._id,
    });

    const note = await CourseNote.create({
      organizationId: req.user.organizationId,
      courseId: course._id,
      title: req.body.title,
      url: req.body.url,
      description: req.body.description || '',
      displayOrder: req.body.displayOrder ?? existingCount,
    });

    await logActivity({
      req,
      actionType: 'CREATE',
      module: 'CourseNote',
      entityId: note._id,
      description: `Added note "${note.title}" to course "${course.title}"`,
      afterData: { title: note.title, url: note.url, courseId: course._id },
    });

    return res.status(201).json({
      success: true,
      message: 'Course note added',
      data: { note },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/courses/:courseId/notes/:noteId
 */
async function updateCourseNote(req, res, next) {
  try {
    const existing = await CourseNote.findOne({
      _id: req.params.noteId,
      courseId: req.params.courseId,
      organizationId: req.user.organizationId,
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Course note not found' });
    }

    const beforeData = {
      title: existing.title,
      url: existing.url,
      description: existing.description,
      isActive: existing.isActive,
    };

    if (req.body.title !== undefined) existing.title = req.body.title;
    if (req.body.url !== undefined) existing.url = req.body.url;
    if (req.body.description !== undefined) existing.description = req.body.description;
    if (req.body.displayOrder !== undefined) existing.displayOrder = req.body.displayOrder;
    if (req.body.isActive !== undefined) existing.isActive = req.body.isActive;

    await existing.save();

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'CourseNote',
      entityId: existing._id,
      description: `Updated note "${existing.title}"`,
      beforeData,
      afterData: {
        title: existing.title,
        url: existing.url,
        description: existing.description,
        isActive: existing.isActive,
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Course note updated',
      data: { note: existing },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/courses/:courseId/notes/:noteId
 */
async function deleteCourseNote(req, res, next) {
  try {
    const note = await CourseNote.findOneAndDelete({
      _id: req.params.noteId,
      courseId: req.params.courseId,
      organizationId: req.user.organizationId,
    });

    if (!note) {
      return res.status(404).json({ success: false, message: 'Course note not found' });
    }

    await logActivity({
      req,
      actionType: 'DELETE',
      module: 'CourseNote',
      entityId: note._id,
      description: `Removed note "${note.title}"`,
      beforeData: { title: note.title, url: note.url, courseId: note.courseId },
    });

    return res.status(200).json({ success: true, message: 'Course note removed' });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/courses/:courseId/notes/reorder
 */
async function reorderCourseNotes(req, res, next) {
  try {
    const { orderedIds } = req.body;
    await Promise.all(
      orderedIds.map((id, index) =>
        CourseNote.updateOne(
          { _id: id, courseId: req.params.courseId, organizationId: req.user.organizationId },
          { $set: { displayOrder: index } }
        )
      )
    );

    const notes = await CourseNote.find({
      organizationId: req.user.organizationId,
      courseId: req.params.courseId,
    })
      .sort({ displayOrder: 1, createdAt: 1 })
      .lean();

    await logActivity({
      req,
      actionType: 'REORDER',
      module: 'CourseNote',
      entityId: req.params.courseId,
      description: `Reordered ${orderedIds.length} course notes`,
    });

    return res.status(200).json({ success: true, message: 'Notes reordered', data: { notes } });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listCourseTools,
  createCourseTool,
  updateCourseTool,
  deleteCourseTool,
  reorderCourseTools,
  listCourseNotes,
  createCourseNote,
  updateCourseNote,
  deleteCourseNote,
  reorderCourseNotes,
};
