const express = require('express');
const {
  getLocationSettings,
  updateLocationSettings,
} = require('../controllers/organization.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const validate = require('../middleware/validate.middleware');
const { updateLocationSchema } = require('../validators/organization.validator');

const router = express.Router();

router.use(protect, authorizeRoles('super_admin'));

router.get('/location', getLocationSettings);
router.patch('/location', validate(updateLocationSchema), updateLocationSettings);

module.exports = router;
