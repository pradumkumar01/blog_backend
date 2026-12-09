const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const AppError = require('./AppError');
const { uploadToCloudinary, deleteFromCloudinary } = require('../config/cloudinary');

const UPLOADS_DIR = path.resolve(__dirname, '..', 'uploads');

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

/**
 * Verifies file magic bytes match an allowed image format (JPEG, PNG, WebP).
 * Prevents MIME-type spoofing.
 */
const hasValidImageSignature = (buffer, mimetype) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;

  if (mimetype === 'image/jpeg' || mimetype === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimetype === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimetype === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
};

/**
 * Saves an uploaded image buffer using the configured storage provider ('local' or 'cloudinary').
 * @param {Express.Multer.File} file
 * @returns {Promise<{ url: string, publicId: string }>}
 */
const saveBlogImage = async (file) => {
  if (!file) return { url: '', publicId: '' };

  if (!hasValidImageSignature(file.buffer, file.mimetype)) {
    throw new AppError('Validation failed', 400, [
      { field: 'image', message: 'Invalid or corrupted image file signature' },
    ]);
  }

  const provider = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();
  const uniqueName = `blog-${Date.now()}-${crypto.randomUUID()}`;
  const ext = MIME_TO_EXT[file.mimetype] || '.jpg';

  if (provider === 'cloudinary') {
    return uploadToCloudinary(file.buffer, uniqueName);
  }

  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  const filename = `${uniqueName}${ext}`;
  const targetPath = path.join(UPLOADS_DIR, filename);
  await fs.writeFile(targetPath, file.buffer);

  return {
    url: `/uploads/${filename}`,
    publicId: filename,
  };
};

/**
 * Deletes a previously stored blog image from the active storage provider.
 * @param {string} publicId
 */
const deleteBlogImage = async (publicId) => {
  if (!publicId) return;

  const provider = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();
  if (provider === 'cloudinary') {
    await deleteFromCloudinary(publicId);
    return;
  }

  // Only allow deleting files directly inside UPLOADS_DIR (prevents path traversal).
  const safeName = path.basename(publicId);
  const targetPath = path.join(UPLOADS_DIR, safeName);
  try {
    await fs.unlink(targetPath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      throw err;
    }
  }
};

module.exports = {
  UPLOADS_DIR,
  saveBlogImage,
  deleteBlogImage,
};
