const express = require('express');
const {
  getAllBlogs,
  getSingleBlog,
  createBlog,
  updateBlog,
  deleteBlog,
  likeBlog,
  unlikeBlog,
} = require('../controllers/blogController');
const { protect, optionalAuth } = require('../middleware/authMiddleware');
const { uploadBlogImage } = require('../middleware/uploadMiddleware');
const { sanitizeInput } = require('../middleware/securityMiddleware');
const { validate, validateObjectId } = require('../middleware/validationMiddleware');
const {
  createBlogSchema,
  updateBlogSchema,
  listBlogsQuerySchema,
} = require('../validators/blogValidator');
const { blogCommentRouter } = require('./commentRoutes');

const router = express.Router();

// Nested comment routes: /api/blogs/:blogId/comments
router.use('/:blogId/comments', blogCommentRouter);

// Public listing & detail routes (with optional auth to populate isLiked)
router.get('/', optionalAuth, validate(listBlogsQuerySchema, 'query'), getAllBlogs);
router.get('/:id', optionalAuth, validateObjectId('id'), getSingleBlog);

// Authenticated blog management routes (sanitizeInput runs after Multer parses multipart fields)
router.post('/', protect, uploadBlogImage, sanitizeInput, validate(createBlogSchema), createBlog);
router.put(
  '/:id',
  protect,
  validateObjectId('id'),
  uploadBlogImage,
  sanitizeInput,
  validate(updateBlogSchema),
  updateBlog
);
router.delete('/:id', protect, validateObjectId('id'), deleteBlog);

// Like & unlike routes
router.post('/:id/like', protect, validateObjectId('id'), likeBlog);
router.post('/:id/unlike', protect, validateObjectId('id'), unlikeBlog);
router.delete('/:id/like', protect, validateObjectId('id'), unlikeBlog);

module.exports = router;
