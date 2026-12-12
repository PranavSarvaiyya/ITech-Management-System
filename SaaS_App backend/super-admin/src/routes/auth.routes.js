const express = require('express');
const {
  login,
  registerOrganization,
  registerAdmin,
  getMe,
} = require('../controllers/auth.controller');
const validate = require('../middleware/validate.middleware');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const {
  loginSchema,
  registerOrganizationSchema,
  registerAdminSchema,
} = require('../validators/auth.validator');

const router = express.Router();

router.post('/login', validate(loginSchema), login);
router.post('/register-organization', validate(registerOrganizationSchema), registerOrganization);
router.post(
  '/register-admin',
  protect,
  authorizeRoles('super_admin'),
  validate(registerAdminSchema),
  registerAdmin
);
router.get('/me', protect, getMe);

module.exports = router;
