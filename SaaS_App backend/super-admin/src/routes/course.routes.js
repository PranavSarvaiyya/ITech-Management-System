const express = require('express');
const {
  createCourse,
  listCourses,
  getCourseById,
  updateCourse,
  updateCourseStatus,
} = require('../controllers/course.controller');
const {
  listCourseTools,
  createCourseTool,
  updateCourseTool,
  deleteCourseTool,
  reorderCourseTools,
  listCourseNotes,
  createCourseNote,
  updateCourseNote,
  deleteCourseNote,
  reorderCourseNotes,
} = require('../controllers/courseExtras.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const validate = require('../middleware/validate.middleware');
const {
  createCourseSchema,
  updateCourseSchema,
  updateCourseStatusSchema,
} = require('../validators/course.validator');
const {
  createToolSchema,
  updateToolSchema,
  createNoteSchema,
  updateNoteSchema,
  reorderSchema,
} = require('../validators/syllabus.validator');

const router = express.Router();

// All course routes require an authenticated Super Admin
router.use(protect, authorizeRoles('super_admin'));

router.post('/', validate(createCourseSchema), createCourse);
router.get('/', listCourses);
router.get('/:id', getCourseById);
router.patch('/:id', validate(updateCourseSchema), updateCourse);
router.patch('/:id/status', validate(updateCourseStatusSchema), updateCourseStatus);

// Course Tools & Technologies
router.get('/:courseId/tools', listCourseTools);
router.post('/:courseId/tools', validate(createToolSchema), createCourseTool);
router.patch('/:courseId/tools/reorder', validate(reorderSchema), reorderCourseTools);
router.patch('/:courseId/tools/:toolId', validate(updateToolSchema), updateCourseTool);
router.delete('/:courseId/tools/:toolId', deleteCourseTool);

// Course Notes Links
router.get('/:courseId/notes', listCourseNotes);
router.post('/:courseId/notes', validate(createNoteSchema), createCourseNote);
router.patch('/:courseId/notes/reorder', validate(reorderSchema), reorderCourseNotes);
router.patch('/:courseId/notes/:noteId', validate(updateNoteSchema), updateCourseNote);
router.delete('/:courseId/notes/:noteId', deleteCourseNote);

module.exports = router;
