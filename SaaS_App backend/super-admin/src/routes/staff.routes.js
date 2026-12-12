const express = require('express');
const {
  createStaff,
  listStaff,
  getStaffById,
  updateStaff,
  updateStaffStatus,
} = require('../controllers/staff.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const validate = require('../middleware/validate.middleware');
const {
  createStaffSchema,
  updateStaffSchema,
  updateStaffStatusSchema,
} = require('../validators/staff.validator');

const router = express.Router();

// All staff management routes require an authenticated Super Admin
router.use(protect, authorizeRoles('super_admin'));

router.post('/', validate(createStaffSchema), createStaff);
router.get('/', listStaff);
router.get('/:id', getStaffById);
router.patch('/:id', validate(updateStaffSchema), updateStaff);
router.patch('/:id/status', validate(updateStaffStatusSchema), updateStaffStatus);

module.exports = router;
