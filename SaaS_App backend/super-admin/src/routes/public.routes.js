const express = require('express');
const {
  getPublicBanners,
  streamBannerImage,
  getPublicInternships,
  applyToInternship,
  getPublicSitePage,
} = require('../controllers/websiteControls.controller');

const router = express.Router();

router.get('/banners', getPublicBanners);
router.get('/banners/:id/image', streamBannerImage);
router.get('/internships', getPublicInternships);
router.post('/internships/:id/apply', applyToInternship);
router.get('/pages/:slug', getPublicSitePage);

module.exports = router;
