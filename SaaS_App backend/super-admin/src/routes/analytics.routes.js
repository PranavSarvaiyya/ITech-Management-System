const express = require('express');
const {
  getOverview,
  getDailyAttendance,
  getStudentReport,
  getStaffReport,
} = require('../controllers/analytics.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

// All analytics routes require an authenticated Super Admin
router.use(protect, authorizeRoles('super_admin'));

router.get('/overview', getOverview);
router.get('/attendance', getDailyAttendance);
router.get('/student-report', getStudentReport);
router.get('/staff-report', getStaffReport);

module.exports = router;
