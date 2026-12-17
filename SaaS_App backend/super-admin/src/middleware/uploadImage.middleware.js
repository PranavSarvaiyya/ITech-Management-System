const multer = require('multer');

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
  },
  fileFilter(req, file, cb) {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, WEBP, or GIF images are allowed'));
    }
    return cb(null, true);
  },
});

function uploadSingleImage(fieldName = 'image') {
  const handler = upload.single(fieldName);
  return (req, res, next) => {
    handler(req, res, (err) => {
      if (err) {
        const message =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'Image file size must be 10 MB or smaller'
            : err.message || 'Invalid image upload';
        return res.status(400).json({ success: false, message });
      }
      return next();
    });
  };
}

module.exports = { uploadSingleImage, MAX_IMAGE_SIZE_BYTES };
