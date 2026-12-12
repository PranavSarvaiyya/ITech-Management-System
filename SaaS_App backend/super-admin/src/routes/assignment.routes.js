const express = require('express');
const {
  createAssignment,
  bulkCreateAssignments,
  listAssignments,
  getAssignmentById,
  updateAssignmentStatus,
} = require('../controllers/assignment.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const validate = require('../middleware/validate.middleware');
const {
  createAssignmentSchema,
  bulkCreateAssignmentSchema,
  updateAssignmentStatusSchema,
} = require('../validators/assignment.validator');

const router = express.Router();

// All assignment routes require an authenticated Super Admin
router.use(protect, authorizeRoles('super_admin'));

router.post('/', validate(createAssignmentSchema), createAssignment);
router.post('/bulk', validate(bulkCreateAssignmentSchema), bulkCreateAssignments);
router.get('/', listAssignments);
router.get('/:id', getAssignmentById);
router.patch('/:id/status', validate(updateAssignmentStatusSchema), updateAssignmentStatus);

module.exports = router;
