const express = require('express');
const {
  getPublicBanners,
  streamBannerImage,
  getPublicInternships,
  streamInternshipBanner,
  streamInternshipFile,
  applyToInternship,
  getPublicSitePage,
} = require('../controllers/websiteControls.controller');

const router = express.Router();

router.get('/banners', getPublicBanners);
router.get('/banners/:id/image', streamBannerImage);
router.get('/internships', getPublicInternships);
router.get('/internships/:id/banner', streamInternshipBanner);
router.get('/internships/:id/file', streamInternshipFile);
router.post('/internships/:id/apply', applyToInternship);
router.get('/pages/:slug', getPublicSitePage);

module.exports = router;
