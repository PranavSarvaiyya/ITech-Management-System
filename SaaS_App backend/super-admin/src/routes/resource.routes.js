const express = require('express');
const {
  listResources,
  createResource,
  updateResource,
  deleteResource,
  streamResourceFile,
} = require('../controllers/resource.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const { uploadSinglePdf } = require('../middleware/uploadPdf.middleware');

const router = express.Router();

router.use(protect, authorizeRoles('super_admin'));

router.get('/', listResources);
router.post('/', uploadSinglePdf('pdf'), createResource);
router.get('/:id/file', streamResourceFile);
router.patch('/:id', uploadSinglePdf('pdf'), updateResource);
router.delete('/:id', deleteResource);

module.exports = router;
