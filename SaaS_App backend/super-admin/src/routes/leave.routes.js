const express = require('express');
const {
  listLeaves,
  getLeaveById,
  decideLeave,
} = require('../controllers/leave.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const validate = require('../middleware/validate.middleware');
const { decideLeaveSchema } = require('../validators/leave.validator');

const router = express.Router();

// All leave review routes require an authenticated Super Admin
router.use(protect, authorizeRoles('super_admin'));

router.get('/', listLeaves);
router.get('/:id', getLeaveById);
router.patch('/:id/decision', validate(decideLeaveSchema), decideLeave);

module.exports = router;
