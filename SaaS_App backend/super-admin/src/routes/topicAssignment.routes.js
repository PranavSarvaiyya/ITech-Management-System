const express = require('express');
const {
  assignStaffToTopic,
  listTopicAssignments,
  updateTopicAssignmentStatus,
} = require('../controllers/topicAssignment.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const validate = require('../middleware/validate.middleware');
const {
  assignTopicStaffSchema,
  updateTopicAssignmentStatusSchema,
} = require('../validators/topicWorkflow.validator');

const router = express.Router();

router.use(protect, authorizeRoles('super_admin'));

router.get('/', listTopicAssignments);
router.post('/', validate(assignTopicStaffSchema), assignStaffToTopic);
router.patch('/:id/status', validate(updateTopicAssignmentStatusSchema), updateTopicAssignmentStatus);

module.exports = router;
