const express = require('express');
const {
  createCourse,
  listCourses,
  getCourseById,
  updateCourse,
  updateCourseStatus,
} = require('../controllers/course.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const validate = require('../middleware/validate.middleware');
const {
  createCourseSchema,
  updateCourseSchema,
  updateCourseStatusSchema,
} = require('../validators/course.validator');

const router = express.Router();

// All course routes require an authenticated Super Admin
router.use(protect, authorizeRoles('super_admin'));

router.post('/', validate(createCourseSchema), createCourse);
router.get('/', listCourses);
router.get('/:id', getCourseById);
router.patch('/:id', validate(updateCourseSchema), updateCourse);
router.patch('/:id/status', validate(updateCourseStatusSchema), updateCourseStatus);

module.exports = router;
