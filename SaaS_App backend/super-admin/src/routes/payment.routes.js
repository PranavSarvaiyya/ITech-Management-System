const express = require('express');
const { listPayments, listOrders } = require('../controllers/payment.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

router.use(protect, authorizeRoles('super_admin'));

router.get('/', listPayments);
router.get('/orders', listOrders);

module.exports = router;
