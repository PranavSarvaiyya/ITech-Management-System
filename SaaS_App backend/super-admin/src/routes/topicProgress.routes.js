const express = require('express');
const {
  listStudentTopicProgress,
  syncSyllabusProgress,
  updateTopicProgress,
} = require('../controllers/topicProgress.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const validate = require('../middleware/validate.middleware');
const {
  syncTopicProgressSchema,
  updateTopicProgressSchema,
} = require('../validators/topicWorkflow.validator');

const router = express.Router();

router.use(protect, authorizeRoles('super_admin'));

router.get('/', listStudentTopicProgress);
router.post('/sync', validate(syncTopicProgressSchema), syncSyllabusProgress);
router.patch('/', validate(updateTopicProgressSchema), updateTopicProgress);

module.exports = router;
