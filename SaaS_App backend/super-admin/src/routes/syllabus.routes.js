const express = require('express');
const {
  listSyllabus,
  createTopic,
  updateTopic,
  deleteTopic,
  reorderTopics,
  createChapter,
  updateChapter,
  deleteChapter,
  reorderChapters,
} = require('../controllers/syllabus.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const validate = require('../middleware/validate.middleware');
const {
  createTopicSchema,
  updateTopicSchema,
  createChapterSchema,
  updateChapterSchema,
  reorderSchema,
} = require('../validators/syllabus.validator');

const router = express.Router();

router.use(protect, authorizeRoles('super_admin'));

router.get('/', listSyllabus);

router.post('/topics', validate(createTopicSchema), createTopic);
router.patch('/topics/reorder', validate(reorderSchema), reorderTopics);
router.patch('/topics/:id', validate(updateTopicSchema), updateTopic);
router.delete('/topics/:id', deleteTopic);

router.post('/chapters', validate(createChapterSchema), createChapter);
router.patch('/chapters/reorder', validate(reorderSchema), reorderChapters);
router.patch('/chapters/:id', validate(updateChapterSchema), updateChapter);
router.delete('/chapters/:id', deleteChapter);

module.exports = router;
