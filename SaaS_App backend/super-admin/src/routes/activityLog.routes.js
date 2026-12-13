const express = require('express');
const { listActivityLogs } = require('../controllers/activityLog.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

router.use(protect, authorizeRoles('super_admin'));

// Append-only: read-only endpoints for Super Admin UI (no edit/delete)
router.get('/', listActivityLogs);

module.exports = router;
