const express = require('express');
const {
  listReferrals,
  generateReferralCode,
  updateReferralStatus,
} = require('../controllers/referral.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

router.use(protect, authorizeRoles('super_admin'));

router.get('/', listReferrals);
router.post('/generate', generateReferralCode);
router.patch('/:id/status', updateReferralStatus);

module.exports = router;
