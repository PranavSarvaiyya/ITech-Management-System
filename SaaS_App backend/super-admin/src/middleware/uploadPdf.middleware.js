const multer = require('multer');

const MAX_PDF_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PDF_SIZE_BYTES,
  },
  fileFilter(req, file, cb) {
    const isPdfMime = file.mimetype === 'application/pdf';
    const isPdfExt = /\.pdf$/i.test(file.originalname || '');
    if (!isPdfMime || !isPdfExt) {
      return cb(new Error('Only PDF files (.pdf) are allowed'));
    }
    return cb(null, true);
  },
});

/**
 * Middleware wrapper to enforce PDF type, 20MB limit, and %PDF- magic bytes.
 */
function uploadSinglePdf(fieldName = 'pdf') {
  const handler = upload.single(fieldName);
  return (req, res, next) => {
    handler(req, res, (err) => {
      if (err) {
        const message =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'PDF file size must be 20 MB or smaller'
            : err.message || 'Invalid PDF upload';
        return res.status(400).json({ success: false, message });
      }

      if (req.file) {
        const header = req.file.buffer.subarray(0, 5).toString('utf8');
        if (header !== '%PDF-') {
          return res.status(400).json({
            success: false,
            message: 'Invalid file content: uploaded file is not a valid PDF',
          });
        }
      }

      return next();
    });
  };
}

module.exports = { uploadSinglePdf, MAX_PDF_SIZE_BYTES };
