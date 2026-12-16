const express = require('express');
const {
  listChapterNotes,
  createChapterNote,
  updateChapterNote,
  deleteChapterNote,
  streamChapterNoteFile,
} = require('../controllers/resource.controller');
const protect = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const { uploadSinglePdf } = require('../middleware/uploadPdf.middleware');

const router = express.Router();

router.use(protect, authorizeRoles('super_admin'));

router.get('/', listChapterNotes);
router.post('/', uploadSinglePdf('pdf'), createChapterNote);
router.get('/:id/file', streamChapterNoteFile);
router.patch('/:id', uploadSinglePdf('pdf'), updateChapterNote);
router.delete('/:id', deleteChapterNote);

module.exports = router;
