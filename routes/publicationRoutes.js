const express = require('express');
const {
  listPublications,
  getPublicationBySlug,
  getPublicationCategories,
  getPublicationStats,
} = require('../controllers/publicationController');

const router = express.Router();

router.get('/', listPublications);
router.get('/:slug', getPublicationBySlug);
router.get('/:slug/categories', getPublicationCategories);
router.get('/:slug/stats', getPublicationStats);

module.exports = router;
