const Course = require('../models/Course');
const Topic = require('../models/Topic');
const Chapter = require('../models/Chapter');
const TopicStaffAssignment = require('../models/TopicStaffAssignment');
const StudentTopicProgress = require('../models/StudentTopicProgress');
const { logActivity } = require('../utils/activityLogger');

/**
 * GET /api/syllabus?courseId=...
 * Return topics with nested chapters for a course (or all courses in org).
 */
async function listSyllabus(req, res, next) {
  try {
    const filter = { organizationId: req.user.organizationId };
    if (req.query.courseId) {
      filter.courseId = req.query.courseId;
    }

    const [topics, chapters] = await Promise.all([
      Topic.find(filter).sort({ displayOrder: 1, createdAt: 1 }).lean(),
      Chapter.find(filter).sort({ displayOrder: 1, createdAt: 1 }).lean(),
    ]);

    const chaptersByTopic = new Map();
    for (const ch of chapters) {
      const key = String(ch.topicId);
      if (!chaptersByTopic.has(key)) chaptersByTopic.set(key, []);
      chaptersByTopic.get(key).push(ch);
    }

    const enrichedTopics = topics.map((topic) => ({
      ...topic,
      chapters: chaptersByTopic.get(String(topic._id)) || [],
    }));

    return res.status(200).json({
      success: true,
      data: { topics: enrichedTopics },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/syllabus/topics
 */
async function createTopic(req, res, next) {
  try {
    const { courseId, name, description, imageUrl, displayOrder } = req.body;
    const course = await Course.findOne({ _id: courseId, organizationId: req.user.organizationId }).lean();
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    const existingCount = await Topic.countDocuments({
      organizationId: req.user.organizationId,
      courseId,
    });

    const topic = await Topic.create({
      organizationId: req.user.organizationId,
      courseId,
      name,
      description: description || '',
      imageUrl: imageUrl || '',
      displayOrder: displayOrder ?? existingCount,
    });

    await logActivity({
      req,
      actionType: 'CREATE',
      module: 'Topic',
      entityId: topic._id,
      description: `Created topic "${topic.name}" under course "${course.title}"`,
      afterData: { courseId, name: topic.name, description: topic.description },
    });

    return res.status(201).json({
      success: true,
      message: 'Topic created',
      data: { topic: { ...topic.toObject(), chapters: [] } },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/syllabus/topics/:id
 */
async function updateTopic(req, res, next) {
  try {
    const topic = await Topic.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });

    if (!topic) {
      return res.status(404).json({ success: false, message: 'Topic not found' });
    }

    const beforeData = {
      name: topic.name,
      description: topic.description,
      displayOrder: topic.displayOrder,
      isActive: topic.isActive,
    };

    if (req.body.name !== undefined) topic.name = req.body.name;
    if (req.body.description !== undefined) topic.description = req.body.description;
    if (req.body.imageUrl !== undefined) topic.imageUrl = req.body.imageUrl;
    if (req.body.displayOrder !== undefined) topic.displayOrder = req.body.displayOrder;
    if (req.body.isActive !== undefined) topic.isActive = req.body.isActive;

    await topic.save();

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'Topic',
      entityId: topic._id,
      description: `Updated topic "${topic.name}"`,
      beforeData,
      afterData: {
        name: topic.name,
        description: topic.description,
        displayOrder: topic.displayOrder,
        isActive: topic.isActive,
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Topic updated',
      data: { topic },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/syllabus/topics/:id
 * Blocks deletion if assignments or student progress already exist unless ?force=true; recommends archiving instead.
 */
async function deleteTopic(req, res, next) {
  try {
    const topic = await Topic.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });

    if (!topic) {
      return res.status(404).json({ success: false, message: 'Topic not found' });
    }

    const [hasProgress, hasAssignments] = await Promise.all([
      StudentTopicProgress.exists({ organizationId: req.user.organizationId, topicId: topic._id }),
      TopicStaffAssignment.exists({ organizationId: req.user.organizationId, topicId: topic._id }),
    ]);

    if ((hasProgress || hasAssignments) && req.query.force !== 'true') {
      return res.status(409).json({
        success: false,
        message:
          'This topic already has linked staff assignments or student progress. Deactivate/archive it instead to preserve historical records.',
      });
    }

    await Chapter.deleteMany({ organizationId: req.user.organizationId, topicId: topic._id });
    await topic.deleteOne();

    await logActivity({
      req,
      actionType: 'DELETE',
      module: 'Topic',
      entityId: topic._id,
      description: `Deleted topic "${topic.name}"`,
      beforeData: { name: topic.name, courseId: topic.courseId },
    });

    return res.status(200).json({ success: true, message: 'Topic deleted' });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/syllabus/topics/reorder
 */
async function reorderTopics(req, res, next) {
  try {
    const { orderedIds } = req.body;
    await Promise.all(
      orderedIds.map((id, index) =>
        Topic.updateOne(
          { _id: id, organizationId: req.user.organizationId },
          { $set: { displayOrder: index } }
        )
      )
    );

    await logActivity({
      req,
      actionType: 'REORDER',
      module: 'Topic',
      description: `Reordered ${orderedIds.length} topics`,
    });

    return res.status(200).json({ success: true, message: 'Topics reordered' });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/syllabus/chapters
 */
async function createChapter(req, res, next) {
  try {
    const { topicId, name, description, displayOrder } = req.body;
    const topic = await Topic.findOne({ _id: topicId, organizationId: req.user.organizationId }).lean();
    if (!topic) {
      return res.status(404).json({ success: false, message: 'Topic not found' });
    }

    const existingCount = await Chapter.countDocuments({
      organizationId: req.user.organizationId,
      topicId,
    });

    const chapter = await Chapter.create({
      organizationId: req.user.organizationId,
      courseId: topic.courseId,
      topicId,
      name,
      description: description || '',
      displayOrder: displayOrder ?? existingCount,
    });

    await logActivity({
      req,
      actionType: 'CREATE',
      module: 'Chapter',
      entityId: chapter._id,
      description: `Added chapter "${chapter.name}" to topic "${topic.name}"`,
      afterData: { topicId, name: chapter.name, description: chapter.description },
    });

    return res.status(201).json({
      success: true,
      message: 'Chapter created',
      data: { chapter },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/syllabus/chapters/:id
 */
async function updateChapter(req, res, next) {
  try {
    const chapter = await Chapter.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });

    if (!chapter) {
      return res.status(404).json({ success: false, message: 'Chapter not found' });
    }

    const beforeData = {
      name: chapter.name,
      description: chapter.description,
      displayOrder: chapter.displayOrder,
      isActive: chapter.isActive,
    };

    if (req.body.name !== undefined) chapter.name = req.body.name;
    if (req.body.description !== undefined) chapter.description = req.body.description;
    if (req.body.displayOrder !== undefined) chapter.displayOrder = req.body.displayOrder;
    if (req.body.isActive !== undefined) chapter.isActive = req.body.isActive;

    await chapter.save();

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'Chapter',
      entityId: chapter._id,
      description: `Updated chapter "${chapter.name}"`,
      beforeData,
      afterData: {
        name: chapter.name,
        description: chapter.description,
        displayOrder: chapter.displayOrder,
        isActive: chapter.isActive,
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Chapter updated',
      data: { chapter },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/syllabus/chapters/:id
 */
async function deleteChapter(req, res, next) {
  try {
    const chapter = await Chapter.findOneAndDelete({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });

    if (!chapter) {
      return res.status(404).json({ success: false, message: 'Chapter not found' });
    }

    await logActivity({
      req,
      actionType: 'DELETE',
      module: 'Chapter',
      entityId: chapter._id,
      description: `Deleted chapter "${chapter.name}"`,
      beforeData: { name: chapter.name, topicId: chapter.topicId },
    });

    return res.status(200).json({ success: true, message: 'Chapter deleted' });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/syllabus/chapters/reorder
 */
async function reorderChapters(req, res, next) {
  try {
    const { orderedIds } = req.body;
    await Promise.all(
      orderedIds.map((id, index) =>
        Chapter.updateOne(
          { _id: id, organizationId: req.user.organizationId },
          { $set: { displayOrder: index } }
        )
      )
    );

    await logActivity({
      req,
      actionType: 'REORDER',
      module: 'Chapter',
      description: `Reordered ${orderedIds.length} chapters`,
    });

    return res.status(200).json({ success: true, message: 'Chapters reordered' });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listSyllabus,
  createTopic,
  updateTopic,
  deleteTopic,
  reorderTopics,
  createChapter,
  updateChapter,
  deleteChapter,
  reorderChapters,
};
