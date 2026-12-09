const path = require('path');
const multer = require('multer');
const AppError = require('../utils/AppError');

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const getMaxFileSizeBytes = () => {
  const mb = Number(process.env.MAX_FILE_SIZE_MB) || 5;
  return mb * 1024 * 1024;
};

const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
    return cb(
      new AppError('Validation failed', 400, [
        {
          field: 'image',
          message: 'Only JPG, JPEG, PNG, and WebP image files are allowed',
        },
      ])
    );
  }
  return cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: getMaxFileSizeBytes(),
    files: 1,
  },
});

const uploadBlogImage = upload.single('image');

module.exports = {
  uploadBlogImage,
  ALLOWED_MIME_TYPES,
};
