const express = require('express');
const {
  listCertificates,
  getCertificateEligibility,
  requestCertificate,
  decideCertificate,
  downloadCertificatePdf,
} = require('../controllers/certificate.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

router.use(protect, authorizeRoles('super_admin'));

router.get('/', listCertificates);
router.get('/eligibility', getCertificateEligibility);
router.post('/request', requestCertificate);
router.patch('/:id/decision', decideCertificate);
router.get('/:id/pdf', downloadCertificatePdf);

module.exports = router;
