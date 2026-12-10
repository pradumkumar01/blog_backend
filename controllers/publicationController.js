const Blog = require('../models/blogModel');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/apiResponse');
const {
  getAllPublications,
  getPublication,
  normalizeSlug,
} = require('../config/publications');

/**
 * GET /api/publications
 * Returns all supported publications and their configuration metadata.
 */
const listPublications = async (_req, res, next) => {
  try {
    return sendSuccess(
      res,
      200,
      'Publications fetched successfully',
      getAllPublications()
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/publications/:slug
 * Returns a single publication's configuration.
 */
const getPublicationBySlug = async (req, res, next) => {
  try {
    const publication = getPublication(req.params.slug);
    if (!publication) {
      return next(new AppError('Publication not found', 404));
    }
    return sendSuccess(res, 200, 'Publication fetched successfully', publication);
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/publications/:slug/categories
 * Returns allowed categories for the requested publication.
 */
const getPublicationCategories = async (req, res, next) => {
  try {
    const publication = getPublication(req.params.slug);
    if (!publication) {
      return next(new AppError('Publication not found', 404));
    }
    return sendSuccess(res, 200, 'Publication categories fetched successfully', {
      publication: publication.slug,
      name: publication.name,
      categories: publication.categories,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/publications/:slug/stats
 * Returns aggregated statistics for a single publication.
 */
const getPublicationStats = async (req, res, next) => {
  try {
    const slug = normalizeSlug(req.params.slug);
    const publication = getPublication(slug);
    if (!publication) {
      return next(new AppError('Publication not found', 404));
    }

    const [stats] = await Blog.aggregate([
      { $match: { publication: slug } },
      {
        $group: {
          _id: '$publication',
          totalArticles: { $sum: 1 },
          totalLikes: { $sum: { $ifNull: ['$likesCount', 0] } },
          authors: { $addToSet: '$author' },
          latestPublicationDate: { $max: '$createdAt' },
        },
      },
      {
        $project: {
          _id: 0,
          totalArticles: 1,
          totalPublishedArticles: '$totalArticles',
          totalLikes: 1,
          totalAuthors: { $size: '$authors' },
          latestPublicationDate: 1,
        },
      },
    ]);

    return sendSuccess(res, 200, 'Publication statistics fetched successfully', {
      publication: publication.slug,
      name: publication.name,
      totalArticles: stats?.totalArticles || 0,
      totalPublishedArticles: stats?.totalPublishedArticles || 0,
      totalLikes: stats?.totalLikes || 0,
      totalAuthors: stats?.totalAuthors || 0,
      latestPublicationDate: stats?.latestPublicationDate || null,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  listPublications,
  getPublicationBySlug,
  getPublicationCategories,
  getPublicationStats,
};
