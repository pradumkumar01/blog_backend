const Blog = require('../models/blogModel');
const Category = require('../models/categoryModel');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/apiResponse');
const {
  getAllPublications,
  getPublication,
  normalizeSlug,
  slugifyCategory,
} = require('../config/publications');
const {
  ensureDefaultCategories,
  getCategoriesForPublication,
} = require('../utils/categoryService');

/**
 * GET /api/publications
 * Returns all supported publications and their live active categories.
 */
const listPublications = async (_req, res, next) => {
  try {
    const basePubs = getAllPublications();
    const enriched = await Promise.all(
      basePubs.map(async (pub) => {
        const categoryDocs = await getCategoriesForPublication(pub.slug);
        return {
          ...pub,
          categories: categoryDocs.map((c) => c.slug),
          categoryDetails: categoryDocs,
        };
      })
    );

    return sendSuccess(res, 200, 'Publications fetched successfully', enriched);
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/publications/:slug
 * Returns a single publication's configuration with live active categories.
 */
const getPublicationBySlug = async (req, res, next) => {
  try {
    const publication = getPublication(req.params.slug);
    if (!publication) {
      return next(new AppError('Publication not found', 404));
    }
    const categoryDocs = await getCategoriesForPublication(publication.slug);
    return sendSuccess(res, 200, 'Publication fetched successfully', {
      ...publication,
      categories: categoryDocs.map((c) => c.slug),
      categoryDetails: categoryDocs,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/publications/:slug/categories
 * Returns categories for the requested publication.
 * Admins may pass ?includeInactive=true to view deactivated categories.
 */
const getPublicationCategories = async (req, res, next) => {
  try {
    const publication = getPublication(req.params.slug);
    if (!publication) {
      return next(new AppError('Publication not found', 404));
    }

    const includeInactive =
      req.query.includeInactive === 'true' && req.user?.role === 'admin';
    const categoryDocs = await getCategoriesForPublication(publication.slug, {
      includeInactive,
    });

    return sendSuccess(res, 200, 'Publication categories fetched successfully', {
      publication: publication.slug,
      name: publication.name,
      categories: categoryDocs.map((c) => c.slug),
      categoryDetails: categoryDocs,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/publications/:slug/categories
 * Admin-only: creates a new category within the specified publication.
 */
const createPublicationCategory = async (req, res, next) => {
  try {
    const publication = getPublication(req.params.slug);
    if (!publication) {
      return next(new AppError('Publication not found', 404));
    }

    await ensureDefaultCategories(publication.slug);

    const rawName = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (rawName.length < 2 || rawName.length > 60) {
      return next(
        new AppError('Validation failed', 400, [
          { field: 'name', message: 'Category name must be between 2 and 60 characters' },
        ])
      );
    }

    const rawSlug =
      typeof req.body.slug === 'string' && req.body.slug.trim()
        ? slugifyCategory(req.body.slug)
        : slugifyCategory(rawName);

    if (!rawSlug || rawSlug.length < 2) {
      return next(
        new AppError('Validation failed', 400, [
          { field: 'slug', message: 'Valid category slug is required' },
        ])
      );
    }

    const existingSlug = await Category.findOne({
      publication: publication.slug,
      slug: rawSlug,
    });
    if (existingSlug) {
      return next(
        new AppError(
          `Category slug '${rawSlug}' already exists in '${publication.slug}'`,
          409
        )
      );
    }

    const existingName = await Category.findOne({
      publication: publication.slug,
      name: rawName,
    }).collation({ locale: 'en', strength: 2 });
    if (existingName) {
      return next(
        new AppError(
          `Category name '${rawName}' already exists in '${publication.slug}'`,
          409
        )
      );
    }

    const count = await Category.countDocuments({ publication: publication.slug });
    const category = await Category.create({
      publication: publication.slug,
      name: rawName,
      slug: rawSlug,
      isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
      order: count,
    });

    return sendSuccess(res, 201, 'Category created successfully', category);
  } catch (error) {
    if (error?.code === 11000) {
      return next(new AppError('Category name or slug already exists in this publication', 409));
    }
    return next(error);
  }
};

/**
 * PUT /api/publications/:slug/categories/:categoryId
 * Admin-only: updates a category's name, slug, or active status.
 */
const updatePublicationCategory = async (req, res, next) => {
  try {
    const publication = getPublication(req.params.slug);
    if (!publication) {
      return next(new AppError('Publication not found', 404));
    }

    const category = await Category.findOne({
      _id: req.params.categoryId,
      publication: publication.slug,
    });
    if (!category) {
      return next(new AppError('Category not found in this publication', 404));
    }

    const { name, slug, isActive } = req.body;
    const oldSlug = category.slug;

    if (name !== undefined) {
      const trimmedName = String(name).trim();
      if (trimmedName.length < 2 || trimmedName.length > 60) {
        return next(
          new AppError('Validation failed', 400, [
            { field: 'name', message: 'Category name must be between 2 and 60 characters' },
          ])
        );
      }
      const dupName = await Category.findOne({
        publication: publication.slug,
        name: trimmedName,
        _id: { $ne: category._id },
      }).collation({ locale: 'en', strength: 2 });
      if (dupName) {
        return next(
          new AppError(
            `Category name '${trimmedName}' already exists in '${publication.slug}'`,
            409
          )
        );
      }
      category.name = trimmedName;
    }

    if (slug !== undefined) {
      const normalized = slugifyCategory(String(slug));
      if (!normalized || normalized.length < 2) {
        return next(
          new AppError('Validation failed', 400, [
            { field: 'slug', message: 'Valid category slug is required' },
          ])
        );
      }
      const dupSlug = await Category.findOne({
        publication: publication.slug,
        slug: normalized,
        _id: { $ne: category._id },
      });
      if (dupSlug) {
        return next(
          new AppError(
            `Category slug '${normalized}' already exists in '${publication.slug}'`,
            409
          )
        );
      }
      category.slug = normalized;
    }

    if (isActive !== undefined) {
      category.isActive = Boolean(isActive);
    }

    await category.save();

    if (category.slug !== oldSlug) {
      await Blog.updateMany(
        { publication: publication.slug, category: oldSlug },
        { $set: { category: category.slug } }
      );
    }

    return sendSuccess(res, 200, 'Category updated successfully', category);
  } catch (error) {
    if (error?.code === 11000) {
      return next(new AppError('Category name or slug already exists in this publication', 409));
    }
    return next(error);
  }
};

/**
 * DELETE /api/publications/:slug/categories/:categoryId
 * Admin-only: safely deletes a category if no articles depend on it,
 * or reassigns articles when ?reassignTo=<slug> is provided.
 */
const deletePublicationCategory = async (req, res, next) => {
  try {
    const publication = getPublication(req.params.slug);
    if (!publication) {
      return next(new AppError('Publication not found', 404));
    }

    const category = await Category.findOne({
      _id: req.params.categoryId,
      publication: publication.slug,
    });
    if (!category) {
      return next(new AppError('Category not found in this publication', 404));
    }

    const dependentCount = await Blog.countDocuments({
      publication: publication.slug,
      category: category.slug,
    });

    if (dependentCount > 0) {
      const reassignTo = normalizeSlug(req.query.reassignTo || '');
      if (!reassignTo) {
        return next(
          new AppError(
            `Cannot delete category '${category.name}' because ${dependentCount} article(s) depend on it. Deactivate it or reassign articles first.`,
            409
          )
        );
      }

      if (reassignTo === category.slug) {
        return next(new AppError('Cannot reassign articles to the same category being deleted', 400));
      }

      const targetCategory = await Category.findOne({
        publication: publication.slug,
        slug: reassignTo,
        isActive: true,
      });
      if (!targetCategory) {
        return next(
          new AppError(
            `Target category '${reassignTo}' is not an active category in '${publication.slug}'`,
            400
          )
        );
      }

      await Blog.updateMany(
        { publication: publication.slug, category: category.slug },
        { $set: { category: targetCategory.slug } }
      );
    }

    await category.deleteOne();

    return sendSuccess(res, 200, 'Category deleted successfully', {
      deletedId: category._id,
      reassignedArticles: dependentCount,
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
  createPublicationCategory,
  updatePublicationCategory,
  deletePublicationCategory,
  getPublicationStats,
};
