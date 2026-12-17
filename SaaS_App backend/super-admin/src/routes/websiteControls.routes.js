const express = require('express');
const {
  listBanners,
  createBanner,
  updateBanner,
  reorderBanners,
  deleteBanner,
  listInternships,
  createInternship,
  updateInternship,
  deleteInternship,
  listApplications,
  updateApplicationStatus,
  listSitePages,
  upsertSitePage,
} = require('../controllers/websiteControls.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const { uploadSingleImage } = require('../middleware/uploadImage.middleware');
const { uploadInternshipMedia } = require('../middleware/uploadInternshipMedia.middleware');

const router = express.Router();

router.use(protect, authorizeRoles('super_admin'));

// Banners & Offers
router.get('/banners', listBanners);
router.post('/banners', uploadSingleImage('image'), createBanner);
router.patch('/banners/reorder', reorderBanners);
router.patch('/banners/:id', uploadSingleImage('image'), updateBanner);
router.delete('/banners/:id', deleteBanner);

// Internships & Applications
router.get('/internships', listInternships);
router.post('/internships', uploadInternshipMedia, createInternship);
router.patch('/internships/:id', uploadInternshipMedia, updateInternship);
router.delete('/internships/:id', deleteInternship);

router.get('/applications', listApplications);
router.patch('/applications/:id', updateApplicationStatus);

// Site Pages
router.get('/pages', listSitePages);
router.put('/pages', upsertSitePage);

module.exports = router;
