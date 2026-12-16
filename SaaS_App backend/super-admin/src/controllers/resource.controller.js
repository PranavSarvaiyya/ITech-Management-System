const mongoose = require('mongoose');
const Topic = require('../models/Topic');
const Chapter = require('../models/Chapter');
const TopicResource = require('../models/TopicResource');
const ChapterNote = require('../models/ChapterNote');
const {
  uploadBufferToGridFS,
  openGridFSDownloadStream,
  deleteGridFSFile,
} = require('../utils/gridfs');
const { logActivity } = require('../utils/activityLogger');

function isValidId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

async function verifyTopicAndChapter(organizationId, courseId, topicId, chapterId = null) {
  if (!isValidId(courseId) || !isValidId(topicId)) {
    return { valid: false, message: 'Invalid courseId or topicId' };
  }

  const topic = await Topic.findOne({ _id: topicId, courseId, organizationId }).lean();
  if (!topic) {
    return { valid: false, message: 'Topic not found for this course' };
  }

  if (chapterId) {
    if (!isValidId(chapterId)) {
      return { valid: false, message: 'Invalid chapterId' };
    }
    const chapter = await Chapter.findOne({ _id: chapterId, topicId, organizationId }).lean();
    if (!chapter) {
      return { valid: false, message: 'Chapter not found for this topic' };
    }
  }

  return { valid: true };
}

function streamGridFsResponse(res, next, gridFsFileId, fileName, download = false) {
  const safeName = (fileName || 'document.pdf').replace(/["\r\n]/g, '');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${download ? 'attachment' : 'inline'}; filename="${safeName}"`
  );

  const stream = openGridFSDownloadStream(gridFsFileId);
  stream.on('error', (err) => {
    if (/FileNotFound/i.test(err.message)) {
      return res.status(404).json({ success: false, message: 'PDF file not found in storage' });
    }
    return next(err);
  });
  stream.pipe(res);
}

/**
 * GET /api/resources?courseId=...&topicId=...&chapterId=...
 */
async function listResources(req, res, next) {
  try {
    const filter = { organizationId: req.user.organizationId };
    if (req.query.courseId) filter.courseId = req.query.courseId;
    if (req.query.topicId) filter.topicId = req.query.topicId;
    if (req.query.chapterId === 'null') {
      filter.chapterId = null;
    } else if (req.query.chapterId) {
      filter.chapterId = req.query.chapterId;
    }
    if (req.query.includeArchived !== 'true') {
      filter.isActive = true;
    }

    const resources = await TopicResource.find(filter)
      .populate('uploadedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ success: true, data: { resources } });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/resources (multipart/form-data with field "pdf")
 */
async function createResource(req, res, next) {
  try {
    const { courseId, topicId, chapterId, title, description } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Title is required' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'PDF file is required' });
    }

    const check = await verifyTopicAndChapter(
      req.user.organizationId,
      courseId,
      topicId,
      chapterId || null
    );
    if (!check.valid) {
      return res.status(400).json({ success: false, message: check.message });
    }

    const gridFsFileId = await uploadBufferToGridFS(
      req.file.buffer,
      req.file.originalname,
      {
        organizationId: String(req.user.organizationId),
        courseId,
        topicId,
        chapterId: chapterId || null,
      }
    );

    const resource = await TopicResource.create({
      organizationId: req.user.organizationId,
      courseId,
      topicId,
      chapterId: chapterId || null,
      title: title.trim(),
      description: (description || '').trim(),
      fileName: req.file.originalname,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      gridFsFileId,
      uploadedBy: req.user.userId,
    });

    await logActivity({
      req,
      actionType: 'CREATE',
      module: 'TopicResource',
      entityId: resource._id,
      description: `Uploaded PDF "${resource.title}" (${resource.fileName})`,
      afterData: { title: resource.title, fileName: resource.fileName, topicId, chapterId: chapterId || null },
    });

    return res.status(201).json({
      success: true,
      message: 'PDF uploaded successfully',
      data: { resource },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/resources/:id (optional multipart "pdf" to replace file)
 */
async function updateResource(req, res, next) {
  try {
    const existing = await TopicResource.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Resource not found' });
    }

    if (req.body.title !== undefined) {
      if (!req.body.title.trim()) {
        return res.status(400).json({ success: false, message: 'Title cannot be empty' });
      }
      existing.title = req.body.title.trim();
    }
    if (req.body.description !== undefined) {
      existing.description = req.body.description.trim();
    }
    if (req.body.isActive !== undefined) {
      existing.isActive = req.body.isActive === true || req.body.isActive === 'true';
    }

    if (req.file) {
      const oldFileId = existing.gridFsFileId;
      const newFileId = await uploadBufferToGridFS(req.file.buffer, req.file.originalname, {
        organizationId: String(req.user.organizationId),
        courseId: String(existing.courseId),
        topicId: String(existing.topicId),
        chapterId: existing.chapterId ? String(existing.chapterId) : null,
      });
      existing.gridFsFileId = newFileId;
      existing.fileName = req.file.originalname;
      existing.mimeType = req.file.mimetype;
      existing.fileSize = req.file.size;
      existing.uploadedBy = req.user.userId;
      await deleteGridFSFile(oldFileId);
    }

    await existing.save();

    await logActivity({
      req,
      actionType: req.file ? 'REPLACE' : 'UPDATE',
      module: 'TopicResource',
      entityId: existing._id,
      description: `${req.file ? 'Replaced PDF' : 'Updated PDF details'} "${existing.title}"`,
    });

    return res.status(200).json({
      success: true,
      message: 'Resource updated',
      data: { resource: existing },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/resources/:id
 */
async function deleteResource(req, res, next) {
  try {
    const existing = await TopicResource.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Resource not found' });
    }

    if (req.query.force === 'true') {
      await deleteGridFSFile(existing.gridFsFileId);
      await existing.deleteOne();
    } else {
      existing.isActive = false;
      await existing.save();
    }

    await logActivity({
      req,
      actionType: 'DELETE',
      module: 'TopicResource',
      entityId: existing._id,
      description: `Removed PDF "${existing.title}"`,
    });

    return res.status(200).json({ success: true, message: 'PDF removed' });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/resources/:id/file?download=true
 */
async function streamResourceFile(req, res, next) {
  try {
    const resource = await TopicResource.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    }).lean();

    if (!resource) {
      return res.status(404).json({ success: false, message: 'PDF resource not found' });
    }

    return streamGridFsResponse(
      res,
      next,
      resource.gridFsFileId,
      resource.fileName,
      req.query.download === 'true'
    );
  } catch (error) {
    return next(error);
  }
}

// ---------------- CHAPTER-WISE NOTES ----------------

/**
 * GET /api/chapter-notes?courseId=...&topicId=...&chapterId=...
 */
async function listChapterNotes(req, res, next) {
  try {
    const filter = { organizationId: req.user.organizationId };
    if (req.query.courseId) filter.courseId = req.query.courseId;
    if (req.query.topicId) filter.topicId = req.query.topicId;
    if (req.query.chapterId) filter.chapterId = req.query.chapterId;
    if (req.query.includeArchived !== 'true') {
      filter.isActive = true;
    }

    const notes = await ChapterNote.find(filter)
      .populate('uploadedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ success: true, data: { notes } });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/chapter-notes (multipart/form-data with optional field "pdf")
 */
async function createChapterNote(req, res, next) {
  try {
    const { courseId, topicId, chapterId, title, description } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Note title is required' });
    }
    if (!chapterId) {
      return res.status(400).json({ success: false, message: 'chapterId is required' });
    }

    const check = await verifyTopicAndChapter(
      req.user.organizationId,
      courseId,
      topicId,
      chapterId
    );
    if (!check.valid) {
      return res.status(400).json({ success: false, message: check.message });
    }

    let gridFsFileId = null;
    if (req.file) {
      gridFsFileId = await uploadBufferToGridFS(req.file.buffer, req.file.originalname, {
        organizationId: String(req.user.organizationId),
        courseId,
        topicId,
        chapterId,
        type: 'chapter-note',
      });
    }

    const note = await ChapterNote.create({
      organizationId: req.user.organizationId,
      courseId,
      topicId,
      chapterId,
      title: title.trim(),
      description: (description || '').trim(),
      fileName: req.file ? req.file.originalname : '',
      mimeType: req.file ? req.file.mimetype : '',
      fileSize: req.file ? req.file.size : 0,
      gridFsFileId,
      uploadedBy: req.user.userId,
    });

    await logActivity({
      req,
      actionType: 'CREATE',
      module: 'ChapterNote',
      entityId: note._id,
      description: `Added chapter note "${note.title}"`,
      afterData: { title: note.title, chapterId, hasPdf: Boolean(gridFsFileId) },
    });

    return res.status(201).json({
      success: true,
      message: 'Chapter note added',
      data: { note },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/chapter-notes/:id
 */
async function updateChapterNote(req, res, next) {
  try {
    const existing = await ChapterNote.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Chapter note not found' });
    }

    if (req.body.title !== undefined) {
      if (!req.body.title.trim()) {
        return res.status(400).json({ success: false, message: 'Note title cannot be empty' });
      }
      existing.title = req.body.title.trim();
    }
    if (req.body.description !== undefined) {
      existing.description = req.body.description.trim();
    }
    if (req.body.isActive !== undefined) {
      existing.isActive = req.body.isActive === true || req.body.isActive === 'true';
    }

    if (req.file) {
      const oldFileId = existing.gridFsFileId;
      const newFileId = await uploadBufferToGridFS(req.file.buffer, req.file.originalname, {
        organizationId: String(req.user.organizationId),
        courseId: String(existing.courseId),
        topicId: String(existing.topicId),
        chapterId: String(existing.chapterId),
        type: 'chapter-note',
      });
      existing.gridFsFileId = newFileId;
      existing.fileName = req.file.originalname;
      existing.mimeType = req.file.mimetype;
      existing.fileSize = req.file.size;
      existing.uploadedBy = req.user.userId;
      await deleteGridFSFile(oldFileId);
    }

    await existing.save();

    await logActivity({
      req,
      actionType: req.file ? 'REPLACE' : 'UPDATE',
      module: 'ChapterNote',
      entityId: existing._id,
      description: `Updated chapter note "${existing.title}"`,
    });

    return res.status(200).json({
      success: true,
      message: 'Chapter note updated',
      data: { note: existing },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/chapter-notes/:id
 */
async function deleteChapterNote(req, res, next) {
  try {
    const existing = await ChapterNote.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Chapter note not found' });
    }

    if (req.query.force === 'true') {
      await deleteGridFSFile(existing.gridFsFileId);
      await existing.deleteOne();
    } else {
      existing.isActive = false;
      await existing.save();
    }

    await logActivity({
      req,
      actionType: 'DELETE',
      module: 'ChapterNote',
      entityId: existing._id,
      description: `Removed chapter note "${existing.title}"`,
    });

    return res.status(200).json({ success: true, message: 'Chapter note removed' });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/chapter-notes/:id/file?download=true
 */
async function streamChapterNoteFile(req, res, next) {
  try {
    const note = await ChapterNote.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    }).lean();

    if (!note || !note.gridFsFileId) {
      return res.status(404).json({ success: false, message: 'PDF attachment not found for this note' });
    }

    return streamGridFsResponse(
      res,
      next,
      note.gridFsFileId,
      note.fileName,
      req.query.download === 'true'
    );
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listResources,
  createResource,
  updateResource,
  deleteResource,
  streamResourceFile,
  listChapterNotes,
  createChapterNote,
  updateChapterNote,
  deleteChapterNote,
  streamChapterNoteFile,
};
