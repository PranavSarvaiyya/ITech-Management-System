const express = require('express');
const {
  listFeeAllocations,
  upsertFeeAllocation,
  deleteFeeAllocation,
  getStudentCourseAccess,
  recordVerifiedPayment,
  listStudentFees,
  reviseStudentFee,
  listFeeRequests,
  decideFeeRequest,
  listReceipts,
  getReceiptById,
  downloadReceiptPdf,
} = require('../controllers/fee.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

router.use(protect, authorizeRoles('super_admin'));

router.get('/allocations', listFeeAllocations);
router.put('/allocations', upsertFeeAllocation);
router.delete('/allocations/:id', deleteFeeAllocation);
router.get('/student-access', getStudentCourseAccess);
router.post('/payments', recordVerifiedPayment);
router.get('/students', listStudentFees);
router.patch('/student-fee', reviseStudentFee);
router.get('/requests', listFeeRequests);
router.patch('/requests/:id/decision', decideFeeRequest);
router.get('/receipts', listReceipts);
router.get('/receipts/:id', getReceiptById);
router.get('/receipts/:id/pdf', downloadReceiptPdf);

module.exports = router;
