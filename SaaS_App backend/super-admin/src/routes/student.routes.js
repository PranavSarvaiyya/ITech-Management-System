const express = require('express');
const {
  createStudent,
  listStudents,
  getStudentById,
  updateStudent,
  updateStudentStatus,
} = require('../controllers/student.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const validate = require('../middleware/validate.middleware');
const {
  createStudentSchema,
  updateStudentSchema,
  updateStudentStatusSchema,
} = require('../validators/student.validator');

const router = express.Router();

// All student management routes require an authenticated Super Admin
router.use(protect, authorizeRoles('super_admin'));

router.post('/', validate(createStudentSchema), createStudent);
router.get('/', listStudents);
router.get('/:id', getStudentById);
router.patch('/:id', validate(updateStudentSchema), updateStudent);
router.patch('/:id/status', validate(updateStudentStatusSchema), updateStudentStatus);

module.exports = router;
