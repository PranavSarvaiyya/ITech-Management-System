const StudentProfile = require('../models/StudentProfile');
const Course = require('../models/Course');
const Topic = require('../models/Topic');
const Chapter = require('../models/Chapter');
const StudentTopicProgress = require('../models/StudentTopicProgress');
const { logActivity } = require('../utils/activityLogger');

/**
 * Ensure StudentTopicProgress records exist for all active topics of a student's enrolled course.
 */
async function ensureProgressRecordsForStudentCourse(organizationId, studentId, courseId) {
  const topics = await Topic.find({
    organizationId,
    courseId,
    isActive: true,
  })
    .sort({ displayOrder: 1, createdAt: 1 })
    .lean();

  if (topics.length === 0) return [];

  const existing = await StudentTopicProgress.find({
    organizationId,
    studentId,
    courseId,
  }).lean();

  const existingTopicIds = new Set(existing.map((e) => String(e.topicId)));
  const missingTopics = topics.filter((t) => !existingTopicIds.has(String(t._id)));

  if (missingTopics.length > 0) {
    await StudentTopicProgress.insertMany(
      missingTopics.map((t) => ({
        organizationId,
        studentId,
        courseId,
        topicId: t._id,
        status: 'not_started',
      })),
      { ordered: false }
    ).catch(() => null);
  }

  return StudentTopicProgress.find({
    organizationId,
    studentId,
    courseId,
  })
    .populate('topicId', 'name description displayOrder isActive')
    .populate('updatedBy', 'name email role')
    .lean();
}

/**
 * GET /api/topic-progress?studentId=...&courseId=...
 * Auto-syncs newly added syllabus topics for the student's course and returns progress list.
 */
async function listStudentTopicProgress(req, res, next) {
  try {
    const { studentId, courseId } = req.query;
    const organizationId = req.user.organizationId;

    if (!studentId) {
      return res.status(400).json({ success: false, message: 'studentId query parameter is required' });
    }

    const student = await StudentProfile.findOne({ _id: studentId, organizationId })
      .populate('userId', 'name email')
      .lean();

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }

    const targetCourseIds = courseId
      ? [courseId]
      : (student.courseIds || []).map((id) => String(id));

    const results = [];
    for (const cId of targetCourseIds) {
      const records = await ensureProgressRecordsForStudentCourse(organizationId, student._id, cId);
      results.push(...records);
    }

    results.sort((a, b) => (a.topicId?.displayOrder ?? 0) - (b.topicId?.displayOrder ?? 0));

    const chapters = await Chapter.find({
      organizationId,
      courseId: { $in: targetCourseIds },
      isActive: true,
    })
      .select('topicId name')
      .sort({ displayOrder: 1 })
      .lean();

    const chaptersByTopic = new Map();
    for (const ch of chapters) {
      const key = String(ch.topicId);
      if (!chaptersByTopic.has(key)) chaptersByTopic.set(key, []);
      chaptersByTopic.get(key).push(ch.name);
    }

    const enriched = results.map((r) => {
      const chNames = r.topicId ? chaptersByTopic.get(String(r.topicId._id)) || [] : [];
      return {
        ...r,
        chaptersCount: chNames.length,
        chapterNames: chNames,
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        student: {
          _id: student._id,
          name: student.userId?.name || '',
          email: student.userId?.email || '',
        },
        progress: enriched,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/topic-progress/sync
 * Sync newly added syllabus topics to enrolled student(s) for a course.
 */
async function syncSyllabusProgress(req, res, next) {
  try {
    const { studentId, courseId } = req.body;
    const organizationId = req.user.organizationId;

    const course = await Course.findOne({ _id: courseId, organizationId }).lean();
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    const studentFilter = { organizationId, courseIds: courseId };
    if (studentId) studentFilter._id = studentId;

    const students = await StudentProfile.find(studentFilter).select('_id').lean();

    for (const st of students) {
      await ensureProgressRecordsForStudentCourse(organizationId, st._id, courseId);
    }

    await logActivity({
      req,
      actionType: 'SYNC',
      module: 'StudentTopicProgress',
      entityId: courseId,
      description: `Synced syllabus topic progress for ${students.length} student(s) in "${course.title}"`,
    });

    return res.status(200).json({
      success: true,
      message: `Synced topic progress for ${students.length} student(s)`,
      data: { syncedStudentsCount: students.length },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/topic-progress
 * Update topic completion status (not_started | in_progress | completed) for a student + course + topic.
 */
async function updateTopicProgress(req, res, next) {
  try {
    const { studentId, courseId, topicId, status, remarks } = req.body;
    const organizationId = req.user.organizationId;

    const [student, topic] = await Promise.all([
      StudentProfile.findOne({ _id: studentId, organizationId }).populate('userId', 'name').lean(),
      Topic.findOne({ _id: topicId, courseId, organizationId }).lean(),
    ]);

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }
    if (!topic) {
      return res.status(404).json({ success: false, message: 'Topic not found for this course' });
    }

    let progress = await StudentTopicProgress.findOne({
      organizationId,
      studentId,
      courseId,
      topicId,
    });

    const beforeStatus = progress ? progress.status : 'not_started';
    const now = new Date();

    if (!progress) {
      progress = new StudentTopicProgress({
        organizationId,
        studentId,
        courseId,
        topicId,
      });
    }

    progress.status = status;
    progress.remarks = remarks ?? progress.remarks;
    progress.updatedBy = req.user.userId;

    if (status === 'in_progress' && !progress.startedAt) {
      progress.startedAt = now;
    }
    if (status === 'completed') {
      if (!progress.startedAt) progress.startedAt = now;
      progress.completedAt = now;
    } else if (status === 'not_started') {
      progress.completedAt = null;
    } else if (status === 'in_progress') {
      progress.completedAt = null;
    }

    progress.history.push({
      status,
      updatedBy: req.user.userId,
      remarks: remarks || '',
      changedAt: now,
    });

    await progress.save();

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'StudentTopicProgress',
      entityId: progress._id,
      description: `Marked topic "${topic.name}" as ${status} for ${student.userId?.name || 'student'}`,
      beforeData: { status: beforeStatus },
      afterData: { status: progress.status, completedAt: progress.completedAt },
    });

    const populated = await StudentTopicProgress.findById(progress._id)
      .populate('topicId', 'name description displayOrder')
      .populate('updatedBy', 'name email role')
      .lean();

    return res.status(200).json({
      success: true,
      message: 'Topic progress updated',
      data: { progress: populated },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listStudentTopicProgress,
  syncSyllabusProgress,
  updateTopicProgress,
};
