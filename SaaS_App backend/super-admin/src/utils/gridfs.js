const { Readable } = require('stream');
const mongoose = require('mongoose');

const BUCKET_NAME = 'pdfResources';

function getBucket() {
  if (!mongoose.connection?.db) {
    throw new Error('MongoDB connection is not initialized');
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: BUCKET_NAME,
  });
}

/**
 * Upload a Buffer to MongoDB GridFS and return the created file ObjectId.
 */
function uploadBufferToGridFS(buffer, filename, metadata = {}, contentType = 'application/pdf') {
  return new Promise((resolve, reject) => {
    const bucket = getBucket();
    const uploadStream = bucket.openUploadStream(filename, {
      contentType,
      metadata,
    });

    const readable = Readable.from(buffer);
    readable.on('error', reject);
    uploadStream.on('error', reject);
    uploadStream.on('finish', () => resolve(uploadStream.id));

    readable.pipe(uploadStream);
  });
}

/**
 * Open a readable download stream for a GridFS file by ObjectId.
 */
function openGridFSDownloadStream(fileId) {
  const bucket = getBucket();
  const objectId =
    typeof fileId === 'string' ? new mongoose.Types.ObjectId(fileId) : fileId;
  return bucket.openDownloadStream(objectId);
}

/**
 * Delete a file from GridFS safely (ignores missing-file errors).
 */
async function deleteGridFSFile(fileId) {
  if (!fileId) return;
  try {
    const bucket = getBucket();
    const objectId =
      typeof fileId === 'string' ? new mongoose.Types.ObjectId(fileId) : fileId;
    await bucket.delete(objectId);
  } catch (err) {
    if (!/FileNotFound/i.test(err.message)) {
      console.error('GridFS delete error:', err.message);
    }
  }
}

module.exports = {
  uploadBufferToGridFS,
  openGridFSDownloadStream,
  deleteGridFSFile,
};
