const multer = require('multer');

const MAX_IMAGE_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_BYTES,
  },
  fileFilter(req, file, cb) {
    if (file.fieldname === 'bannerImage' && !ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      return cb(new Error('Banner image must be JPG, PNG, WEBP, or GIF'));
    }
    return cb(null, true);
  },
});

function uploadInternshipMedia(req, res, next) {
  const handler = upload.fields([
    { name: 'bannerImage', maxCount: 1 },
    { name: 'attachmentFile', maxCount: 1 },
  ]);

  handler(req, res, (err) => {
    if (err) {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Uploaded file exceeds the 50 MB maximum limit'
          : err.message || 'Invalid file upload';
      return res.status(400).json({ success: false, message });
    }

    const bannerFile = req.files?.bannerImage?.[0];
    if (bannerFile && bannerFile.size > MAX_IMAGE_BYTES) {
      return res.status(400).json({
        success: false,
        message: 'Banner image size must be 20 MB or smaller',
      });
    }

    return next();
  });
}

module.exports = { uploadInternshipMedia, MAX_IMAGE_BYTES, MAX_FILE_BYTES };
