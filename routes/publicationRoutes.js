const express = require('express');
const {
  listPublications,
  getPublicationBySlug,
  getPublicationCategories,
  createPublicationCategory,
  updatePublicationCategory,
  deletePublicationCategory,
  getPublicationStats,
} = require('../controllers/publicationController');
const { protect, optionalAuth, authorizeRoles } = require('../middleware/authMiddleware');
const { validateObjectId } = require('../middleware/validationMiddleware');

const router = express.Router();

router.get('/', listPublications);
router.get('/:slug', getPublicationBySlug);
router.get('/:slug/categories', optionalAuth, getPublicationCategories);
router.get('/:slug/stats', getPublicationStats);

// Admin category management routes
router.post(
  '/:slug/categories',
  protect,
  authorizeRoles('admin'),
  createPublicationCategory
);
router.put(
  '/:slug/categories/:categoryId',
  protect,
  authorizeRoles('admin'),
  validateObjectId('categoryId'),
  updatePublicationCategory
);
router.delete(
  '/:slug/categories/:categoryId',
  protect,
  authorizeRoles('admin'),
  validateObjectId('categoryId'),
  deletePublicationCategory
);

module.exports = router;
